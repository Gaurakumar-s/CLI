/**
 * prompts.js
 * ----------
 * All LLM prompt templates live here, separated from the modules that
 * orchestrate the agent. Keeping prompts in one file makes them easy to
 * tune without touching planning/execution logic.
 *
 * Each export is a pure function that returns the messages array
 * (system + user) to send to the chat completion API.
 */

/* ────────────────────────────────────────────────────────────────────── *
 *  Helpers
 * ────────────────────────────────────────────────────────────────────── */
function safeStringify(obj, max = 1800) {
  try {
    const s = JSON.stringify(obj, null, 2);
    return s.length > max ? s.slice(0, max) + '\n  /* …truncated… */' : s;
  } catch {
    return String(obj);
  }
}

function snapshotDigest(snapshot, max = 1800) {
  if (!snapshot) return '(no snapshot)';
  const digest = {
    url: snapshot.url,
    title: snapshot.title,
    description: snapshot.description,
    headings: snapshot.headings,
    navItems: snapshot.navItems,
    ctas: snapshot.ctas,
    sections: snapshot.sections,
    styleHints: snapshot.styleHints,
    layoutCues: snapshot.layoutCues,
  };
  return safeStringify(digest, max);
}

/* ────────────────────────────────────────────────────────────────────── *
 *  PLANNER PROMPT
 *  Asks the model to decompose the user's request into a concrete plan
 *  of generator/file actions.
 * ────────────────────────────────────────────────────────────────────── */
