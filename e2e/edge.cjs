const { start, check, done } = require('./lib.cjs');
(async () => {
  const { base, browser, close } = await start();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/index.html', { waitUntil: 'networkidle' });

  // 1. real browser: today's local date is accepted
  const today = await page.evaluate(() => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  await page.fill('#wedding-date', today); await page.fill('#wedding-guests', '80'); await page.selectOption('#wedding-service', 'ceremony');
  await page.locator('form[data-kind="wedding"] button[type=submit]').click();
  check("today's local date is accepted in a real browser", await page.locator('[data-booking-summary]').isVisible(), today);

  // 2. prefill while the summary is open returns to the form with the new choice
  await page.locator('[data-prefill="wedding:ceremony-reception"]').first().click(); await page.waitForTimeout(900);
  check('prefill while summary is open restores the form', await page.locator('[data-booking-flow]').isVisible() && await page.locator('[data-booking-summary]').isHidden());
  check('prefill replaced the service with the new choice', (await page.inputValue('#wedding-service')) === 'ceremony-reception');
  check('previously entered date is kept', (await page.inputValue('#wedding-date')) === today);

  // 3. skip link
  const fresh = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await fresh.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await fresh.keyboard.press('Tab');
  check('first Tab stop is the skip link', await fresh.evaluate(() => document.activeElement.classList.contains('skip-link')));
  check('skip link is visible when focused', await fresh.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= 0 && r.height > 0; }));
  await fresh.keyboard.press('Enter'); await fresh.waitForTimeout(300);
  check('activating skip link moves focus into <main>', await fresh.evaluate(() => document.getElementById('main').contains(document.activeElement) || document.activeElement.id === 'main'));

  // 4. drawer open, then viewport grows to desktop
  await page.setViewportSize({ width: 390, height: 800 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.site-header .menu-toggle').click(); await page.waitForTimeout(450);
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(500);
  check('drawer closes when the viewport becomes desktop', (await page.locator('#drawer').getAttribute('data-open')) === 'false');
  check('page is interactive again (no inert, scroll unlocked)', await page.evaluate(() => !document.querySelector('main').hasAttribute('inert') && document.body.dataset.drawerOpen !== 'true'));

  // 5. extreme narrow viewport (about 400% zoom): nothing overflows
  await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(400);
  const h = await page.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < h; y += 500) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(40); }
  check('no horizontal scroll at 320px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const clipped = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1) && !e.closest('.carousel__track') && !e.closest('.testimonials') && !e.closest('.hero') ; }).slice(0, 5).map((e) => e.className || e.tagName));
  check('no element pokes outside the 320px viewport', clipped.length === 0, JSON.stringify(clipped));
  check('hero title fits within 320px', await page.evaluate(() => { const r = document.querySelector('.hero__title').getBoundingClientRect(); return r.left >= -2 && r.right <= window.innerWidth + 2; }));
  check('no JS errors during edge cases', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
