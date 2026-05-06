/**
 * designAnalyzer.js
 * -----------------
 * Turns the raw fetch snapshot from src/tools/fetchWebsite.js into a
 * compact design-token object the generators can use to ground their
 * output. Two analysis paths are available:
 *
 *   1. Heuristic — pure JS, no LLM. Always runs first so the agent can
 *      proceed even with no API key.
 *   2. LLM enrichment — passes a digest of the snapshot to the chat
 *      model and asks it to refine the heuristic tokens with a more
 *      tasteful read of the site (theme polarity, font scale, palette).
 *      If it fails or returns garbage we keep the heuristic result.
 *
 * The output schema is intentionally small and stable:
 *   {
 *     theme:      "light" | "dark",
 *     siteName:   string,
 *     summary:    string,
 *     primaryColors: string[],          // hex / css colours
 *     accentColors:  string[],
 *     typography: { heroSize, sectionSize, bodySize, fontFamily, fontWeight },
 *     spacing:    { sectionGap, containerWidth, paddingY },
 *     navbar:     { alignment, ctaPosition, items: string[] },
 *     hero:       { layout, hasGradientText, hasBackgroundPattern,
 *                   headline, subheadline, ctas: string[] },
 *     sections:   string[],             // ordered section labels
 *     style:      { rounded, shadowy, animated, density } // qualitative
 *   }
 */

const { chat } = require('./aiClient');
const { designAnalyzerMessages } = require('../utils/prompts');
const logger = require('../utils/logger');

/* ─── Heuristics ──────────────────────────────────────────────────── */

const NAMED_DARK = new Set(['black', 'navy', 'midnightblue', 'darkslategray']);
const NAMED_LIGHT = new Set(['white', 'whitesmoke', 'snow', 'ivory', 'lightgray']);

function parseHexLuminance(hex) {
  const m = hex.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function parseRgbLuminance(rgb) {
  const m = rgb.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!m) return null;
  const r = parseInt(m[1], 10) / 255;
  const g = parseInt(m[2], 10) / 255;
  const b = parseInt(m[3], 10) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function colourLuminance(value) {
  if (!value) return null;
  const v = value.toLowerCase().trim();
  if (NAMED_DARK.has(v)) return 0.05;
  if (NAMED_LIGHT.has(v)) return 0.95;
  return parseHexLuminance(v) ?? parseRgbLuminance(v);
}

function inferTheme(snapshot) {
  const candidates = [];
  for (const bg of snapshot.styleHints?.backgrounds || []) {
    const lum = colourLuminance(bg);
    if (lum != null) candidates.push(lum);
  }
  if (candidates.length === 0) {
    // No inline cues — most modern ed-tech / SaaS marketing sites are
    // light-mode by default, so we default to light to avoid the
    // "blindly generate a dark gradient page" failure mode.
    return 'light';
  }
  const avg = candidates.reduce((a, b) => a + b, 0) / candidates.length;
  return avg < 0.5 ? 'dark' : 'light';
}

function inferSiteName(snapshot) {
  if (snapshot.title) {
    // "Scaler — ..." → "Scaler"
    return snapshot.title.split(/[—–|·•:-]/)[0].trim() || snapshot.title.trim();
  }
  try {
    const u = new URL(snapshot.url);
    return u.hostname.replace(/^www\./, '').split('.')[0];
  } catch {
    return 'Site';
  }
}

function inferFontFamily(snapshot) {
  const fonts = (snapshot.styleHints?.fonts || []).join(', ');
  if (/inter/i.test(fonts)) return '"Inter", system-ui, sans-serif';
  if (/manrope/i.test(fonts)) return '"Manrope", system-ui, sans-serif';
  if (/poppins/i.test(fonts)) return '"Poppins", system-ui, sans-serif';
  if (/dm sans/i.test(fonts)) return '"DM Sans", system-ui, sans-serif';
  if (/roboto/i.test(fonts)) return '"Roboto", system-ui, sans-serif';
  if (/lato/i.test(fonts)) return '"Lato", system-ui, sans-serif';
  if (/source\s*sans/i.test(fonts)) return '"Source Sans 3", system-ui, sans-serif';
  return '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
}

function inferPalette(theme) {
  // Reasonable defaults that match "professional ed-tech / enterprise" feel.
  // Generators are encouraged to refine these via LLM enrichment.
  if (theme === 'dark') {
    return {
      primary: ['#3B82F6', '#0F172A'],
      accent:  ['#8B5CF6', '#22D3EE'],
      bg:      '#0B1020',
      bgAlt:   '#111A2E',
      text:    '#F8FAFC',
      muted:   '#94A3B8',
      border:  'rgba(255,255,255,0.08)',
    };
  }
  return {
    primary: ['#0056D2', '#0F172A'],
    accent:  ['#2563EB', '#7C3AED'],
    bg:      '#FFFFFF',
    bgAlt:   '#F7F8FB',
    text:    '#0F172A',
    muted:   '#475569',
    border:  '#E5E7EB',
  };
}

function inferHero(snapshot) {
  const headline = snapshot.headings?.h1?.[0] || null;
  // Subheadline: prefer description meta, else first H2 if it sits near top.
  const subheadline =
    snapshot.description ||
    snapshot.headings?.h2?.[0] ||
    null;
  const heroCtas = (snapshot.ctas || []).filter(c =>
    /apply|start|get|join|enroll|book|learn|explore|sign|try/i.test(c)
  ).slice(0, 3);

  return {
    layout: 'centered',
    hasGradientText: true,
    hasBackgroundPattern: true,
    headline,
    subheadline,
    ctas: heroCtas.length ? heroCtas : ['Get started', 'Learn more'],
  };
}

function inferSections(snapshot) {
  const out = [];
  for (const s of snapshot.sections || []) {
    if (s.heading) out.push(s.heading);
    else if (s.id) out.push(s.id);
    else if (s.classes) out.push(s.classes.split(' ')[0]);
  }
  // Dedup + cap.
  const seen = new Set();
  return out.filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 8);
}

