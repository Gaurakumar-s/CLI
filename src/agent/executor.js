/**
 * executor.js
 * -----------
 * Takes one step of a plan and performs the corresponding action:
 *   - fetches the source site
 *   - analyzes design tokens
 *   - drafts a layout plan
 *   - calls the appropriate generator
 *   - writes the output file
 *   - returns an observation that the agent loop can react to
 *
 * The executor is intentionally dumb — it doesn't decide WHAT to do,
 * the planner does. It just knows HOW to carry each action out.
 */

const path = require('path');
const ora = require('ora');

const fileUtils = require('../utils/fileUtils');
const logger = require('../utils/logger');
const { generateHtml, modifySection } = require('../generators/htmlGenerator');
const { generateCss }   = require('../generators/cssGenerator');
const { generateJs }    = require('../generators/jsGenerator');

const { fetchWebsite, extractUrl } = require('../tools/fetchWebsite');
const { analyzeDesign, tokensToPlanLines } = require('./designAnalyzer');
const { chat } = require('./aiClient');
const { layoutPlannerMessages } = require('../utils/prompts');

const OUTPUT_DIR = path.resolve(process.cwd(), process.env.OUTPUT_DIR || 'output');

function paths() {
  return {
    html: path.join(OUTPUT_DIR, 'index.html'),
    css:  path.join(OUTPUT_DIR, 'styles.css'),
    js:   path.join(OUTPUT_DIR, 'script.js'),
    dir:  OUTPUT_DIR,
  };
}

/* ─── individual step handlers ──────────────────────────────────── */

