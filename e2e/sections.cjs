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

  // structure
  const bad = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !document.querySelector(h)));
  check('every in-page anchor has a target', bad.length === 0, JSON.stringify(bad));
  const ids = await page.evaluate(() => { const all = [...document.querySelectorAll('[id]')].map((e) => e.id); return all.filter((id, i) => all.indexOf(id) !== i); });
  check('no duplicate ids', ids.length === 0, JSON.stringify(ids));
  check('every <img> has an alt attribute', await page.evaluate(() => [...document.querySelectorAll('img')].every((i) => i.hasAttribute('alt'))));
  check('heading levels never skip', await page.evaluate(() => { let prev = 0; return [...document.querySelectorAll('h1,h2,h3,h4')].every((h) => { const l = +h.tagName[1]; const ok = prev === 0 || l <= prev + 1; prev = l; return ok; }); }));
  check('every section landmark has an accessible name', await page.evaluate(() => [...document.querySelectorAll('main section')].every((s) => s.getAttribute('aria-labelledby') || s.getAttribute('aria-label'))));
  check('3 room cards, 8 amenities, 5 gallery images, 2 promos', await page.evaluate(() => document.querySelectorAll('.card').length === 3 && document.querySelectorAll('.amenities li').length === 8 && document.querySelectorAll('.gallery__item').length === 5 && document.querySelectorAll('.promo').length === 2));

  // load every lazy image by scrolling
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(60); }
  await page.waitForTimeout(500);
  const broken = await page.evaluate(() => [...document.images].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')));
  check('all images load', broken.length === 0, JSON.stringify(broken));

  // prefill behaviour
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('[data-prefill="stay:suite"]').first().click();
  await page.waitForTimeout(800);
  check('Enquire (Bridal Suite) selects the stay tab + the suite', (await page.locator('#tab-stay').getAttribute('aria-selected')) === 'true' && (await page.inputValue('#stay-roomType')) === 'suite');
  check('prefill focuses the first empty field (check-in date)', await page.evaluate(() => document.activeElement.id === 'stay-checkIn'));
  await page.locator('[data-prefill="wedding:ceremony-reception"]').first().click();
  await page.waitForTimeout(800);
  check('Plan your wedding selects the wedding tab + ceremony and reception', (await page.locator('#tab-wedding').getAttribute('aria-selected')) === 'true' && (await page.inputValue('#wedding-service')) === 'ceremony-reception' && await page.locator('#panel-wedding').isVisible());
  check('prefill works again after switching tabs (stay:double)', await (async () => { await page.locator('[data-prefill="stay:double"]').first().click(); await page.waitForTimeout(500); return (await page.inputValue('#stay-roomType')) === 'double' && await page.locator('#panel-stay').isVisible(); })());

  // header call to action must switch from the stay tab back to the wedding tab
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  await page.locator('.site-header .btn--primary').click(); await page.waitForTimeout(800);
  check('header "Plan your wedding" from the stay tab selects the wedding tab', (await page.locator('#tab-wedding').getAttribute('aria-selected')) === 'true' && await page.locator('#panel-wedding').isVisible());

  // responsive + shots
  for (const [w, hh] of [[375, 812], [768, 1024], [1024, 800], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: hh }); await page.waitForTimeout(300);
    check(`no horizontal scroll at ${w}px`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.evaluate(() => window.scrollTo(0, 0));
    if (w === 1440 || w === 375) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/m3-full-${w}.png`, fullPage: true }); }
  }
  check('no JS/console errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e); process.exit(1); });