function inferStyle(snapshot) {
  const cues = snapshot.layoutCues || {};
  return {
    rounded: cues.cardHits > 4 ? 'medium' : 'small',
    shadowy: cues.cardHits > 4,
    animated: 'subtle',
    density: cues.gridHits + cues.flexHits > 20 ? 'rich' : 'spacious',
  };
}

function heuristicTokens(snapshot) {
  const theme = inferTheme(snapshot);
  const palette = inferPalette(theme);
  const fontFamily = inferFontFamily(snapshot);

  return {
    theme,
    siteName: inferSiteName(snapshot),
    summary:
      snapshot.description ||
      `Inspired-by clone of ${snapshot.url} — structurally similar, original copy.`,
    primaryColors: palette.primary,
    accentColors:  palette.accent,
    palette,
    typography: {
      heroSize:    'clamp(2.6rem, 6vw + 0.5rem, 5rem)',
      sectionSize: 'clamp(1.8rem, 3vw + 0.5rem, 2.8rem)',
      bodySize:    '1.05rem',
      fontFamily,
      fontWeight:  '700',
    },
    spacing: {
      sectionGap:     '120px',
      containerWidth: '1200px',
      paddingY:       '96px',
    },
    navbar: {
      alignment:   'horizontal',
      ctaPosition: 'right',
      items:       (snapshot.navItems || []).slice(0, 6),
    },
    hero: inferHero(snapshot),
    sections: inferSections(snapshot),
    style: inferStyle(snapshot),
  };
}

/* ─── LLM enrichment (optional) ───────────────────────────────────── */

function safeJson(raw) {
  if (!raw) return null;
  let s = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1) return null;
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return null; }
}

function mergeTokens(base, override) {
  if (!override || typeof override !== 'object') return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (v == null) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (typeof v === 'object' && !Array.isArray(v)) {
      out[k] = { ...(base[k] || {}), ...v };
    } else {
      out[k] = v;
    }
  }
  return out;
}

async function enrichWithLlm(snapshot, baseTokens) {
  try {
    const messages = designAnalyzerMessages({ snapshot, baseTokens });
    const raw = await chat({ messages, temperature: 0.2, maxTokens: 900 });
    const parsed = safeJson(raw);
    if (!parsed) return null;
    return parsed;
  } catch (err) {
    logger.warn(`Design analyzer LLM enrichment failed (${err.message}). Using heuristic tokens.`);
    return null;
  }
}

/**
 * Produce design tokens for a fetched site.
 * @param {object} snapshot - output of fetchWebsite()
 * @param {object} [opts]
 * @param {boolean} [opts.useLlm=true]
 */
async function analyzeDesign(snapshot, opts = {}) {
  const useLlm = opts.useLlm !== false;
  const base = heuristicTokens(snapshot);
  if (!useLlm) return base;

  const enriched = await enrichWithLlm(snapshot, base);
  return enriched ? mergeTokens(base, enriched) : base;
}

/** Render the tokens as a compact human-readable plan banner. */
function tokensToPlanLines(tokens) {
  const lines = [];
  lines.push(`theme:        ${tokens.theme}`);
  lines.push(`primary:      ${(tokens.primaryColors || []).join(', ')}`);
  lines.push(`accent:       ${(tokens.accentColors || []).join(', ')}`);
  lines.push(`font:         ${tokens.typography?.fontFamily}`);
  lines.push(`hero size:    ${tokens.typography?.heroSize}`);
  lines.push(`section gap:  ${tokens.spacing?.sectionGap}`);
  lines.push(`container:    ${tokens.spacing?.containerWidth}`);
  lines.push(`navbar:       ${tokens.navbar?.alignment}, CTA on ${tokens.navbar?.ctaPosition}`);
  lines.push(`nav items:    ${(tokens.navbar?.items || []).join(' · ') || '(default)'}`);
  lines.push(`sections:     ${(tokens.sections || []).join(' · ') || '(default set)'}`);
  lines.push(`hero layout:  ${tokens.hero?.layout}, gradient=${tokens.hero?.hasGradientText}`);
  return lines;
}

module.exports = { analyzeDesign, heuristicTokens, tokensToPlanLines };
