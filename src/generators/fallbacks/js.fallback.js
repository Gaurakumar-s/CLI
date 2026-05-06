/**
 * js.fallback.js
 * --------------
 * Vanilla-JS interactions for the fallback page: header scroll-state,
 * mobile-nav toggle, smooth-scroll for anchor links, IntersectionObserver
 * fade-ins, and a friendly console banner.
 */

module.exports = `(function () {
  'use strict';

  /* Console banner */
  try {
    console.log(
      '%c Scaler clone %c built by the CLI AI agent ',
      'background:#6c4cff;color:#fff;padding:4px 8px;border-radius:4px 0 0 4px;font-weight:700;',
      'background:#ff5da2;color:#fff;padding:4px 8px;border-radius:0 4px 4px 0;'
    );
  } catch (_) {}

  /* Year stamp in footer */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* Sticky header — toggle .scrolled */
  var header = document.querySelector('[data-header]');
  if (header) {
    var onScroll = function () {
      if (window.scrollY > 12) header.classList.add('scrolled');
      else header.classList.remove('scrolled');
    };
    document.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* Mobile nav toggle */
  var toggle = document.querySelector('[data-toggle="nav"]');
  var nav = document.querySelector('.nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'A') {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* Smooth-scroll for in-page anchors */
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener('click', function (e) {
      var id = link.getAttribute('href');
      if (!id || id === '#') return;
      var target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  /* IntersectionObserver fade-in */
  var revealEls = document.querySelectorAll('.fade-in-up');
  if ('IntersectionObserver' in window && revealEls.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* Friendly CTA toast */
  document.querySelectorAll('[data-cta]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      // Demo only — prevent actual navigation on placeholder #
      if (btn.getAttribute('href') === '#') {
        e.preventDefault();
        var label = btn.dataset.cta || 'click';
        console.log('[demo] CTA fired:', label);
      }
    });
  });
})();
`;
