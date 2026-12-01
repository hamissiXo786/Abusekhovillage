// Header scroll state, mobile drawer (focus trap, Esc, inert background) and back-to-top.

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function initHeader() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  let ticking = false;
  const update = () => {
    header.dataset.scrolled = String(window.scrollY > 24);
    ticking = false;
  };
  requestAnimationFrame(update); // first read waits for the first frame instead of forcing layout during script evaluation
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
}

export function initDrawer() {
  const drawer = document.getElementById('drawer');
  const toggle = document.querySelector('.menu-toggle');
  if (!drawer || !toggle) return;
  const panel = drawer.querySelector('.drawer__panel');
  const closeBtn = drawer.querySelector('[data-drawer-close]');
  const siblings = [...document.body.children].filter((el) => el !== drawer && el.tagName !== 'SCRIPT');
  let lastFocus = null;

  const setOpen = (open) => {
    drawer.dataset.open = String(open);
    toggle.setAttribute('aria-expanded', String(open));
    document.body.dataset.drawerOpen = String(open);
    siblings.forEach((el) => { open ? el.setAttribute('inert', '') : el.removeAttribute('inert'); });
    if (open) {
      lastFocus = document.activeElement;
      requestAnimationFrame(() => closeBtn.focus());
    } else if (lastFocus) {
      lastFocus.focus();
    }
  };

  toggle.addEventListener('click', () => setOpen(true));
  closeBtn.addEventListener('click', () => setOpen(false));
  drawer.querySelector('.drawer__backdrop').addEventListener('click', () => setOpen(false));
  drawer.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', () => setOpen(false)));

  document.addEventListener('keydown', (e) => {
    if (drawer.dataset.open !== 'true') return;
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key !== 'Tab') return;
    const items = [...panel.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // Close if the viewport grows to desktop while open.
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (m) => { if (m.matches) setOpen(false); });
}

export function initToTop() {
  const btn = document.querySelector('.to-top');
  if (!btn) return;
  const onScroll = () => { btn.dataset.visible = String(window.scrollY > window.innerHeight * 0.8); };
  requestAnimationFrame(onScroll);
  window.addEventListener('scroll', onScroll, { passive: true });
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
}
