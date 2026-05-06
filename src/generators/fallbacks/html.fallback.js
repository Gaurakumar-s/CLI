/**
 * html.fallback.js
 * ----------------
 * Token-driven safety-net markup. Used when the LLM is unreachable or
 * returns something unparseable. Exported as a builder function so the
 * fallback adapts to whatever design tokens the analyzer produced
 * instead of always shipping a Scaler-flavoured page.
 */

function escapeHtml(s = '') {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pickTwoWords(headline = '') {
  // Pull 1-2 mid-sentence words that look like keywords for the gradient span.
  const words = headline.replace(/[.,!?]/g, '').split(/\s+/).filter(Boolean);
  if (words.length < 3) return null;
  // Prefer pairs after the verb.
  const start = Math.min(2, words.length - 2);
  return words.slice(start, start + 2).join(' ');
}

function splitHeadline(headline) {
  if (!headline) return { before: 'Build the career', highlight: 'you actually want', after: '' };
  const pair = pickTwoWords(headline);
  if (!pair) return { before: headline, highlight: '', after: '' };
  const idx = headline.toLowerCase().indexOf(pair.toLowerCase());
  if (idx < 0) return { before: headline, highlight: '', after: '' };
  return {
    before: headline.slice(0, idx).trim(),
    highlight: headline.slice(idx, idx + pair.length),
    after: headline.slice(idx + pair.length).trim(),
  };
}

module.exports = function buildFallbackHtml(tokens = {}) {
  const siteName = tokens.siteName || 'Academy';
  const initial = (siteName.trim()[0] || 'A').toUpperCase();
  const summary = tokens.summary ||
    'Structured, mentor-led learning that takes you from curious to confident.';
  const navItems = (tokens.navbar?.items?.length ? tokens.navbar.items : ['Programs', 'Outcomes', 'Stories', 'Company']);
  const ctas = tokens.hero?.ctas?.length ? tokens.hero.ctas : ['Get started', 'Explore programs'];
  const headline = tokens.hero?.headline || 'Accelerate the career you actually want.';
  const subheadline = tokens.hero?.subheadline ||
    'Live cohorts, hands-on projects, and 1:1 mentorship from engineers at top product companies.';
  const sections = tokens.sections?.length ? tokens.sections.slice(0, 4) : ['Why us', 'Programs', 'Outcomes', 'Stories'];
  const eyebrow = `For ambitious learners`;

  const parts = splitHeadline(headline);

  const navHtml = navItems.slice(0, 6).map((label, i) => {
    const id = ['features', 'stats', 'testimonials', 'programs', 'about', 'footer'][i] || 'footer';
    return `            <li><a href="#${id}">${escapeHtml(label)}</a></li>`;
  }).join('\n');

  const featureCards = [
    { title: 'Live mentor-led classes', body: 'Cohort-based, taught by senior practitioners — not pre-recorded videos.' },
    { title: '1:1 mentorship',           body: 'Weekly sessions reviewing your code, goals and career strategy.' },
    { title: 'Outcome-driven',           body: 'A dedicated career team, mock interviews, and a hiring partner network.' },
  ].map(c => `
          <article class="feature-card fade-in-up">
            <div class="feature-card__dot"></div>
            <h3>${escapeHtml(c.title)}</h3>
            <p>${escapeHtml(c.body)}</p>
          </article>`).join('');

  const stats = [
    { num: '20K+',  label: 'Learners enrolled' },
    { num: '500+',  label: 'Hiring partners' },
    { num: '4.8/5', label: 'Learner rating' },
    { num: '120+',  label: 'Countries reached' },
  ].map(s => `
          <article class="stat-card fade-in-up">
            <div class="stat-card__num">${escapeHtml(s.num)}</div>
            <div class="stat-card__label">${escapeHtml(s.label)}</div>
          </article>`).join('');

  const testimonials = [
    { q: 'The structure and mentorship turned a year of guesswork into a real career path.', name: 'A. Mehta', role: 'Software Engineer' },
    { q: 'Live classes felt like working at a real company — code reviews were the unlock.', name: 'P. Iyer', role: 'Backend Engineer' },
    { q: 'Mock interviews were the unfair advantage. I switched roles within a year.', name: 'R. Sharma', role: 'Product Engineer' },
  ].map(t => `
          <figure class="testimonial fade-in-up">
            <blockquote>${escapeHtml(t.q)}</blockquote>
            <figcaption>
              <strong>${escapeHtml(t.name)}</strong>
              <span>${escapeHtml(t.role)}</span>
            </figcaption>
          </figure>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(siteName)} — ${escapeHtml(headline)}</title>
  <meta name="description" content="${escapeHtml(summary)}" />
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <header class="site-header" data-header>
    <div class="container header__inner">
      <a class="brand" href="#" aria-label="${escapeHtml(siteName)} home">
        <span class="brand__mark">${escapeHtml(initial)}</span>
        <span class="brand__name">${escapeHtml(siteName)}</span>
      </a>

      <nav class="nav" aria-label="Primary navigation">
        <ul class="nav__list" data-nav>
${navHtml}
        </ul>
      </nav>

      <div class="header__cta">
        <a class="btn btn--ghost" href="#" data-cta="login">Sign in</a>
        <a class="btn btn--primary" href="#" data-cta="apply">${escapeHtml(ctas[0])}</a>
      </div>

      <button class="nav__toggle" data-toggle="nav" aria-label="Open menu" aria-expanded="false">
        <span></span><span></span><span></span>
      </button>
    </div>
  </header>

  <main>
    <section id="hero" class="hero">
      <div class="container hero__inner">
        <p class="eyebrow fade-in-up">${escapeHtml(eyebrow)}</p>
        <h1 class="hero__title fade-in-up">
          ${escapeHtml(parts.before)} <span class="grad-text">${escapeHtml(parts.highlight)}</span> ${escapeHtml(parts.after)}
        </h1>
        <p class="hero__sub fade-in-up">${escapeHtml(subheadline)}</p>
        <div class="hero__cta fade-in-up">
          <a class="btn btn--primary btn--lg" href="#" data-cta="apply">${escapeHtml(ctas[0])}</a>
          <a class="btn btn--ghost btn--lg" href="#features" data-cta="learn">${escapeHtml(ctas[1] || 'Learn more')}</a>
        </div>
        <p class="hero__trust fade-in-up">
          Trusted by learners across <strong>${escapeHtml(sections.slice(0, 4).join(' · '))}</strong>
        </p>
      </div>
    </section>

    <section id="stats" class="stats">
      <div class="container">
        <div class="stats__grid">${stats}
        </div>
      </div>
    </section>

    <section id="features" class="features">
      <div class="container">
        <header class="section-head fade-in-up">
          <p class="eyebrow">Why ${escapeHtml(siteName)}</p>
          <h2>A program built like a high-performance team.</h2>
          <p class="section-head__sub">Structured, mentor-led learning. Live cohorts. Real engineers. No fluff.</p>
        </header>

        <div class="feature-grid">${featureCards}
        </div>
      </div>
    </section>

    <section id="testimonials" class="testimonials">
      <div class="container">
        <header class="section-head fade-in-up">
          <p class="eyebrow">Learner stories</p>
          <h2>Built for outcomes, told by alumni.</h2>
        </header>

        <div class="testimonial-grid">${testimonials}
        </div>
      </div>
    </section>
  </main>

  <footer id="footer" class="footer">
    <div class="container footer__grid">
      <div class="footer__brand">
        <span class="brand__mark">${escapeHtml(initial)}</span>
        <span class="brand__name">${escapeHtml(siteName)}</span>
        <p>${escapeHtml(summary)}</p>
      </div>

      <div>
        <h4>Programs</h4>
        <ul>
          <li><a href="#">Software Engineering</a></li>
          <li><a href="#">Data &amp; ML</a></li>
          <li><a href="#">DevOps</a></li>
          <li><a href="#">Product</a></li>
        </ul>
      </div>

      <div>
        <h4>Company</h4>
        <ul>
          <li><a href="#">About</a></li>
          <li><a href="#">Careers</a></li>
          <li><a href="#">Blog</a></li>
          <li><a href="#">Press</a></li>
        </ul>
      </div>

      <div>
        <h4>Resources</h4>
        <ul>
          <li><a href="#">Events</a></li>
          <li><a href="#">Reviews</a></li>
          <li><a href="#">Contact</a></li>
        </ul>
      </div>

      <div>
        <h4>Connect</h4>
        <ul>
          <li><a href="#">LinkedIn</a></li>
          <li><a href="#">YouTube</a></li>
          <li><a href="#">Instagram</a></li>
        </ul>
      </div>
    </div>

    <div class="footer__legal container">
      <span>© <span data-year>2026</span> ${escapeHtml(siteName)} clone — generated by the CLI AI agent.</span>
      <span>Made as a learning project — inspired-by, not affiliated.</span>
    </div>
  </footer>

  <script src="script.js"></script>
</body>
</html>
`;
};
