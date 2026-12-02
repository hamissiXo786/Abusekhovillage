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
  check('the guesthouse-stay panel is hidden on first load (weddings lead)', await page.locator('#panel-stay').isHidden());
  check('the wedding tab is first and selected', (await page.locator('.tabs [role="tab"]').first().getAttribute('id')) === 'tab-wedding' && (await page.locator('#tab-wedding').getAttribute('aria-selected')) === 'true');
  check('every [hidden] element is actually not displayed', await page.evaluate(() => [...document.querySelectorAll('[hidden]')].every((e) => getComputedStyle(e).display === 'none')));

  // --- wedding: validation ---
  const wedding = page.locator('form[data-kind="wedding"]');
  await wedding.locator('button[type="submit"]').click();
  const errTexts = await wedding.locator('.field__error:not([hidden])').allInnerTexts();
  check('empty wedding form shows 3 visible errors', errTexts.length === 3, JSON.stringify(errTexts));
  check('first invalid field receives focus', await page.evaluate(() => document.activeElement.id === 'wedding-date'));
  check('invalid field has aria-invalid + aria-describedby', await page.evaluate(() => { const e = document.getElementById('wedding-date'); return e.getAttribute('aria-invalid') === 'true' && e.getAttribute('aria-describedby') === 'wedding-date-error'; }));
  check('live region announces the error count', /Please fix 3 fields/.test(await page.locator('[data-booking-live]').innerText()));
  await page.screenshot({ path: `${SHOTS}/m2-desktop-errors.png` });

  // clearing on change
  await page.selectOption('#wedding-service', 'ceremony-reception');
  check('error clears once the field is changed', await page.locator('#wedding-service-error').isHidden());

  // past date rejected
  await page.fill('#wedding-date', '2020-01-01'); await page.fill('#wedding-guests', '120');
  await wedding.locator('button[type="submit"]').click();
  check('past wedding date rejected with message', /today or later/.test(await page.locator('#wedding-date-error').innerText()));

  // guest bounds
  await page.fill('#wedding-date', '2030-06-15'); await page.fill('#wedding-guests', '0');
  await wedding.locator('button[type="submit"]').click();
  check('guests=0 rejected', /1 to 1000/.test(await page.locator('#wedding-guests-error').innerText()));

  // --- wedding: success -> summary ---
  await page.fill('#wedding-guests', '120');
  await wedding.locator('button[type="submit"]').click();
  check('summary shown, form flow hidden', await page.locator('[data-booking-summary]').isVisible() && await page.locator('[data-booking-flow]').isHidden());
  check('focus moves to summary title', await page.evaluate(() => document.activeElement.hasAttribute('data-summary-title')));
  const wa = await page.locator('[data-send-whatsapp]').getAttribute('href');
  check('WhatsApp link targets the configured number', wa.startsWith('https://wa.me/27000000000?text='), wa);
  const waText = decodeURIComponent(wa.split('?text=')[1]);
  check('WhatsApp message has the wedding, service, date and guests', /wedding/i.test(waText) && /Ceremony and reception/.test(waText) && /Saturday, 15 June 2030/.test(waText) && /120 guests/.test(waText), waText);
  const preview = await page.inputValue('#booking-message').catch(() => null);
  check('summary previews the exact message in a read-only box', preview === waText && await page.locator('#booking-message').getAttribute('readonly') !== null, String(preview));
  check('message box has a label', await page.evaluate(() => !!document.querySelector('label[for="booking-message"]')));
  await page.locator('[data-copy-message]').click(); await page.waitForTimeout(300);
  check('Copy message puts the message on the clipboard', (await page.evaluate(() => navigator.clipboard.readText())) === waText);
  check('Copy button confirms with "Copied"', /copied/i.test(await page.locator("[data-copy-message]").innerText()));
  const mail = await page.locator('[data-send-email]').getAttribute('href');
  check('mailto link has recipient + wedding subject', mail.startsWith('mailto:hello@abusekhovillage.example?subject=Wedding%20enquiry'), mail);
  await page.screenshot({ path: `${SHOTS}/m2-desktop-summary.png` });

  // edit returns to the form
  await page.locator('[data-edit]').click();
  check('Edit details restores the form with values kept', await page.locator('[data-booking-flow]').isVisible() && (await page.inputValue('#wedding-date')) === '2030-06-15');
  check('focus returns to first field', await page.evaluate(() => document.activeElement.id === 'wedding-date'));

  // --- celebration: not worded as a wedding ---
  await page.selectOption('#wedding-service', 'celebration');
  await wedding.locator('button[type="submit"]').click();
  const celeb = decodeURIComponent((await page.locator('[data-send-whatsapp]').getAttribute('href')).split('?text=')[1]);
  check('a celebration enquiry message is not worded as a wedding and says "Date:"', !/wedding/i.test(celeb) && /celebration/i.test(celeb) && /^Date: Saturday, 15 June 2030$/m.test(celeb), celeb);
  check('a celebration enquiry has a neutral email subject and summary label', (await page.locator('[data-send-email]').getAttribute('href')).includes('subject=Celebration%20enquiry') && /^Date$/.test((await page.locator('[data-summary-list] dt').first().innerText()).trim()));
  await page.locator('[data-edit]').click(); await page.selectOption('#wedding-service', 'ceremony-reception');

  // --- tabs keyboard ---
  await page.locator('#tab-wedding').focus();
  await page.keyboard.press('ArrowRight');
  check('ArrowRight selects the Stay tab and shows its panel', (await page.locator('#tab-stay').getAttribute('aria-selected')) === 'true' && await page.locator('#panel-stay').isVisible() && await page.locator('#panel-wedding').isHidden());
  check('roving tabindex: inactive tab not in tab order', (await page.locator('#tab-wedding').getAttribute('tabindex')) === '-1');
  await page.keyboard.press('Home');
  check('Home returns to the first tab', (await page.locator('#tab-wedding').getAttribute('aria-selected')) === 'true');
  await page.keyboard.press('End');

  // --- guesthouse stay ---
  const stay = page.locator('form[data-kind="stay"]');
  await stay.locator('button[type="submit"]').click();
  check('empty stay form shows 3 visible errors', (await stay.locator('.field__error:not([hidden])').count()) === 3);
  await page.fill('#stay-checkIn', '2030-02-01'); await page.selectOption('#stay-nights', '2'); await page.selectOption('#stay-roomType', 'suite');
  await stay.locator('button[type="submit"]').click();
  const wa2 = decodeURIComponent((await page.locator('[data-send-whatsapp]').getAttribute('href')).split('?text=')[1]);
  check('stay message has room, check-in date and nights', /guesthouse/i.test(wa2) && /Bridal Suite/.test(wa2) && /Friday, 1 February 2030/.test(wa2) && /2 nights/.test(wa2), wa2);
  check('stay email subject says guesthouse stay', (await page.locator('[data-send-email]').getAttribute('href')).includes('subject=Guesthouse%20stay%20enquiry'));
  await page.locator('[data-edit]').click();
  check('Edit returns to the stay form (not the wedding form)', await page.locator('#panel-stay').isVisible());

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
