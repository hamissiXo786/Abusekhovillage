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
