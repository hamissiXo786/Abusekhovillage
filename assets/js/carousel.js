// Scroll-snap carousel: native swipe/trackpad/keyboard scrolling, plus prev/next buttons and dots.
// Deliberately no autoplay (WCAG 2.2.2): the reader stays in control.

export function initCarousel(root) {
  if (!root) return;
  const track = root.querySelector('[data-track]');
  const slides = [...root.querySelectorAll('[data-slide]')];
  const prev = root.querySelector('[data-carousel-prev]');
  const next = root.querySelector('[data-carousel-next]');
  const dotsWrap = root.querySelector('[data-dots]');
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const goTo = (i) => track.scrollTo({ left: track.clientWidth * i, behavior: reduced() ? 'auto' : 'smooth' });

  const dots = slides.map((_, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'carousel__dot'; b.dataset.dot = '';
    b.setAttribute('aria-label', `Go to testimonial ${i + 1} of ${slides.length}`);
    b.addEventListener('click', () => goTo(i));
    dotsWrap.append(b);
    return b;
  });

  root.classList.add('is-ready'); // slides only dim once JS can also mark the active one
  let current = -1;
  const update = () => {
    const i = Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth)));
    if (i === current) return;
    current = i;
    slides.forEach((sl, k) => sl.classList.toggle('is-active', k === i));
    dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    prev.disabled = i === 0;
    next.disabled = i === slides.length - 1;
  };

  let ticking = false;
  track.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); } }, { passive: true });
  prev.addEventListener('click', () => goTo(Math.max(0, current - 1)));
  next.addEventListener('click', () => goTo(Math.min(slides.length - 1, current + 1)));
  window.addEventListener('resize', () => { track.scrollTo({ left: track.clientWidth * Math.max(current, 0), behavior: 'auto' }); });
  requestAnimationFrame(update);
}
