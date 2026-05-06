/**
 * jsGenerator.js
 * --------------
 * Asks the LLM for a script.js, then strips fences. Falls back to a
 * static template that wires up scroll behaviour, mobile nav, and
 * fade-in observers — so the generated site is interactive even
 * without an LLM call.
 */

const { chat } = require('../agent/aiClient');
const { jsGeneratorMessages } = require('../utils/prompts');

const FALLBACK_JS = require('./fallbacks/js.fallback');

function cleanJs(raw) {
  if (!raw) return '';
  let s = raw.trim();
  const fenced = s.match(/```(?:js|javascript)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) s = fenced[1].trim();
  return s;
}

async function generateJs({ userInstruction, planContext, htmlSnapshot, designTokens }) {
  let raw = '';
  try {
    raw = await chat({
      messages: jsGeneratorMessages({ userInstruction, planContext, htmlSnapshot, designTokens }),
      temperature: 0.4,
      maxTokens: 2048,
    });
  } catch (err) {
    return { js: FALLBACK_JS, fallback: true, error: err.message };
  }

  const js = cleanJs(raw);
  if (!js) {
    return { js: FALLBACK_JS, fallback: true, error: 'Empty JS from model.' };
  }
  return { js, fallback: false };
}

module.exports = { generateJs };
