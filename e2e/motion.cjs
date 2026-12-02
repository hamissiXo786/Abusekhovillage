// Motion system checks: directional reveals, load sequence, panel transitions, feedback motion, reduced motion, no layout shift.
const { start, check, done } = require('./lib.cjs');
const parse = (t) => { if (!t || t === 'none') return { tx: 0, ty: 0, sx: 1 }; const m = t.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number); return { sx: m[0], tx: m[4], ty: m[5] }; };
const style = (page, sel, props = []) => page.evaluate(([s, p]) => { const el = document.querySelector(s); const cs = getComputedStyle(el); return Object.fromEntries([['opacity', cs.opacity], ['transform', cs.transform], ['animationName', cs.animationName], ['animationDuration', cs.animationDuration], ['animationDelay', cs.animationDelay], ['transitionProperty', cs.transitionProperty], ['delay', cs.getPropertyValue('--reveal-delay').trim()], ...p.map((k) => [k, cs[k]])]); }, [sel, props]);
const secs = (s) => parseFloat(s.split(',')[0]);

(async () => {
  const { base, browser, close } = await start();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|403/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // ---- directional reveals: start state ----
  let s = await style(page, '#welcome .intro__text'); check('intro text starts hidden and shifted LEFT', s.opacity === '0' && parse(s.transform).tx < 0, JSON.stringify(s));
  s = await style(page, '#welcome .intro__media'); check('intro image starts hidden and shifted RIGHT', s.opacity === '0' && parse(s.transform).tx > 0, JSON.stringify(s));
  s = await style(page, '#stay .card'); check('room cards start hidden and scaled down', s.opacity === '0' && parse(s.transform).sx < 1, JSON.stringify(s));
  s = await style(page, '.trust__item'); check('trust items start hidden and shifted DOWN (slide up)', s.opacity === '0' && parse(s.transform).ty > 0, JSON.stringify(s));
  const promos = await page.evaluate(() => [...document.querySelectorAll('.promo')].map((e) => getComputedStyle(e).transform));
  check('promos slide in from opposite sides', parse(promos[0]).tx < 0 && parse(promos[1]).tx > 0, JSON.stringify(promos));
  check('section headings reveal piece by piece (eyebrow, title, text)', await page.evaluate(() => [...document.querySelectorAll('#stay .section-head > *')].every((e) => e.hasAttribute('data-reveal'))));
  const delays = await page.evaluate(() => [...document.querySelectorAll('#stay .card')].map((e) => parseInt(getComputedStyle(e).getPropertyValue('--reveal-delay'))));
  check('siblings stagger with increasing delays', delays.length === 3 && delays[0] < delays[1] && delays[1] < delays[2], JSON.stringify(delays));
  s = await style(page, '#stay .card'); check('only opacity and transform animate (compositor-only)', /^opacity, transform$/.test(s.transitionProperty), s.transitionProperty);

  // ---- reveal on scroll + settle ----
  await page.locator('#stay .cards').scrollIntoViewIfNeeded(); await page.waitForTimeout(1800);
  s = await style(page, '#stay .card'); check('cards settle to opacity 1 and no transform once revealed', s.opacity === '1' && parse(s.transform).tx === 0 && parse(s.transform).ty === 0 && parse(s.transform).sx === 1, JSON.stringify(s));

  // ---- load sequence ----
  s = await style(page, '.site-header'); check('header slides in on load', /header-in/.test(s.animationName), s.animationName);
  s = await style(page, '.hero__img'); check('hero image eases in with a slow zoom-out', /hero-zoom/.test(s.animationName), s.animationName);
  s = await style(page, '.booking__card'); check('booking card rises in after the hero', /rise/.test(s.animationName) && secs(s.animationDelay) > 0, JSON.stringify(s));
  const heroDelays = await page.evaluate(() => [...document.querySelectorAll('.hero__content > *')].map((e) => parseFloat(getComputedStyle(e).animationDelay)));
  check('hero text staggers in', heroDelays.every((d, i) => i === 0 || d > heroDelays[i - 1]), JSON.stringify(heroDelays));

  // ---- tab panels slide by direction ----
  await page.evaluate(() => window.scrollTo(0, 0));
  check('no panel animates on initial load', await page.evaluate(() => [...document.querySelectorAll('[role="tabpanel"]')].every((p) => !p.hasAttribute('data-dir'))));
  await page.locator('#weddings').scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  await page.locator('#vt-reception').click(); await page.waitForTimeout(50);
  s = await style(page, '#vp-reception'); check('venue tab forward: panel slides in from the right', (await page.locator('#vp-reception').getAttribute('data-dir')) === 'forward' && /panel-in-forward/.test(s.animationName), s.animationName);
  await page.locator('#vt-ceremony').click(); await page.waitForTimeout(50);
  s = await style(page, '#vp-ceremony'); check('venue tab back: panel slides in from the left', (await page.locator('#vp-ceremony').getAttribute('data-dir')) === 'back' && /panel-in-back/.test(s.animationName), s.animationName);
  await page.locator('#tab-stay').scrollIntoViewIfNeeded(); await page.locator('#tab-stay').click(); await page.waitForTimeout(50);
  s = await style(page, '#panel-stay'); check('booking tabs animate too', /panel-in-forward/.test(s.animationName), s.animationName);
  await page.locator('#tab-wedding').click();

  // ---- feedback motion ----
  await page.locator('#booking').scrollIntoViewIfNeeded();
  await page.locator('form[data-kind="wedding"] button[type=submit]').click(); await page.waitForTimeout(50);
  s = await style(page, '.field__error:not([hidden])'); check('validation errors slide/fade in', /error-in/.test(s.animationName), s.animationName);
  await page.fill('#wedding-guests', '120'); await page.selectOption('#wedding-service', 'ceremony-reception'); await page.fill('#wedding-date', '2031-02-01');
  await page.locator('form[data-kind="wedding"] button[type=submit]').click(); await page.waitForTimeout(50);
  s = await style(page, '[data-booking-summary]'); check('summary rises in', /rise-small/.test(s.animationName), s.animationName);
  await page.locator('[data-edit]').click(); await page.waitForTimeout(50);
  s = await style(page, '[data-booking-flow]'); check('form animates back in on Edit', /rise-small/.test(s.animationName), s.animationName);
  await page.waitForTimeout(900);
  check('enter marker is cleaned up after the animation', await page.evaluate(() => !document.querySelector('[data-booking-flow]').hasAttribute('data-enter')));

  // ---- carousel focus ----
  await page.locator('[data-carousel]').scrollIntoViewIfNeeded(); await page.waitForTimeout(1500);
  const ops = async () => page.evaluate(() => [...document.querySelectorAll('[data-slide]')].map((e) => +getComputedStyle(e).opacity));
  let o = await ops(); check('carousel: active slide full, others dimmed', o[0] === 1 && o[1] < 0.8, JSON.stringify(o));
  await page.locator('[data-carousel-next]').click(); await page.waitForTimeout(1300);
  o = await ops(); check('carousel: focus moves with the slide', o[1] === 1 && o[0] < 0.8, JSON.stringify(o));

  // ---- never overflows sideways, even mid-slide ----
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
    await p.goto(base + '/index.html', { waitUntil: 'networkidle' });
    const total = await p.evaluate(() => document.documentElement.scrollHeight);
    let worst = 0;
    for (let y = 0; y < total; y += 350) { await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(30); worst = Math.max(worst, await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)); }
    check(`no horizontal overflow while elements slide in (${w}px)`, worst <= 0, `overflow ${worst}px`);
  }

  // ---- mobile: drawer + action bar ----
  const m = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await m.goto(base + '/index.html', { waitUntil: 'networkidle' });
  s = await style(m, '.action-bar'); check('mobile action bar slides up on load', /bar-in/.test(s.animationName), s.animationName);
  await m.locator('.site-header .menu-toggle').click(); await m.waitForTimeout(80);
  const dl = await m.evaluate(() => [...document.querySelectorAll('.drawer__nav a')].map((a) => { const c = getComputedStyle(a); return { n: c.animationName, d: parseFloat(c.animationDelay) }; }));
  check('drawer links slide in one after another', dl.every((x) => /slide-in-right/.test(x.n)) && dl.every((x, i) => i === 0 || x.d > dl[i - 1].d), JSON.stringify(dl));

  // ---- layout stability while scrolling the whole page ----
  const cls = await (async () => {
    const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await p.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await p.goto(base + '/index.html', { waitUntil: 'networkidle' });
    const total = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += 300) { await p.evaluate((yy) => window.scrollTo(0, yy), y); await p.waitForTimeout(60); }
    return p.evaluate(() => window.__cls);
  })();
  check('cumulative layout shift stays under 0.02 while scrolling', cls < 0.02, String(cls));

  // ---- performance guard: the hero headline must register as the LCP early (fading it up from opacity 0 pushed LCP to ~2.7s) ----
  const lcpPage = await (await browser.newContext({ viewport: { width: 1350, height: 940 } })).newPage();
  await lcpPage.addInitScript(() => { window.__lcp = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push({ t: e.startTime, el: e.element ? e.element.className : '' }); }).observe({ type: 'largest-contentful-paint', buffered: true }); });
  await lcpPage.goto(base + '/index.html', { waitUntil: 'networkidle' }); await lcpPage.waitForTimeout(1500);
  const lcp = await lcpPage.evaluate(() => window.__lcp);
  check('LCP registers early (< 800ms) despite the load animations', lcp.length > 0 && lcp[lcp.length - 1].t < 800, JSON.stringify(lcp));
  check('the LCP element is not fading up from opacity 0', await lcpPage.evaluate(() => { const n = ['hero__title', 'site-header']; return n.every((c) => { const a = document.getAnimations().find((x) => x.effect && x.effect.target && x.effect.target.classList.contains(c)); const kf = a ? a.effect.getKeyframes() : null; return kf !== null && !kf.some((k) => k.opacity !== undefined && k.opacity !== ''); }); }), 'headline or header animates opacity');

  // ---- reduced motion ----
  const rm = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })).newPage();
  await rm.goto(base + '/index.html', { waitUntil: 'networkidle' });
  s = await style(rm, '.site-header'); check('reduced motion: load animations are effectively instant', secs(s.animationDuration) <= 0.001, s.animationDuration);
  check('reduced motion: nothing is hidden or displaced', await rm.evaluate(() => [...document.querySelectorAll('[data-reveal]')].every((e) => { const c = getComputedStyle(e); return c.opacity === '1' && c.transform === 'none'; })));
  await rm.locator('#vt-reception').scrollIntoViewIfNeeded(); await rm.locator('#vt-reception').click(); await rm.waitForTimeout(50);
  s = await style(rm, '#vp-reception'); check('reduced motion: tab panels do not slide', secs(s.animationDuration) <= 0.001, s.animationDuration);

  check('no JS/console errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
