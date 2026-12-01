const { start, check, done } = require('./lib.cjs');
(async () => {
  const { base, browser, close } = await start();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await page.evaluate(() => { document.querySelector('main').style.minHeight = '2400px'; });

  const fonts = await page.evaluate(async () => { await document.fonts.ready; return ['400 1em "Caveat Brush"', '400 1em "DM Sans"', '600 1em "Fraunces"'].map((f) => [f, document.fonts.check(f)]).concat([['loaded faces', [...document.fonts].filter((f) => f.status === 'loaded').length]]); });
  check('self-hosted fonts actually load (Caveat Brush, DM Sans, Fraunces)', fonts.slice(0, 3).every(([, ok]) => ok) && fonts[3][1] >= 3, JSON.stringify(fonts));
  check('no requests to third-party hosts', await page.evaluate(() => performance.getEntriesByType('resource').every((r) => new URL(r.name).host === location.host)));
  check('main is programmatically focusable (skip link target)', await page.evaluate(() => document.getElementById('main').tabIndex === -1));
  check('no horizontal scroll at 390px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  check('desktop nav hidden on mobile', await page.locator('.primary-nav').isHidden());
  check('hamburger visible on mobile', await page.locator('.menu-toggle').first().isVisible());

  // drawer
  await page.locator('.site-header .menu-toggle').click();
  await page.waitForTimeout(450);
  check('drawer opens (aria-expanded true)', (await page.locator('.site-header .menu-toggle').getAttribute('aria-expanded')) === 'true');
  check('background inert while open', await page.evaluate(() => document.querySelector('main').hasAttribute('inert')));
  check('focus moves into drawer', await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)));
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  check('focus stays trapped after 12 tabs', await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(450);
  check('Esc closes drawer', (await page.locator('#drawer').getAttribute('data-open')) === 'false');
  check('inert removed after close', await page.evaluate(() => !document.querySelector('main').hasAttribute('inert')));
  check('focus returns to toggle', await page.evaluate(() => document.activeElement.classList.contains('menu-toggle')));

  // scroll state
  check('header transparent at top', (await page.locator('.site-header').getAttribute('data-scrolled')) === 'false');
  await page.mouse.wheel(0, 1000); await page.waitForTimeout(500);
  check('header solid after scroll', (await page.locator('.site-header').getAttribute('data-scrolled')) === 'true');
  check('back-to-top visible after scroll', (await page.locator('.to-top').getAttribute('data-visible')) === 'true');

  // desktop
  await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
  check('desktop nav visible at 1440', await page.locator('.primary-nav').isVisible());
  const navBox = await page.locator('.primary-nav__list').boundingBox(), hdr = await page.locator('.site-header').boundingBox();
  check('nav does not wrap (single row inside header)', navBox.height < hdr.height, JSON.stringify(navBox));
  check('no horizontal scroll at 1440px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  check('no JS/console errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: process.env.SHOT || '/tmp/m1-desktop.png' });
  await close(); done();
})().catch((e) => { console.error(e); process.exit(1); });
