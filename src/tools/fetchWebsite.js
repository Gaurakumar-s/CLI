/**
 * fetchWebsite.js
 * ---------------
 * Real-website understanding tool. Given a URL, fetches the HTML, parses
 * it with cheerio and extracts a structured snapshot of the page so the
 * agent can ground its generation in real layout/typography/colour cues
 * rather than imagining a design from scratch.
 *
 * Output is intentionally heuristic — we are NOT trying to clone the
 * page byte-for-byte. We extract enough signal (headings, nav items,
 * section composition, button labels, colour/typography hints) for the
 * downstream design analyzer to produce useful design tokens.
 */

const axios = require('axios');
const cheerio = require('cheerio');

const DEFAULT_TIMEOUT = 15_000;
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0 Safari/537.36 AI-Cloner/1.0';
const MAX_HTML_BYTES = 1_500_000; // 1.5MB cap

/** Pull the first URL out of a free-text instruction, or return null. */
function extractUrl(text) {
  if (!text) return null;
  const m = text.match(/https?:\/\/[^\s)>"']+/i);
  return m ? m[0].replace(/[).,;]+$/, '') : null;
}

/** Best-effort lookup of inline / linked CSS to surface colour hints. */
function extractInlineStyleHints($) {
  const hints = { backgrounds: [], colors: [], fonts: [] };

  // <body style="...">, <header style="..."> etc.
  $('[style]').each((_, el) => {
    const style = $(el).attr('style') || '';
    const bg = style.match(/background(?:-color)?\s*:\s*([^;]+)/i);
    if (bg) hints.backgrounds.push(bg[1].trim());
    const color = style.match(/(?<!background-)color\s*:\s*([^;]+)/i);
    if (color) hints.colors.push(color[1].trim());
    const font = style.match(/font-family\s*:\s*([^;]+)/i);
    if (font) hints.fonts.push(font[1].trim());
  });

  // <meta name="theme-color">
  const metaTheme = $('meta[name="theme-color"]').attr('content');
  if (metaTheme) hints.backgrounds.unshift(metaTheme);

  // Linked Google Fonts
  $('link[rel="stylesheet"][href*="fonts.googleapis.com"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const m = href.match(/family=([^&:]+)/);
    if (m) hints.fonts.push(decodeURIComponent(m[1].replace(/\+/g, ' ')));
  });

  return hints;
}

/** Read the rendered text of an element, collapsing whitespace. */
function readText($el) {
  const t = $el.text() || '';
  return t.replace(/\s+/g, ' ').trim();
}

/** Identify nav items inside the first <nav> / header. */
function extractNavItems($) {
  const items = [];
  const $nav = $('header nav').first().length ? $('header nav').first() : $('nav').first();
  $nav.find('a').each((_, el) => {
    const label = readText($(el));
    if (label && label.length < 40) items.push(label);
  });
  return items.slice(0, 10);
}

/** Top-level CTA labels (rough heuristic: short link/button text in header/hero). */
function extractCtas($) {
  const ctas = new Set();
  $('header a, header button, [class*="cta" i], a.btn, button.btn, a[role="button"], button[role="button"]')
    .each((_, el) => {
      const label = readText($(el));
      if (label && label.length > 1 && label.length < 40) ctas.add(label);
    });
  return Array.from(ctas).slice(0, 8);
}

/** Headings outline — gives a sense of section composition. */
function extractHeadings($) {
  const out = { h1: [], h2: [], h3: [] };
  $('h1').each((_, el) => out.h1.push(readText($(el))));
  $('h2').each((_, el) => out.h2.push(readText($(el))));
  $('h3').each((_, el) => out.h3.push(readText($(el))));
  out.h1 = out.h1.filter(Boolean).slice(0, 4);
  out.h2 = out.h2.filter(Boolean).slice(0, 12);
  out.h3 = out.h3.filter(Boolean).slice(0, 16);
  return out;
}

/** Top-level "section-like" blocks — a hint at hierarchy. */
function extractSections($) {
  const blocks = [];
  $('main > *, body > section, body > div[class*="section" i], body > div[class*="hero" i]')
    .each((_, el) => {
      const $el = $(el);
      const tag = el.tagName || el.name;
      const heading = readText($el.find('h1, h2').first()) || null;
      const cls = ($el.attr('class') || '').split(/\s+/).filter(Boolean).slice(0, 4).join(' ');
      const id = $el.attr('id') || null;
      blocks.push({ tag, id, classes: cls, heading });
    });
  return blocks.slice(0, 12);
}

/** Crude "is this layout grid-heavy?" check. */
function detectLayoutCues($) {
  const html = $.html() || '';
  const gridHits = (html.match(/(grid-template|display:\s*grid|display:grid)/gi) || []).length;
  const flexHits = (html.match(/(display:\s*flex|display:flex|flex-direction)/gi) || []).length;
  const cardHits = $('[class*="card" i]').length;
  const containerHits = $('[class*="container" i], [class*="wrapper" i]').length;
  return { gridHits, flexHits, cardHits, containerHits };
}

/**
 * Fetch and parse a URL.
 * @param {string} url
 * @param {object} [opts]
 * @returns {Promise<object>} structured snapshot
 */
async function fetchWebsite(url, opts = {}) {
  if (!url || !/^https?:\/\//i.test(url)) {
    throw new Error(`fetchWebsite: invalid URL "${url}"`);
  }

  const res = await axios.get(url, {
    timeout: opts.timeout || DEFAULT_TIMEOUT,
    maxContentLength: MAX_HTML_BYTES,
    headers: {
      'User-Agent': opts.userAgent || DEFAULT_UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.8',
    },
    validateStatus: s => s >= 200 && s < 400,
  });

  const html = typeof res.data === 'string' ? res.data : String(res.data || '');
  const $ = cheerio.load(html);

  const title = readText($('title').first()) || readText($('h1').first()) || null;
  const description =
    $('meta[name="description"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    null;

  const headings = extractHeadings($);
  const navItems = extractNavItems($);
  const ctas = extractCtas($);
  const sections = extractSections($);
  const styleHints = extractInlineStyleHints($);
  const layoutCues = detectLayoutCues($);

  // Trim the raw HTML we hand back so we don't blow context budgets later.
  const trimmedHtml = html.length > 40_000 ? html.slice(0, 40_000) + '\n<!-- truncated -->' : html;

  return {
    url,
    fetchedAt: new Date().toISOString(),
    httpStatus: res.status,
    title,
    description,
    headings,
    navItems,
    ctas,
    sections,
    styleHints,
    layoutCues,
    rawHtml: trimmedHtml,
    rawHtmlBytes: html.length,
  };
}

module.exports = { fetchWebsite, extractUrl };
