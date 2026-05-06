/**
 * css.fallback.js
 * ---------------
 * Token-driven safety-net stylesheet. Used when the LLM is
 * unreachable. Exported as a builder so the fallback adapts to the
 * design tokens the analyzer produced — light or dark, custom palette,
 * custom typography scale.
 *
 * Aesthetic: light enterprise / ed-tech by default. Generous whitespace,
 * oversized centered hero, restrained gradient accents, slightly
 * rectangular buttons (not pill-shaped) to read as professional rather
 * than playful.
 */

function v(value, fallback) {
  return value && String(value).trim() ? value : fallback;
}

module.exports = function buildFallbackCss(tokens = {}) {
  const theme = tokens.theme || 'light';
  const isDark = theme === 'dark';
  const p = tokens.palette || {};

  const primary     = v(p.primary?.[0] || tokens.primaryColors?.[0], isDark ? '#3B82F6' : '#0056D2');
  const primaryDark = v(p.primary?.[1] || tokens.primaryColors?.[1], isDark ? '#1D4ED8' : '#0F172A');
  const accent      = v(p.accent?.[0]  || tokens.accentColors?.[0],  isDark ? '#8B5CF6' : '#2563EB');
  const accent2     = v(p.accent?.[1]  || tokens.accentColors?.[1],  isDark ? '#22D3EE' : '#7C3AED');
  const bg          = v(p.bg,    isDark ? '#0B1020' : '#FFFFFF');
  const bgAlt       = v(p.bgAlt, isDark ? '#111A2E' : '#F7F8FB');
  const text        = v(p.text,  isDark ? '#F8FAFC' : '#0F172A');
  const muted       = v(p.muted, isDark ? '#94A3B8' : '#475569');
  const border      = v(p.border, isDark ? 'rgba(255,255,255,0.08)' : '#E5E7EB');
  const card        = isDark ? '#111A2E' : '#FFFFFF';

  const fontFamily   = v(tokens.typography?.fontFamily, '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif');
  const heroSize     = v(tokens.typography?.heroSize, 'clamp(2.6rem, 6vw + 0.5rem, 5rem)');
  const sectionSize  = v(tokens.typography?.sectionSize, 'clamp(1.8rem, 3vw + 0.5rem, 2.6rem)');
  const bodySize     = v(tokens.typography?.bodySize, '1.05rem');
  const containerW   = v(tokens.spacing?.containerWidth, '1200px');
  const sectionGap   = v(tokens.spacing?.sectionGap, '120px');

  const heroBgDark = `radial-gradient(900px 500px at 50% -10%, rgba(139,92,246,0.18), transparent 60%),
              radial-gradient(700px 400px at 0% 30%, rgba(34,211,238,0.10), transparent 70%),
              ${bg}`;
  const heroBgLight = `radial-gradient(1100px 600px at 50% -10%, rgba(0, 86, 210, 0.07), transparent 60%),
              radial-gradient(700px 400px at 100% 20%, rgba(124, 58, 237, 0.05), transparent 70%),
              ${bg}`;

  return `:root {
  --primary:      ${primary};
  --primary-dark: ${primaryDark};
  --accent:       ${accent};
  --accent-2:     ${accent2};
  --bg:           ${bg};
  --bg-alt:       ${bgAlt};
  --card:         ${card};
  --text:         ${text};
  --muted:        ${muted};
  --border:       ${border};
  --radius:       12px;
  --radius-lg:    16px;
  --shadow-sm:    0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04);
  --shadow:       0 12px 40px rgba(15, 23, 42, ${isDark ? '0.45' : '0.08'});
  --max-w:        ${containerW};
  --section-gap:  ${sectionGap};
  --ease:         cubic-bezier(.2,.8,.2,1);
}

* { box-sizing: border-box; margin: 0; padding: 0; }

html { scroll-behavior: smooth; }

body {
  font-family: ${fontFamily};
  background: ${isDark ? heroBgDark : heroBgLight};
  color: var(--text);
  font-size: ${bodySize};
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}

img { max-width: 100%; display: block; }
a   { color: inherit; text-decoration: none; }
ul  { list-style: none; }

.container {
  max-width: var(--max-w);
  margin: 0 auto;
  padding: 0 1.5rem;
}

.eyebrow {
  text-transform: uppercase;
  letter-spacing: .14em;
  font-size: .78rem;
  color: var(--accent);
  font-weight: 700;
}

/* ─── HEADER ─────────────────────────────────────────────────────── */
.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  background: ${isDark ? 'rgba(11,16,32,0.6)' : 'rgba(255,255,255,0.72)'};
  border-bottom: 1px solid transparent;
  transition: border-color .25s var(--ease), background .25s var(--ease);
}
.site-header.scrolled {
  border-color: var(--border);
  background: ${isDark ? 'rgba(11,16,32,0.92)' : 'rgba(255,255,255,0.92)'};
}
.header__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1.5rem;
  gap: 2rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: .6rem;
  font-weight: 700;
  font-size: 1.1rem;
  color: var(--text);
}
.brand__mark {
  display: inline-grid;
  place-items: center;
  width: 30px; height: 30px;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--primary), var(--accent));
  color: #fff;
  font-weight: 800;
  font-size: .9rem;
}
.nav__list {
  display: flex; gap: 1.8rem;
  font-weight: 500; color: var(--muted);
  font-size: .95rem;
}
.nav__list a:hover { color: var(--text); }
.header__cta { display: flex; gap: .6rem; }
.nav__toggle {
  display: none;
  background: transparent; border: 0; cursor: pointer;
  width: 36px; height: 36px;
  flex-direction: column; justify-content: center; gap: 5px;
}
.nav__toggle span {
  height: 2px; background: var(--text); border-radius: 2px;
  transition: transform .3s var(--ease), opacity .2s;
}

/* ─── BUTTONS (enterprise rectangle, not pill) ───────────────────── */
.btn {
  display: inline-flex;
  align-items: center;
  gap: .4rem;
  padding: .7rem 1.15rem;
  border-radius: 10px;
  font-weight: 600;
  font-size: .95rem;
  cursor: pointer;
  transition: transform .18s var(--ease), box-shadow .18s var(--ease), background .18s, border-color .18s;
  border: 1px solid transparent;
  white-space: nowrap;
}
.btn--primary {
  background: var(--primary);
  color: #fff;
  box-shadow: 0 1px 0 rgba(255,255,255,0.08) inset, 0 8px 22px rgba(0, 86, 210, 0.18);
}
.btn--primary:hover {
  transform: translateY(-1px);
  background: ${isDark ? 'var(--accent)' : 'var(--primary-dark)'};
  box-shadow: 0 12px 28px rgba(0, 86, 210, 0.24);
}
.btn--ghost {
  background: transparent;
  border-color: var(--border);
  color: var(--text);
}
.btn--ghost:hover {
  background: ${isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)'};
}
.btn--lg { padding: .95rem 1.5rem; font-size: 1rem; }

/* ─── HERO (centered, oversized typography) ──────────────────────── */
.hero {
  padding: 7rem 0 5rem;
  position: relative;
  text-align: center;
}
.hero::before {
  content: "";
  position: absolute; inset: 0;
  pointer-events: none;
  background-image:
    repeating-linear-gradient(115deg,
      ${isDark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)'} 0,
      ${isDark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)'} 1px,
      transparent 1px,
      transparent 90px);
  mask-image: radial-gradient(ellipse at top, black, transparent 70%);
  -webkit-mask-image: radial-gradient(ellipse at top, black, transparent 70%);
}
.hero__inner {
  max-width: 880px;
  margin: 0 auto;
  position: relative;
}
.hero__title {
  font-size: ${heroSize};
  font-weight: 800;
  letter-spacing: -.025em;
  line-height: 1.04;
  margin: 1rem 0 1.4rem;
  color: var(--text);
}
.grad-text {
  background: linear-gradient(120deg, var(--primary) 0%, var(--accent) 60%, var(--accent-2) 100%);
  background-size: 200% auto;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: shimmer 8s linear infinite;
}
@keyframes shimmer { to { background-position: 200% center; } }

.hero__sub {
  font-size: 1.18rem;
  color: var(--muted);
  max-width: 640px;
  margin: 0 auto;
}
.hero__cta {
  display: inline-flex; flex-wrap: wrap; gap: .8rem;
  margin: 2.2rem 0 1.4rem;
}
.hero__trust { font-size: .9rem; color: var(--muted); }
.hero__trust strong { color: var(--text); font-weight: 600; }

/* ─── STATS ──────────────────────────────────────────────────────── */
.stats { padding: 3rem 0; }
.stats__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
}
.stat-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 1.6rem 1.4rem;
  transition: transform .2s var(--ease), box-shadow .2s var(--ease);
  text-align: center;
}
.stat-card:hover { transform: translateY(-3px); box-shadow: var(--shadow); }
.stat-card__num {
  font-size: 2.1rem; font-weight: 800;
  color: var(--primary);
  letter-spacing: -.01em;
}
.stat-card__label { color: var(--muted); margin-top: .25rem; font-size: .95rem; }

/* ─── SECTIONS / FEATURES ────────────────────────────────────────── */
.section-head {
  max-width: 720px; margin: 0 auto 3rem;
  text-align: center;
}
.section-head h2 {
  font-size: ${sectionSize};
  letter-spacing: -.015em;
  margin: .6rem 0 .8rem;
  font-weight: 700;
  color: var(--text);
}
.section-head__sub { color: var(--muted); font-size: 1.05rem; }

.features { padding: var(--section-gap) 0 4rem; background: var(--bg-alt); }
.feature-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.2rem;
}
.feature-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 2rem 1.8rem;
  transition: transform .25s var(--ease), box-shadow .25s var(--ease);
}
.feature-card:hover { transform: translateY(-4px); box-shadow: var(--shadow); }
.feature-card__dot {
  width: 36px; height: 36px; border-radius: 10px;
  background: linear-gradient(135deg, var(--primary), var(--accent));
  margin-bottom: 1rem;
}
.feature-card h3 { font-size: 1.18rem; margin-bottom: .5rem; color: var(--text); }
.feature-card p  { color: var(--muted); font-size: 1rem; }

/* ─── TESTIMONIALS ───────────────────────────────────────────────── */
.testimonials { padding: var(--section-gap) 0 4rem; }
.testimonial-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 1.2rem;
}
.testimonial {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 2rem 1.8rem;
  position: relative;
  transition: transform .25s var(--ease);
}
.testimonial:hover { transform: translateY(-3px); box-shadow: var(--shadow); }
.testimonial::before {
  content: "\\201C";
  position: absolute; top: -.4rem; left: 1.1rem;
  font-size: 3.6rem; color: var(--accent);
  line-height: 1;
}
.testimonial blockquote { color: var(--text); font-size: 1.02rem; margin: 1rem 0; }
.testimonial figcaption strong { display: block; color: var(--text); }
.testimonial figcaption span { color: var(--muted); font-size: .9rem; }

/* ─── FOOTER ─────────────────────────────────────────────────────── */
.footer {
  background: ${isDark ? 'var(--bg-alt)' : '#0F172A'};
  color: ${isDark ? 'var(--text)' : '#E2E8F0'};
  padding: 4rem 0 2rem;
  margin-top: 4rem;
}
.footer .footer__brand .brand__name,
.footer .footer__brand p { color: ${isDark ? 'var(--text)' : '#E2E8F0'}; }
.footer__grid {
  display: grid;
  grid-template-columns: 1.5fr repeat(4, 1fr);
  gap: 2rem;
  margin-bottom: 3rem;
}
.footer__brand p { color: ${isDark ? 'var(--muted)' : '#94A3B8'}; margin-top: 1rem; max-width: 280px; }
.footer h4 { font-size: .85rem; text-transform: uppercase; letter-spacing: .12em; margin-bottom: 1rem; color: ${isDark ? 'var(--muted)' : '#94A3B8'}; }
.footer ul li { margin-bottom: .5rem; }
.footer ul a { color: ${isDark ? 'var(--text)' : '#E2E8F0'}; opacity: .85; transition: opacity .2s; }
.footer ul a:hover { opacity: 1; color: var(--accent); }
.footer__legal {
  display: flex; justify-content: space-between; flex-wrap: wrap; gap: 1rem;
  border-top: 1px solid ${isDark ? 'var(--border)' : 'rgba(255,255,255,0.08)'}; padding-top: 1.5rem;
  font-size: .85rem; color: ${isDark ? 'var(--muted)' : '#94A3B8'};
}

/* ─── REVEAL / FADE-IN-UP ────────────────────────────────────────── */
.fade-in-up {
  opacity: 0;
  transform: translateY(18px);
  transition: opacity .6s var(--ease), transform .6s var(--ease);
}
.fade-in-up.is-visible {
  opacity: 1;
  transform: translateY(0);
}

/* ─── RESPONSIVE ─────────────────────────────────────────────────── */
@media (max-width: 960px) {
  .footer__grid { grid-template-columns: 1fr 1fr; }
  .footer__brand { grid-column: 1 / -1; }
}

@media (max-width: 640px) {
  .nav, .header__cta .btn--ghost { display: none; }
  .nav__toggle { display: flex; }
  .nav.is-open {
    display: flex;
    position: absolute;
    top: 60px; left: 0; right: 0;
    background: var(--bg-alt);
    padding: 1rem 1.5rem;
    border-bottom: 1px solid var(--border);
  }
  .nav.is-open .nav__list { flex-direction: column; gap: 1rem; }
  .hero { padding: 4rem 0 3rem; }
  .footer__grid { grid-template-columns: 1fr; }
  .footer__legal { flex-direction: column; align-items: flex-start; }
}
`;
};
