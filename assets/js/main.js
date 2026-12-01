import { initHeader, initDrawer, initToTop } from './nav.js';
import { initBooking } from './booking.js';
import { initTabs } from './tabs.js';
import { initCarousel } from './carousel.js';
import { initReveal } from './reveal.js';

initHeader();
initDrawer();
initToTop();
initBooking();
initTabs(document.querySelector('.venue-tabs'));
initCarousel(document.querySelector('[data-carousel]'));
initReveal();

// Images inside hidden tab panels never load while lazy (display:none), which would leave a blank image on first tab switch.
// Load them eagerly once the venue section is close to the viewport.
const venue = document.getElementById('venue');
if (venue && 'IntersectionObserver' in window) {
  const preload = new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    venue.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
    io.disconnect();
  }, { rootMargin: '800px 0px' });
  preload.observe(venue);
}
