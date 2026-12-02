const { start, check, done } = require('./lib.cjs');
const SHOTS = process.env.SHOTS || '/tmp';
(async () => {
  const { base, browser, close } = await start();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|403/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/index.html', { waitUntil: 'networkidle' });

  // ---------- venue tabs ----------
  const tabs = page.locator('#weddings [role="tab"]');
  check('wedding section has 4 tabs and 4 panels', (await tabs.count()) === 4 && (await page.locator('#weddings [role="tabpanel"]').count()) === 4);
  check('exactly one wedding panel visible at load', await page.evaluate(() => [...document.querySelectorAll('#weddings [role="tabpanel"]')].filter((p) => p.offsetParent !== null).length === 1));
  await page.locator('#weddings').scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/m4-venue-1.png` });
  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  check('ArrowRight x2 selects 3rd tab', (await tabs.nth(2).getAttribute('aria-selected')) === 'true' && await page.locator('#weddings [role="tabpanel"]:visible').count() === 1);
  await page.keyboard.press('End');
  check('End selects last tab', (await tabs.nth(3).getAttribute('aria-selected')) === 'true');
  await page.keyboard.press('ArrowRight');
  check('ArrowRight wraps to first tab', (await tabs.nth(0).getAttribute('aria-selected')) === 'true');
  await tabs.nth(1).click();
  const panelId = await tabs.nth(1).getAttribute('aria-controls');
  check('tab aria-controls points to a visible panel labelled by the tab', await page.evaluate((id) => { const p = document.getElementById(id); return p && p.offsetParent !== null && p.getAttribute('aria-labelledby') && document.getElementById(p.getAttribute('aria-labelledby')) !== null; }, panelId));
  await page.screenshot({ path: `${SHOTS}/m4-venue-2.png` });
  await page.locator('#booking').scrollIntoViewIfNeeded(); await page.locator('#tab-stay').click(); // start on the OTHER tab, so the click below must switch it
  await page.locator(`#${panelId} [data-prefill]`).scrollIntoViewIfNeeded(); await page.locator(`#${panelId} [data-prefill]`).click(); await page.waitForTimeout(800);
  check('a wedding panel CTA switches the booking bar to the wedding tab and prefills it', (await page.locator('#tab-wedding').getAttribute('aria-selected')) === 'true' && (await page.inputValue('#wedding-service')) !== '');

  // ---------- testimonials carousel ----------
  const car = page.locator('[data-carousel]');
  check('carousel region is labelled', (await car.getAttribute('aria-roledescription')) === 'carousel' && !!(await car.getAttribute('aria-label')));
  const n = await page.locator('[data-carousel] [data-slide]').count();
  check('carousel has >= 3 slides, each labelled "x of n"', n >= 3 && await page.evaluate(() => [...document.querySelectorAll('[data-carousel] [data-slide]')].every((s, i, a) => s.getAttribute('aria-label') === `${i + 1} of ${a.length}`)));
  check('dots rendered, one per slide', (await page.locator('[data-carousel] [data-dot]').count()) === n);
  await car.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/m4-testimonials.png` });
  check('Previous disabled on first slide', await page.locator('[data-carousel-prev]').isDisabled());
  const x0 = await page.evaluate(() => document.querySelector('[data-track]').scrollLeft);
  await page.locator('[data-carousel-next]').click(); await page.waitForTimeout(900);
  const x1 = await page.evaluate(() => document.querySelector('[data-track]').scrollLeft);
  check('Next scrolls forward', x1 > x0, `${x0} -> ${x1}`);
  check('active dot follows the slide (aria-current)', (await page.locator('[data-dot]').nth(1).getAttribute('aria-current')) === 'true' && (await page.locator('[data-dot][aria-current="true"]').count()) === 1);
  check('Previous enabled after moving', await page.locator('[data-carousel-prev]').isEnabled());
  for (let i = 0; i < n; i++) { if (await page.locator('[data-carousel-next]').isEnabled()) { await page.locator('[data-carousel-next]').click(); await page.waitForTimeout(500); } }
  check('Next disabled on last slide', await page.locator('[data-carousel-next]').isDisabled());
  await page.locator('[data-dot]').first().click(); await page.waitForTimeout(900);
  check('clicking the first dot returns to slide 1', (await page.evaluate(() => document.querySelector('[data-track]').scrollLeft)) < 5);
  check('no autoplay: still on slide 1 after 4s', await (async () => { await page.waitForTimeout(4000); return (await page.evaluate(() => document.querySelector('[data-track]').scrollLeft)) < 5; })());
  check('track is keyboard-focusable with a name', await page.evaluate(() => { const t = document.querySelector('[data-track]'); return t.tabIndex === 0 && !!(t.getAttribute('aria-label') || t.getAttribute('aria-labelledby')); }));

  // ---------- reveals ----------
  const fresh = await ctx.newPage();
  await fresh.goto(base + '/index.html', { waitUntil: 'networkidle' });
  check('below-the-fold elements start hidden when JS reveals are active', await fresh.evaluate(() => { const el = document.querySelector('#gallery [data-reveal]'); return document.documentElement.classList.contains('js-reveal') && getComputedStyle(el).opacity === '0'; }));
  await fresh.locator('#gallery').scrollIntoViewIfNeeded(); await fresh.waitForTimeout(1200);
  check('elements become visible once scrolled into view', await fresh.evaluate(() => getComputedStyle(document.querySelector('#gallery h2')).opacity === '1'));
  const rm = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
  await rm.goto(base + '/index.html', { waitUntil: 'networkidle' });
  check('reduced motion: nothing is hidden by reveals', await rm.evaluate(() => !document.documentElement.classList.contains('js-reveal') && [...document.querySelectorAll('[data-reveal]')].every((e) => getComputedStyle(e).opacity === '1')));

  // ---------- responsive ----------
  for (const [w, h] of [[375, 812], [768, 1024], [1024, 800], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
    check(`no horizontal scroll at ${w}px`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('#weddings').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/m4-venue-mobile.png` });
  await page.locator('[data-carousel]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/m4-testimonials-mobile.png` });
  check('no JS/console errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
