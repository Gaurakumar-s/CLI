/**
 * cssGenerator.js
 * ---------------
 * Asks the LLM for a complete styles.css document and sanitises the
 * response. Falls back to a hand-written template if the API call fails
 * so the generated site is always at least viewable.
 */

const { chat } = require('../agent/aiClient');
const { cssGeneratorMessages } = require('../utils/prompts');

const buildFallbackCss = require('./fallbacks/css.fallback');

function cleanCss(raw) {
  if (!raw) return '';
  let s = raw.trim();
  const fenced = s.match(/```(?:css)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) s = fenced[1].trim();
  return s;
}

async function generateCss({ userInstruction, planContext, htmlSnapshot, designTokens, layoutPlan }) {
  let raw = '';
  try {
    raw = await chat({
      messages: cssGeneratorMessages({ userInstruction, planContext, htmlSnapshot, designTokens, layoutPlan }),
      temperature: 0.5,
      maxTokens: 4096,
    });
  } catch (err) {
    return { css: buildFallbackCss(designTokens), fallback: true, error: err.message };
  }

  const css = cleanCss(raw);
  if (!css || !css.includes('{')) {
    return { css: buildFallbackCss(designTokens), fallback: true, error: 'Empty or malformed CSS from model.' };
  }
  return { css, fallback: false };
}

module.exports = { generateCss };