async function handleFetchWebsite(step, ctx) {
  const url = step.url || extractUrl(ctx.userInstruction);
  if (!url) {
    return { ok: false, error: 'fetch_website: no URL provided in step or instruction.' };
  }
  const spinner = ora({ text: `Fetching ${url}…`, color: 'magenta' }).start();
  try {
    const snapshot = await fetchWebsite(url);
    ctx.memory.setSiteSnapshot(snapshot);
    spinner.succeed(
      `Fetched ${url} — ${snapshot.rawHtmlBytes.toLocaleString()} bytes, ` +
      `${(snapshot.headings?.h1?.length || 0)} h1 / ` +
      `${(snapshot.headings?.h2?.length || 0)} h2, ` +
      `${(snapshot.navItems?.length || 0)} nav links, ` +
      `${(snapshot.sections?.length || 0)} top-level sections.`
    );
    return { ok: true, url, bytes: snapshot.rawHtmlBytes };
  } catch (err) {
    spinner.fail(`Could not fetch ${url}: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

async function handleAnalyzeDesign(_step, ctx) {
  const snapshot = ctx.memory.siteSnapshot;
  const spinner = ora({ text: 'Extracting design tokens…', color: 'magenta' }).start();

  // No snapshot? Use a synthetic one so we still produce sane defaults.
  const safeSnapshot = snapshot || {
    url: 'about:blank', title: null, description: null,
    headings: { h1: [], h2: [], h3: [] }, navItems: [], ctas: [],
    sections: [], styleHints: { backgrounds: [], colors: [], fonts: [] },
    layoutCues: { gridHits: 0, flexHits: 0, cardHits: 0, containerHits: 0 },
  };

  try {
    const tokens = await analyzeDesign(safeSnapshot, { useLlm: !!snapshot });
    ctx.memory.setDesignTokens(tokens);
    spinner.succeed(`Extracted design tokens — theme=${tokens.theme}, palette=${(tokens.primaryColors || []).join('/')}.`);
    logger.section('Design tokens');
    for (const line of tokensToPlanLines(tokens)) logger.plain('     ' + line);
    logger.plain('');
    return { ok: true, theme: tokens.theme };
  } catch (err) {
    spinner.fail(`analyze_design failed: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

async function handlePlanLayout(_step, ctx) {
  const tokens = ctx.memory.designTokens;
  if (!tokens) {
    return { ok: false, error: 'plan_layout: design tokens not available — run analyze_design first.' };
  }
  const spinner = ora({ text: 'Drafting layout plan…', color: 'magenta' }).start();

  let planText = '';
  try {
    const messages = layoutPlannerMessages({
      designTokens: tokens,
      snapshot: ctx.memory.siteSnapshot,
      userInstruction: ctx.userInstruction,
    });
    planText = await chat({ messages, temperature: 0.3, maxTokens: 500 });
  } catch (err) {
    // Heuristic fallback plan if the LLM call fails.
    planText = [
      'PLAN:',
      `1. ${tokens.theme === 'dark' ? 'Deep navy' : 'Light, near-white'} background, ${tokens.theme} theme.`,
      `2. Sticky thin navbar, ${(tokens.navbar?.items || []).length || 4} links, primary CTA right.`,
      `3. Centered hero, oversized headline (${tokens.typography?.heroSize}), gradient on 1-2 keywords.`,
      `4. Sub-headline + two CTA buttons (rectangular, ~10-12px radius).`,
      `5. Stats / proof strip with 3-4 metric cards.`,
      `6. Feature section with cards, generous whitespace.`,
      `7. Testimonial block with quote styling, 2-3 cards.`,
      `8. Multi-column footer, dark background for contrast.`,
    ].join('\n');
  }

  ctx.memory.setLayoutPlan(planText.trim());
  spinner.succeed('Layout plan drafted.');
  logger.section('Layout plan');
  for (const line of planText.split('\n')) logger.plain('     ' + line);
  logger.plain('');
  return { ok: true, planLength: planText.length };
}

async function handleGenerateHtml(step, ctx) {
  const p = paths();
  const existingHtml = await fileUtils.readFileSafe(p.html);
  const spinner = ora({ text: 'Asking the model to generate index.html…', color: 'magenta' }).start();

  const { html, fallback, error } = await generateHtml({
    userInstruction: ctx.userInstruction,
    planContext: step.description,
    existingHtml,
    designTokens: ctx.memory.designTokens,
    layoutPlan: ctx.memory.layoutPlan,
  });

  await fileUtils.writeFile(p.html, html);
  if (fallback) {
    spinner.warn(`Used fallback HTML template (reason: ${error || 'model output unusable'})`);
  } else {
    spinner.succeed(`Wrote index.html (${html.length.toLocaleString()} bytes)`);
  }
  return { ok: true, file: p.html, bytes: html.length, fallback };
}

async function handleGenerateCss(step, ctx) {
  const p = paths();
  const htmlSnapshot = await fileUtils.readFileSafe(p.html);
  const spinner = ora({ text: 'Asking the model to generate styles.css…', color: 'magenta' }).start();

  const { css, fallback, error } = await generateCss({
    userInstruction: ctx.userInstruction,
    planContext: step.description,
    htmlSnapshot,
    designTokens: ctx.memory.designTokens,
    layoutPlan: ctx.memory.layoutPlan,
  });

  await fileUtils.writeFile(p.css, css);
  if (fallback) {
    spinner.warn(`Used fallback CSS template (reason: ${error || 'model output unusable'})`);
  } else {
    spinner.succeed(`Wrote styles.css (${css.length.toLocaleString()} bytes)`);
  }
  return { ok: true, file: p.css, bytes: css.length, fallback };
}

async function handleGenerateJs(step, ctx) {
  const p = paths();
  const htmlSnapshot = await fileUtils.readFileSafe(p.html);
  const spinner = ora({ text: 'Asking the model to generate script.js…', color: 'magenta' }).start();

  const { js, fallback, error } = await generateJs({
    userInstruction: ctx.userInstruction,
    planContext: step.description,
    htmlSnapshot,
    designTokens: ctx.memory.designTokens,
  });

  await fileUtils.writeFile(p.js, js);
  if (fallback) {
    spinner.warn(`Used fallback JS template (reason: ${error || 'model output unusable'})`);
  } else {
    spinner.succeed(`Wrote script.js (${js.length.toLocaleString()} bytes)`);
  }
  return { ok: true, file: p.js, bytes: js.length, fallback };
}

async function handleModifySection(step, ctx) {
  const p = paths();
  const existingHtml = await fileUtils.readFileSafe(p.html);
  if (!existingHtml) {
    return { ok: false, error: 'No existing index.html to patch — generate the page first.' };
  }
  const section = step.section || 'hero';
  const instruction = step.instruction || step.description || ctx.userInstruction;

  const spinner = ora({ text: `Patching the "${section}" section…`, color: 'magenta' }).start();
  let newSection;
  try {
    newSection = await modifySection({
      section, instruction, existingHtml,
      designTokens: ctx.memory.designTokens,
    });
  } catch (err) {
    spinner.fail(`Could not patch section "${section}": ${err.message}`);
    return { ok: false, error: err.message };
  }

  const tagMap = { header: 'header', footer: 'footer' };
  const re = tagMap[section]
    ? new RegExp('<' + tagMap[section] + '[\\s\\S]*?</' + tagMap[section] + '>', 'i')
    : new RegExp('<section[^>]*id=["\']' + section + '["\'][\\s\\S]*?</section>', 'i');

  if (!re.test(existingHtml)) {
    spinner.warn(`Couldn't locate "${section}" in HTML — falling back to a full HTML regeneration.`);
    return handleGenerateHtml({ description: `Apply change: ${instruction}` }, ctx);
  }

  const updated = existingHtml.replace(re, newSection);
  await fileUtils.writeFile(p.html, updated);
  spinner.succeed(`Patched section "${section}" in index.html`);
  return { ok: true, file: p.html, section, bytes: updated.length };
}

/**
 * Inspect the generated CSS for drift from the design tokens. If the
 * theme polarity disagrees (e.g. tokens say "light" but generated CSS
 * has a near-black --bg) we regenerate the CSS. Pure heuristic — no
 * LLM call needed for the check itself.
 */
async function handleRefineDesign(_step, ctx) {
  const p = paths();
  const tokens = ctx.memory.designTokens;
  if (!tokens) {
    logger.info('refine_design: no design tokens — skipping.');
    return { ok: true, skipped: true };
  }

  const css = await fileUtils.readFileSafe(p.css);
  if (!css) {
    logger.warn('refine_design: no styles.css — skipping.');
    return { ok: true, skipped: true };
  }

  const issues = [];

  // Check the --bg variable matches the theme.
  const bgMatch = css.match(/--bg:\s*([^;]+);/);
  if (bgMatch) {
    const bg = bgMatch[1].trim().toLowerCase();
    const looksDark = /(#0|#1|black|rgb\(\s*[0-3]\d?,)/.test(bg);
    if (tokens.theme === 'light' && looksDark) issues.push('css_bg_dark_but_theme_light');
    if (tokens.theme === 'dark'  && !looksDark) issues.push('css_bg_light_but_theme_dark');
  } else {
    issues.push('css_missing_bg_variable');
  }

  // Hero typography sanity — accept clamp() or any value with rem/em/px,
  // only flag truly tiny scales.
  if (/\.hero__title\s*\{[^}]*font-size:\s*1(\.[0-9]+)?rem/i.test(css)) {
    issues.push('css_hero_too_small');
  }

  // Container width sanity.
  const containerMatch = css.match(/--max-w:\s*(\d+)px/);
  if (containerMatch) {
    const w = parseInt(containerMatch[1], 10);
    if (w < 1000) issues.push('css_container_too_narrow');
  }

  if (issues.length === 0) {
    logger.success('refine_design: generated CSS matches the design tokens.');
    return { ok: true, issues: [] };
  }

  logger.warn(`refine_design detected drift: ${issues.join(', ')} — regenerating styles.css.`);
  const result = await handleGenerateCss(
    { description: `Refine: ${issues.join(', ')}` },
    ctx
  );
  return { ok: !!result.ok, issues, refined: true };
}

async function handleValidate(_step, ctx) {
  const p = paths();
  const checks = [];
  for (const [label, file] of [['index.html', p.html], ['styles.css', p.css], ['script.js', p.js]]) {
    const exists = await fileUtils.fileExists(file);
    checks.push({ label, exists, file });
    if (exists) logger.success(`${label} exists at ${file}`);
    else        logger.warn(`${label} missing — agent should regenerate it.`);
  }
  const html = await fileUtils.readFileSafe(p.html);
  const linksCss = html ? /href=["']styles\.css["']/.test(html) : false;
  const linksJs  = html ? /src=["']script\.js["']/.test(html) : false;
  if (!linksCss) logger.warn('index.html does not link styles.css.');
  if (!linksJs)  logger.warn('index.html does not include script.js.');

  const tokens = ctx.memory.designTokens;
  let themeOk = true;
  if (tokens && html) {
    // Quick check: if tokens say light, the rendered <body> should not
    // start with an extremely dark background. We approximate by checking
    // the linked CSS's --bg variable.
    const css = await fileUtils.readFileSafe(p.css);
    if (css) {
      const bgMatch = css.match(/--bg:\s*([^;]+);/);
      if (bgMatch) {
        const bg = bgMatch[1].trim().toLowerCase();
        const looksDark = /(#0|#1|black|rgb\(\s*[0-3]\d?,)/.test(bg);
        if (tokens.theme === 'light' && looksDark) {
          logger.warn('Validation: tokens say light but CSS --bg is dark.');
          themeOk = false;
        }
        if (tokens.theme === 'dark' && !looksDark) {
          logger.warn('Validation: tokens say dark but CSS --bg is light.');
          themeOk = false;
        }
      }
    }
  }

  const allGood = checks.every(c => c.exists) && linksCss && linksJs && themeOk;
  if (allGood) logger.success('Structural validation passed.');
  return { ok: allGood, checks, linksCss, linksJs, themeOk };
}

/* ─── dispatcher ────────────────────────────────────────────────── */

const handlers = {
  fetch_website:  handleFetchWebsite,
  analyze_design: handleAnalyzeDesign,
  plan_layout:    handlePlanLayout,
  generate_html:  handleGenerateHtml,
  generate_css:   handleGenerateCss,
  generate_js:    handleGenerateJs,
  modify_section: handleModifySection,
  refine_design:  handleRefineDesign,
  validate:       handleValidate,
};

/**
 * Execute one step from the plan.
 * @param {object} step    — { type, description, ...extra }
 * @param {object} ctx     — { userInstruction, memory }
 */
async function execute(step, ctx) {
  const handler = handlers[step.type];
  if (!handler) {
    logger.warn(`Unknown step type "${step.type}" — skipping.`);
    return { ok: false, error: 'unknown_step_type' };
  }
  try {
    return await handler(step, ctx);
  } catch (err) {
    logger.error(`Step "${step.type}" threw: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

module.exports = { execute, paths };
