/**
 * htmlGenerator.js
 * ----------------
 * Produces a full index.html document by asking the LLM, then sanitising
 * the output so we always end up writing valid HTML to disk.
 */

const { chat } = require('../agent/aiClient');
const { htmlGeneratorMessages, sectionModifyMessages } = require('../utils/prompts');

const buildFallbackHtml = require('./fallbacks/html.fallback');

/** Strip markdown fences and stray prose around a code block. */
function cleanCodeOutput(raw, hint = 'html') {
  if (!raw) return '';
  let s = raw.trim();

  // ```html … ``` → keep middle
  const fenced = new RegExp('```(?:' + hint + '|HTML|html|js|css)?\\s*([\\s\\S]*?)```', 'i');
  const m = s.match(fenced);
  if (m && m[1]) s = m[1].trim();

  // For HTML, trim everything before <!DOCTYPE> if present.
  const doctype = s.match(/<!DOCTYPE[\s\S]*$/i);
  if (doctype) s = doctype[0];

  return s.trim();
}

async function generateHtml({ userInstruction, planContext, existingHtml, designTokens, layoutPlan }) {
  let raw = '';
  try {
    raw = await chat({
      messages: htmlGeneratorMessages({ userInstruction, planContext, existingHtml, designTokens, layoutPlan }),
      temperature: 0.5,
      maxTokens: 4096,
    });
  } catch (err) {
    return { html: buildFallbackHtml(designTokens), fallback: true, error: err.message };
  }

  const html = cleanCodeOutput(raw, 'html');
  if (!html.toLowerCase().includes('<!doctype html')) {
    return {
      html: buildFallbackHtml(designTokens),
      fallback: true,
      error: 'Model output was not a valid HTML document.',
    };
  }
  return { html, fallback: false };
}

async function modifySection({ section, instruction, existingHtml, designTokens }) {
  const raw = await chat({
    messages: sectionModifyMessages({ section, instruction, existingHtml, designTokens }),
    temperature: 0.5,
    maxTokens: 2048,
  });
  return cleanCodeOutput(raw, 'html');
}

module.exports = { generateHtml, modifySection };
