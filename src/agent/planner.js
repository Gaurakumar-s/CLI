/**
 * planner.js
 * ----------
 * The "thinking" half of the agent. Given the user's instruction and
 * the current state of the output directory + memory, it asks the LLM
 * for a structured JSON plan: a thought, a goal, and a sequence of
 * steps.
 *
 * If the model misbehaves (wrong shape, prose-with-fences, etc.) we
 * fall back to a deterministic plan so the agent never gets stuck.
 *
 * The plan vocabulary is:
 *   fetch_website → analyze_design → plan_layout → generate_html
 *   → generate_css → generate_js → refine_design → validate
 *
 * plus modify_section for surgical patches on an existing page.
 */

const { chat } = require('./aiClient');
const { plannerMessages } = require('../utils/prompts');
const { extractUrl } = require('../tools/fetchWebsite');
const logger = require('../utils/logger');

/** Try really hard to parse JSON out of whatever the model returned. */
function extractJson(raw) {
  if (!raw) return null;
  let s = raw.trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return null; }
}

/**
 * Heuristic fallback so the agent can still proceed without an LLM.
 * Three branches:
 *   1. URL present                → full fetch→analyze→plan→generate→refine→validate pipeline
 *   2. tweak on existing files    → modify_section + targeted regen
 *   3. brand-new build, no URL    → generate_html → css → js → validate
 */
function defaultPlan({ userInstruction, hasExistingFiles, hasDesignTokens, detectedUrl }) {
  if (detectedUrl) {
    return {
      thought: `URL detected — fetch ${detectedUrl}, extract design tokens, then build an inspired clone.`,
      goal:    `Generate an "inspired-by" clone of ${detectedUrl}.`,
      steps: [
        { type: 'fetch_website',  url: detectedUrl,
          description: `Fetch and parse ${detectedUrl}.` },
        { type: 'analyze_design',
          description: 'Extract design tokens (theme, palette, typography, spacing).' },
        { type: 'plan_layout',
          description: 'Draft a section-by-section layout plan from the tokens.' },
        { type: 'generate_html',
          description: 'Generate index.html grounded in the design tokens.' },
        { type: 'generate_css',
          description: 'Generate styles.css that honours the extracted palette/typography.' },
        { type: 'generate_js',
          description: 'Generate script.js for navigation, scroll, and reveal animations.' },
        { type: 'refine_design',
          description: 'Inspect output and regenerate any file that has drifted from the tokens.' },
        { type: 'validate',
          description: 'Verify output files exist, link correctly, and structurally make sense.' },
      ],
    };
  }

  const wantsTweak = hasExistingFiles && /modern|update|change|tweak|add|more|less|improve|polish|fix|redo|restyle|recolor|bigger|smaller|lighter|darker/i.test(userInstruction);

  if (wantsTweak) {
    return {
      thought: 'User is iterating on the existing site — re-skin and refresh markup.',
      goal:    'Update the existing landing page per the user instruction.',
      steps: [
        ...(hasDesignTokens ? [] : [
          { type: 'analyze_design',
            description: 'Refresh design tokens (no fetch — work from current memory).' },
        ]),
        { type: 'generate_html',
          description: 'Regenerate index.html with the requested changes.' },
        { type: 'generate_css',
          description: 'Refresh styles.css to match the new markup.' },
        { type: 'validate',
          description: 'Verify output files are present and well-formed.' },
      ],
    };
  }

  return {
    thought: 'No URL given — build a generic ed-tech-style inspired landing page.',
    goal:    'Generate a complete responsive landing page (HTML+CSS+JS).',
    steps: [
      { type: 'analyze_design',
        description: 'Produce design tokens for a default light enterprise aesthetic.' },
      { type: 'plan_layout',
        description: 'Sketch a layout plan grounded in those tokens.' },
      { type: 'generate_html',
        description: 'Generate the full index.html scaffold.' },
      { type: 'generate_css',
        description: 'Generate styles.css with modern responsive design.' },
      { type: 'generate_js',
        description: 'Generate script.js with scroll/nav/reveal interactions.' },
      { type: 'validate',
        description: 'Verify output files are present and well-formed.' },
    ],
  };
}

/**
 * Ask the LLM for a plan; fall back gracefully if anything goes wrong.
 * @param {object} opts
 * @param {string} opts.userInstruction
 * @param {Array<{role:string,content:string}>} opts.history
 * @param {Array<string>} opts.currentFiles
 * @param {boolean} [opts.hasDesignTokens]
 * @returns {Promise<{thought:string, goal:string, steps:Array}>}
 */
async function createPlan({ userInstruction, history, currentFiles, hasDesignTokens }) {
  const detectedUrl = extractUrl(userInstruction);
  const messages = plannerMessages({
    userInstruction,
    history,
    currentFiles,
    detectedUrl,
    hasDesignTokens,
  });

  let raw = '';
  try {
    raw = await chat({ messages, temperature: 0.2, maxTokens: 900 });
  } catch (err) {
    logger.warn(`Planner LLM call failed (${err.message}). Using heuristic fallback plan.`);
    return defaultPlan({
      userInstruction,
      hasExistingFiles: currentFiles && currentFiles.length > 0,
      hasDesignTokens,
      detectedUrl,
    });
  }

  const parsed = extractJson(raw);
  if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
    logger.warn('Planner returned unparseable output — falling back to default plan.');
    return defaultPlan({
      userInstruction,
      hasExistingFiles: currentFiles && currentFiles.length > 0,
      hasDesignTokens,
      detectedUrl,
    });
  }

  // Defensive normalisation: every step needs a type + description.
  parsed.steps = parsed.steps
    .filter(s => s && s.type)
    .map(s => ({
      type: String(s.type),
      description: s.description || `Run ${s.type}`,
      ...s,
    }));

  // Safety net: if the user gave a URL but the LLM forgot to fetch it,
  // splice fetch_website + analyze_design at the top.
  if (detectedUrl && !parsed.steps.some(s => s.type === 'fetch_website')) {
    parsed.steps.unshift(
      { type: 'fetch_website',  url: detectedUrl, description: `Fetch and parse ${detectedUrl}.` },
      { type: 'analyze_design', description: 'Extract design tokens from the fetched page.' },
    );
  }

  if (parsed.steps.length === 0) {
    return defaultPlan({
      userInstruction,
      hasExistingFiles: currentFiles && currentFiles.length > 0,
      hasDesignTokens,
      detectedUrl,
    });
  }

  return parsed;
}

module.exports = { createPlan };