function plannerMessages({ userInstruction, history, currentFiles, detectedUrl, hasDesignTokens }) {
  const system = `You are the PLANNER inside a multi-step CLI agent that builds an
"inspired-by" website clone from natural-language instructions.

Your job is NOT to write code. Your job is to produce a JSON plan of
discrete steps the executor will perform.

Allowed step types:
  - "fetch_website"   → fetch the given URL, parse the DOM, save a
                        structured snapshot in agent memory.
                        Provide "url": "<https://...>"
  - "analyze_design"  → turn the snapshot into design tokens
                        (theme, palette, typography, spacing, navbar,
                        hero, section list).
  - "plan_layout"     → produce a short prose layout plan based on the
                        design tokens (used to seed HTML/CSS prompts).
  - "generate_html"   → (re)generate the index.html (full page).
  - "generate_css"    → (re)generate styles.css (full stylesheet).
  - "generate_js"     → (re)generate script.js.
  - "modify_section"  → patch ONE named section of an existing index.html.
                        Provide "section": "header"|"hero"|"stats"|
                        "features"|"testimonials"|"footer", and a clear
                        "instruction".
  - "refine_design"   → inspect generated output, regenerate any file
                        whose theme/typography/spacing has drifted from
                        the design tokens. No-op if everything matches.
  - "validate"        → final structural check, no IO.

Rules:
  1. Output ONLY valid JSON, no prose, no markdown fences.
  2. The JSON shape MUST be:
       {
         "thought": "<one-sentence reasoning about the user's intent>",
         "goal":    "<short summary of what the user wants>",
         "steps":   [ { "type": "...", "description": "...", ... } ]
       }
  3. If the user's instruction contains a URL, the FIRST step MUST be
     "fetch_website" with that URL, immediately followed by
     "analyze_design" → "plan_layout" → "generate_html" →
     "generate_css" → "generate_js" → "refine_design" → "validate".
  4. If design tokens already exist in memory and the user is iterating
     ("make the hero bigger", "use dark mode") you may skip fetch and
     start at "analyze_design" or "modify_section".
  5. For pure tweaks on existing files, prefer "modify_section".
  6. Keep the plan minimal — never more than 8 steps.
  7. Every step MUST contain a "description" field for terminal logging.`;

  const fileSummary = currentFiles && currentFiles.length
    ? `Existing files in output/: ${currentFiles.join(', ')}`
    : 'No files exist in output/ yet.';

  const historyBlock = history && history.length
    ? `Recent conversation:\n${history.slice(-6).map(h => `  ${h.role}: ${h.content}`).join('\n')}`
    : 'No prior conversation.';

  const urlHint = detectedUrl
    ? `URL detected in user instruction: ${detectedUrl}\n→ start the plan with fetch_website on this URL.`
    : 'No URL detected in user instruction.';

  const tokensHint = hasDesignTokens
    ? 'Design tokens are already in memory (a prior fetch was analysed) — you may skip fetch/analyze.'
    : 'No design tokens in memory yet.';

  const user = `${historyBlock}

${fileSummary}
${urlHint}
${tokensHint}

USER INSTRUCTION:
"""
${userInstruction}
"""

Produce the JSON plan now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ────────────────────────────────────────────────────────────────────── *
 *  DESIGN ANALYZER PROMPT
 *  Asks the model to refine the heuristic design-token guess by reading
 *  a digest of the fetched site. The heuristic tokens are the floor;
 *  the LLM may override fields when it is confident.
 * ────────────────────────────────────────────────────────────────────── */
function designAnalyzerMessages({ snapshot, baseTokens }) {
  const system = `You are the DESIGN ANALYZER inside a website-cloning agent.
Given a structured digest of a real webpage, refine the heuristic
design-token JSON so it accurately reflects the source site's visual
language — theme, palette, typography scale, spacing rhythm, navbar
shape, hero composition.

Output ONLY a JSON object. Same shape as the heuristic baseline.
Do NOT include markdown fences, prose, or commentary.

Field meanings (all optional — only override when you're confident):
  - "theme":           "light" | "dark"
  - "primaryColors":   array of CSS colours (use real hex when possible)
  - "accentColors":    array of CSS colours
  - "palette":         { primary, accent, bg, bgAlt, text, muted, border }
  - "typography":      { heroSize, sectionSize, bodySize, fontFamily, fontWeight }
  - "spacing":         { sectionGap, containerWidth, paddingY }
  - "navbar":          { alignment, ctaPosition, items[] }
  - "hero":            { layout, hasGradientText, hasBackgroundPattern,
                         headline, subheadline, ctas[] }
  - "sections":        array of section labels in order
  - "style":           { rounded, shadowy, animated, density }

Rules:
  • Use ORIGINAL copy (do not copy the source site's marketing prose
    word-for-word). Paraphrase headlines and CTAs into similar but
    distinct phrasing.
  • Prefer enterprise / educational aesthetics for ed-tech sites:
    light theme, navy/blue primary, restrained gradients, generous
    whitespace, oversized hero typography.
  • If the source is clearly dark-mode, keep theme:"dark" and pick a
    deep navy (not pure black) bg.
  • Keep the JSON small — under ~50 leaf fields.`;

  const user = `Heuristic baseline (already inferred):
${safeStringify(baseTokens, 1400)}

Site digest:
${snapshotDigest(snapshot, 2200)}

Return the refined design tokens as a single JSON object now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ────────────────────────────────────────────────────────────────────── *
 *  LAYOUT PLANNER PROMPT
 *  Produces the prose plan that seeds HTML/CSS generation.
 * ────────────────────────────────────────────────────────────────────── */
function layoutPlannerMessages({ designTokens, snapshot, userInstruction }) {
  const system = `You are the LAYOUT PLANNER. Given design tokens and a digest of a
real website, write a short, structured plan describing the layout
the generator should build. The plan must be:

  • a numbered list of 5-9 short bullets
  • each bullet ≤ 18 words
  • cover: theme, hero composition, navbar shape, section order,
    typography scale, button style, and any background motifs
  • NO code, NO HTML, NO commentary outside the list

Lead the plan with one line "PLAN:" then the bullets.`;

  const user = `Design tokens:
${safeStringify(designTokens, 1400)}

Source-site digest (for grounding only — do not copy text verbatim):
${snapshotDigest(snapshot, 1200)}

User instruction: "${userInstruction || '(none)'}"

Produce the layout plan now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ────────────────────────────────────────────────────────────────────── *
 *  HTML GENERATOR PROMPT
 * ────────────────────────────────────────────────────────────────────── */
function htmlGeneratorMessages({ userInstruction, planContext, existingHtml, designTokens, layoutPlan }) {
  const tokensBlock = designTokens
    ? `Design tokens (USE THESE — do not invent new colours, fonts, or sizes):\n${safeStringify(designTokens, 1400)}`
    : 'No design tokens supplied — use a tasteful light enterprise aesthetic.';

  const planBlock = layoutPlan
    ? `Layout plan (follow this section order and composition):\n${layoutPlan}`
    : '';

  const heroCtas = (designTokens?.hero?.ctas || []).slice(0, 2);
  const navItems = (designTokens?.navbar?.items || []).slice(0, 6);
  const sectionsHint = (designTokens?.sections || []).slice(0, 6);
  const siteName = designTokens?.siteName || 'Academy';

  const system = `You are an expert front-end engineer generating semantic HTML5
for an "inspired-by" landing page clone. The output must be
structurally similar to the source site, visually inspired by the
supplied design tokens, but use ORIGINAL copy.

REQUIREMENTS:
  • Output ONLY raw HTML — NO markdown fences, NO commentary.
  • Document MUST start with <!DOCTYPE html>.
  • Link styles.css and script.js with relative paths.
  • Sections (use <section id="..."> wrappers and class="container"
    wrappers inside) — pick the closest match to the layout plan
    and the source-site sections list:
      1. <header class="site-header"> with brand text "${siteName}",
         horizontal nav, and a primary CTA.
      2. <section id="hero"> — large CENTERED hero, eyebrow tag,
         oversized headline (use a span.grad-text on 1-2 keywords),
         supporting subheadline, two CTA buttons, and a quiet trust
         line below.
      3. <section id="stats"> — 3-4 metric cards in a grid.
      4. <section id="features"> — 3 feature cards describing the
         learning model.
      5. <section id="programs"> OR id="curriculum" — short
         curriculum / programs preview (skip if not in the section
         list).
      6. <section id="testimonials"> — 2-3 testimonial cards.
      7. <footer class="footer"> — multi-column footer with link
         groups and a copyright line.
  • Use semantic tags (<header>, <main>, <section>, <footer>, <nav>).
  • Add data-attributes JS can hook (data-cta, data-toggle="nav", etc.).
  • Use class names that match conventional BEM-ish naming so the CSS
    file can target them.
  • Do NOT use external assets, images, logos, or CDN links —
    text/SVG only. Brand mark may be a coloured letter tile.
  • Make the markup accessible (alt text where used, aria-labels on nav).
  • DO NOT copy any sentence verbatim from the source-site digest —
    paraphrase headlines and CTAs.`;

  const contextBlock = existingHtml
    ? `EXISTING index.html (you may rewrite freely if the user asks for big changes):\n\n${existingHtml.slice(0, 3500)}`
    : 'No existing index.html — generate from scratch.';

  const user = `${tokensBlock}

${planBlock}

Suggested nav items: ${navItems.join(', ') || '(pick sensible ed-tech defaults)'}
Suggested hero CTAs: ${heroCtas.join(', ') || 'Get started, Learn more'}
Suggested section order: ${sectionsHint.join(' → ') || '(use defaults above)'}

${contextBlock}

PLAN CONTEXT: ${planContext || 'Build the full inspired-by landing page.'}

USER INSTRUCTION: "${userInstruction}"

Output the complete HTML document now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ────────────────────────────────────────────────────────────────────── *
 *  CSS GENERATOR PROMPT
 * ────────────────────────────────────────────────────────────────────── */
function cssGeneratorMessages({ userInstruction, planContext, htmlSnapshot, designTokens, layoutPlan }) {
  const tokensBlock = designTokens
    ? `Design tokens — these are the source of truth for colour, typography, and spacing:\n${safeStringify(designTokens, 1400)}`
    : 'No design tokens supplied — use a tasteful light enterprise palette.';

  const planBlock = layoutPlan ? `Layout plan:\n${layoutPlan}` : '';

  const themeIsLight = (designTokens?.theme || 'light') === 'light';

  const system = `You are a senior product designer writing modern, responsive CSS
for an "inspired-by" landing page. Match the supplied design tokens
exactly — do not invent new colours, fonts, or sizes.

REQUIREMENTS:
  • Output ONLY raw CSS — NO markdown fences, NO commentary.
  • Define a CSS custom-properties palette at :root using the values
    in designTokens.palette. Include at minimum:
      --primary, --primary-dark, --accent, --bg, --bg-alt, --text,
      --muted, --card, --border, --radius, --shadow, --max-w, --ease.
  • Theme must be ${themeIsLight ? 'LIGHT (white / off-white background, dark text)' : 'DARK (deep-navy bg, light text)'}.
  • Typography: oversize the hero (use designTokens.typography.heroSize),
    use the supplied font-family, and follow the section-size and
    body-size scale. Letter-spacing should be tight on huge headings
    (-0.02em).
  • Buttons: use a slightly rounded ENTERPRISE rectangle (border-radius
    around 10-14px, NOT a full pill) unless the tokens say otherwise.
    Primary button uses a solid or subtle gradient of --primary.
    Secondary button is a quiet outline / ghost.
  • Implement:
      - Sticky header with a subtle hairline border on scroll.
      - A CENTERED hero with a span.grad-text gradient on 1-2 words
        (background-clip: text). Background may carry a soft radial
        accent and/or thin diagonal lines — keep it RESTRAINED.
      - Stat cards in a CSS grid with hover lift + soft shadow.
      - Feature cards with rounded corners and an accent-coloured dot
        or icon tile.
      - Testimonials with quote styling.
      - Footer with grid columns.
  • Spacing: use designTokens.spacing.sectionGap as vertical rhythm
    and designTokens.spacing.containerWidth as max width on .container.
  • Mobile-first, fully responsive — include @media breakpoints at
    640px and 960px.
  • Add hover/focus states on all interactive elements.
  • Add ONE keyframe animation (slow gradient shimmer on .grad-text
    OR fade-in-up on .fade-in-up).
  • No external @import. No images.`;

  const contextBlock = htmlSnapshot
    ? `Reference HTML (target these classes/ids):\n\n${htmlSnapshot.slice(0, 3500)}`
    : 'No HTML reference available — assume the standard structure.';

  const user = `${tokensBlock}

${planBlock}

${contextBlock}

PLAN CONTEXT: ${planContext || 'Style the full landing page.'}

USER INSTRUCTION: "${userInstruction}"

Output the complete CSS file now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ────────────────────────────────────────────────────────────────────── *
 *  JS GENERATOR PROMPT
 * ────────────────────────────────────────────────────────────────────── */
function jsGeneratorMessages({ userInstruction, planContext, htmlSnapshot, designTokens }) {
  const styleHint = designTokens?.style?.animated || 'subtle';

  const system = `You are writing vanilla JavaScript (no frameworks, no build step) for
an "inspired-by" landing page.

REQUIREMENTS:
  • Output ONLY raw JS — NO markdown fences, NO commentary.
  • Wrap everything in a single IIFE or "use strict" block.
  • Implement:
      - A scroll listener that toggles a "scrolled" class on <header>.
      - A mobile-nav toggle (if the HTML has data-toggle="nav").
      - Smooth-scroll for anchor links inside the page.
      - An IntersectionObserver that fades-in elements with a
        ".fade-in-up" or ".reveal" class.
      - A small console banner with a friendly message.
  • Animation intensity: ${styleHint}. Avoid heavy parallax / particle
    effects — restrained, professional motion only.
  • Be defensive — query selectors should not throw if elements are
    missing.
  • Keep the file under ~140 lines.`;

  const contextBlock = htmlSnapshot
    ? `Reference HTML (use the same ids/classes/data-attrs):\n\n${htmlSnapshot.slice(0, 2500)}`
    : 'No HTML reference available.';

  const user = `${contextBlock}

PLAN CONTEXT: ${planContext || 'Add interactive behaviour to the page.'}

USER INSTRUCTION: "${userInstruction}"

Output the complete JS file now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/* ────────────────────────────────────────────────────────────────────── *
 *  SECTION-MODIFY PROMPT
 *  Used when the agent only needs to patch one section of the existing
 *  HTML rather than regenerate the whole page.
 * ────────────────────────────────────────────────────────────────────── */
function sectionModifyMessages({ section, instruction, existingHtml, designTokens }) {
  const tokensBlock = designTokens
    ? `Design tokens (preserve the established design language):\n${safeStringify(designTokens, 900)}`
    : '';

  const system = `You modify a single section of an existing HTML page.
Output ONLY the replacement HTML for the requested section — NO
markdown fences, NO surrounding document, NO commentary.

The replacement MUST keep the same outer tag and id/class hooks the
rest of the page already targets, so the CSS continues to work.`;

  const user = `${tokensBlock}

Existing index.html:

${existingHtml}

Replace ONLY the "${section}" section.

User's change request: "${instruction}"

Output the new section markup now.`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

module.exports = {
  plannerMessages,
  designAnalyzerMessages,
  layoutPlannerMessages,
  htmlGeneratorMessages,
  cssGeneratorMessages,
  jsGeneratorMessages,
  sectionModifyMessages,
};
