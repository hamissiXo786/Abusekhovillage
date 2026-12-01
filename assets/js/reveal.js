// Scroll reveals as progressive enhancement: content is visible by default and only hidden
// once JS is running and the visitor has not asked for reduced motion.
//
// Markup: data-reveal            slide up + fade (default)
//         data-reveal="left"     slide in from the left     data-reveal="right"  from the right
//         data-reveal="scale"    fade + gentle scale-up     data-reveal="fade"   fade only
// Siblings stagger automatically. Section headings (eyebrow, title, text) reveal piece by piece.

const REVEAL_MS = 800;

export function initReveal() {
  // Section headings are revealed one element at a time without cluttering the markup.
  document.querySelectorAll('.section-head > *').forEach((el) => { if (!el.hasAttribute('data-reveal')) el.setAttribute('data-reveal', ''); });

  const items = [...document.querySelectorAll('[data-reveal]')];
  if (!items.length || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Stagger siblings that share a parent (cards, list items), capped so long lists never feel slow.
  const seen = new Map();
  const delays = new Map();
  items.forEach((el) => {
    const n = seen.get(el.parentElement) ?? 0;
    seen.set(el.parentElement, n + 1);
    const ms = Math.min(n, 5) * 80;
    delays.set(el, ms);
    el.style.setProperty('--reveal-delay', `${ms}ms`);
  });

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.classList.add('is-visible');
      io.unobserve(el);
      // Once settled, hand the element back to its own styles so hover transitions are not slowed by the reveal's delay.
      setTimeout(() => {
        el.removeAttribute('data-reveal');
        el.classList.remove('is-visible');
        el.style.removeProperty('--reveal-delay');
      }, REVEAL_MS + delays.get(el) + 120);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  const root = document.documentElement;
  root.classList.add('js-reveal');
  // Transitions are only switched on a frame later, so applying the hidden state above cannot animate.
  requestAnimationFrame(() => root.classList.add('js-reveal-ready'));
  items.forEach((el) => io.observe(el));
}
