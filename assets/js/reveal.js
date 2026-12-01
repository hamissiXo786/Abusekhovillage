// Scroll reveals as progressive enhancement: content is visible by default and only hidden
// once JS is running and the user has not asked for reduced motion.

export function initReveal() {
  const items = [...document.querySelectorAll('[data-reveal]')];
  if (!items.length || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Stagger siblings that share a parent (cards, list items), capped so long lists never feel slow.
  const seen = new Map();
  items.forEach((el) => {
    const n = seen.get(el.parentElement) ?? 0;
    seen.set(el.parentElement, n + 1);
    el.style.setProperty('--reveal-delay', `${Math.min(n, 5) * 80}ms`);
  });

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  const root = document.documentElement;
  root.classList.add('js-reveal');
  // Transitions are only switched on a frame later, so applying the hidden state above cannot animate.
  requestAnimationFrame(() => root.classList.add('js-reveal-ready'));
  items.forEach((el) => io.observe(el));
}
