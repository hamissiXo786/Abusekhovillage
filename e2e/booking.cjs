const { start, check, done } = require('./lib.cjs');
const SHOTS = process.env.SHOTS || '/tmp';
(async () => {
  const { base, browser, close } = await start();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|403/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);

  check('single h1 with the village name', (await page.locator('h1').count()) === 1 && /Abusekho Village/.test(await page.locator('h1').innerText()));
  await page.screenshot({ path: `${SHOTS}/m2-desktop-top.png` });
  await page.locator('#booking').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/m2-desktop-booking.png` });

  // --- initial state (regression: author display rules must not defeat [hidden]) ---
  check('summary panel is hidden on first load', await page.locator('[data-booking-summary]').isHidden());
  check('venue panel is hidden on first load', await page.locator('#panel-venue').isHidden());
  check('every [hidden] element is actually not displayed', await page.evaluate(() => [...document.querySelectorAll('[hidden]')].every((e) => getComputedStyle(e).display === 'none')));

  // --- room: validation ---
  const room = page.locator('form[data-kind="room"]');
  await room.locator('button[type="submit"]').click();
  const errTexts = await room.locator('.field__error:not([hidden])').allInnerTexts();
  check('empty room form shows 3 visible errors', errTexts.length === 3, JSON.stringify(errTexts));
  check('first invalid field receives focus', await page.evaluate(() => document.activeElement.id === 'room-moveIn'));
  check('invalid field has aria-invalid + aria-describedby', await page.evaluate(() => { const e = document.getElementById('room-moveIn'); return e.getAttribute('aria-invalid') === 'true' && e.getAttribute('aria-describedby') === 'room-moveIn-error'; }));
  check('live region announces the error count', /Please fix 3 fields/.test(await page.locator('[data-booking-live]').innerText()));
  await page.screenshot({ path: `${SHOTS}/m2-desktop-errors.png` });

  // clearing on change
  await page.selectOption('#room-lease', '10');
  check('error clears once the field is changed', await page.locator('#room-lease-error').isHidden());

  // past date rejected
  await page.fill('#room-moveIn', '2020-01-01'); await page.selectOption('#room-roomType', 'single');
  await room.locator('button[type="submit"]').click();
  check('past move-in date rejected with message', /today or later/.test(await page.locator('#room-moveIn-error').innerText()));

  // --- room: success -> summary ---
  await page.fill('#room-moveIn', '2030-02-01');
  await room.locator('button[type="submit"]').click();
  check('summary shown, form flow hidden', await page.locator('[data-booking-summary]').isVisible() && await page.locator('[data-booking-flow]').isHidden());
  check('focus moves to summary title', await page.evaluate(() => document.activeElement.hasAttribute('data-summary-title')));
  const wa = await page.locator('[data-send-whatsapp]').getAttribute('href');
  check('WhatsApp link targets the configured number', wa.startsWith('https://wa.me/27000000000?text='), wa);
  const waText = decodeURIComponent(wa.split('?text=')[1]);
  check('WhatsApp message has room, date and lease', /Single room/.test(waText) && /Friday, 1 February 2030/.test(waText) && /10 months/.test(waText), waText);
  const preview = await page.inputValue('#booking-message').catch(() => null);
  check('summary previews the exact message in a read-only box', preview === waText && await page.locator('#booking-message').getAttribute('readonly') !== null, String(preview));
  check('message box has a label', await page.evaluate(() => !!document.querySelector('label[for="booking-message"]')));
  await page.locator('[data-copy-message]').click(); await page.waitForTimeout(300);
  check('Copy message puts the message on the clipboard', (await page.evaluate(() => navigator.clipboard.readText())) === waText);
  check('Copy button confirms with "Copied"', /copied/i.test(await page.locator("[data-copy-message]").innerText()));
  const mail = await page.locator('[data-send-email]').getAttribute('href');
  check('mailto link has recipient + subject', mail.startsWith('mailto:hello@abusekhovillage.example?subject=Student%20room%20enquiry'), mail);
  await page.screenshot({ path: `${SHOTS}/m2-desktop-summary.png` });

  // edit returns to the form
  await page.locator('[data-edit]').click();
  check('Edit details restores the form with values kept', await page.locator('[data-booking-flow]').isVisible() && (await page.inputValue('#room-moveIn')) === '2030-02-01');
  check('focus returns to first field', await page.evaluate(() => document.activeElement.id === 'room-moveIn'));

  // --- tabs keyboard ---
  await page.locator('#tab-room').focus();
  await page.keyboard.press('ArrowRight');
  check('ArrowRight selects the Venue tab and shows its panel', (await page.locator('#tab-venue').getAttribute('aria-selected')) === 'true' && await page.locator('#panel-venue').isVisible() && await page.locator('#panel-room').isHidden());
  check('roving tabindex: inactive tab not in tab order', (await page.locator('#tab-room').getAttribute('tabindex')) === '-1');
  await page.keyboard.press('Home');
  check('Home returns to the first tab', (await page.locator('#tab-room').getAttribute('aria-selected')) === 'true');
  await page.keyboard.press('End');

  // --- venue ---
  const venue = page.locator('form[data-kind="venue"]');
  await page.fill('#venue-eventDate', '2030-06-15'); await page.selectOption('#venue-eventType', 'wedding'); await page.fill('#venue-guests', '0');
  await venue.locator('button[type="submit"]').click();
  check('guests=0 rejected', /1 to 1000/.test(await page.locator('#venue-guests-error').innerText()));
  await page.fill('#venue-guests', '120');
  await venue.locator('button[type="submit"]').click();
  const wa2 = decodeURIComponent((await page.locator('[data-send-whatsapp]').getAttribute('href')).split('?text=')[1]);
  check('venue message has type, date, guests', /Wedding/.test(wa2) && /Saturday, 15 June 2030/.test(wa2) && /120 guests/.test(wa2), wa2);
  await page.locator('[data-edit]').click();
  check('Edit returns to the venue form (not room)', await page.locator('#panel-venue').isVisible());

  // --- responsive ---
  for (const [w, h] of [[375, 812], [768, 1024], [1024, 800], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
    check(`no horizontal scroll at ${w}px`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/m2-mobile-top.png` });
  await page.locator('#booking').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/m2-mobile-booking.png` });
  const m = await page.evaluate(() => ({
    tabsH: document.querySelector('.tabs').getBoundingClientRect().height,
    tabsW: document.querySelector('.tabs').getBoundingClientRect().width,
    tabsParentW: document.querySelector('.tabs').parentElement.getBoundingClientRect().width,
    barH: Math.max(...[...document.querySelectorAll('.action-bar .btn')].map((b) => b.getBoundingClientRect().height)),
    kickerLines: Math.round(document.querySelector('.hero__kicker').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.hero__kicker')).lineHeight)),
  }));
  check('mobile tabs stay on one row (<= 64px tall)', m.tabsH <= 64, JSON.stringify(m));
  check('mobile tabs fill the card width', Math.abs(m.tabsW - m.tabsParentW) <= 1, JSON.stringify(m));
  check('mobile action-bar buttons are single-line (<= 46px)', m.barH <= 46, JSON.stringify(m));
  check('hero kicker fits on one line at 375px', m.kickerLines <= 1, JSON.stringify(m));
  const tapSizes = await page.evaluate(() => [...document.querySelectorAll('#booking input, #booking select, #booking button, #booking .tabs__tab')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().height)));
  check('all visible booking controls are >= 44px tall', tapSizes.every((h) => h >= 44), JSON.stringify(tapSizes));
  check('no JS/console errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e); process.exit(1); });
