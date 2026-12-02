// Brand checks: the UI is black, white and neutral grey only. Photos keep their colour. Error/success states may be coloured.
const fs = require('fs'), path = require('path');
const { start, check, done } = require('./lib.cjs');
const ROOT = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : path.resolve(__dirname, '..');

const neutral = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b) <= 6;
const hexToRgb = (h) => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const parseRgb = (s) => { const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(s || ''); return m ? { rgb: [+m[1], +m[2], +m[3]], a: m[4] === undefined ? 1 : +m[4] } : null; };

(async () => {
  // ---------- 1. source files: no coloured value of ANY syntax (hex, rgb, hsl, lab, oklch, color(), named) ----------
  const { base, browser, close } = await start();
  const errors = [];
  const resolver = await (await browser.newContext()).newPage();
  // Resolves every candidate colour string to sRGB with a real canvas, so hsl()/oklch()/lab()/named colours are judged by what they render as.
  const nonNeutral = (list) => resolver.evaluate((items) => {
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
    const out = [];
    for (const it of items) {
      if (/var\(/.test(it.value)) continue; // token indirection is checked where the token is defined
      g.clearRect(0, 0, 1, 1); g.fillStyle = '#010203'; g.fillStyle = it.value; g.fillRect(0, 0, 1, 1);
      const [r, gg, b, a] = g.getImageData(0, 0, 1, 1).data;
      if (a === 0) continue; // transparent
      if (r === 1 && gg === 2 && b === 3 && !/^#?010203$/i.test(it.value)) { if (CSS.supports('color', it.value)) out.push(`${it.where}: ${it.value} (unresolvable)`); continue; }
      if (Math.max(r, gg, b) - Math.min(r, gg, b) > 6) out.push(`${it.where}: ${it.value} -> rgb(${r},${gg},${b})`);
    }
    return out;
  }, list);

  const SKIP_WORDS = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'currentcolor', 'transparent', 'none', 'auto', 'normal']);
  const FUNCS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/g;
  const balanced = (str, start) => { let d = 0; for (let i = start; i < str.length; i++) { if (str[i] === '(') d++; else if (str[i] === ')' && --d === 0) return str.slice(start, i + 1); } return str.slice(start); };
  const candidates = (value, where) => {
    const out = [];
    for (const m of value.matchAll(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g)) out.push({ where, value: m[0] });
    for (const m of value.matchAll(/%23([0-9a-fA-F]{6})/g)) out.push({ where: where + ' (data-uri)', value: '#' + m[1] });
    for (const m of value.matchAll(FUNCS)) { const open = m.index + m[0].length - 1; out.push({ where, value: value.slice(m.index, open) + balanced(value, open) }); }
    const stripped = value.replace(/url\([^)]*\)/g, ' ').replace(FUNCS, ' (').replace(/var\([^)]*\)/g, ' ');
    for (const m of stripped.matchAll(/[a-zA-Z][a-zA-Z-]*/g)) { const w = m[0].toLowerCase(); if (!SKIP_WORDS.has(w) && w.length > 2) out.push({ where, value: w, word: true }); }
    return out;
  };
  const colourWords = async (list) => { // keep only words that are real CSS colour keywords
    const words = [...new Set(list.filter((x) => x.word).map((x) => x.value))];
    const real = new Set(await resolver.evaluate((ws) => ws.filter((w) => CSS.supports('color', w)), words));
    return list.filter((x) => !x.word || real.has(x.value));
  };

  const ALLOW_DECL = /^--(?:danger|danger-tint|success|success-tint)$/;
  const cssFiles = fs.readdirSync(path.join(ROOT, 'assets/css')).filter((f) => f.endsWith('.css') && f !== 'fonts.css');
  let cands = [], errorRuleViolations = [];
  for (const f of cssFiles) {
    const src = fs.readFileSync(path.join(ROOT, 'assets/css', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const d of src.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g)) { if (ALLOW_DECL.test(d[1]) && f === 'tokens.css') continue; cands.push(...candidates(d[2], `${f} ${d[1]}`)); }
    for (const r of src.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) if (/var\(--(?:danger|success)/.test(r[2]) && !/aria-invalid|field__error/.test(r[1])) errorRuleViolations.push(`${f}: ${r[1].trim().slice(0, 60)}`);
  }
  const offenders = await nonNeutral(await colourWords(cands));
  check('CSS contains no coloured values in any syntax (hex, rgb, hsl, lab, oklch, color(), named); only danger tokens may be coloured', offenders.length === 0, [...new Set(offenders)].slice(0, 6).join(' | '));
  check('danger/success colours are used only by validation-state rules (aria-invalid, .field__error)', errorRuleViolations.length === 0, errorRuleViolations.slice(0, 4).join(' | '));
  check('tokens.css still defines the primary and secondary brand colours as black and white', /--black\s*:\s*#(000|000000)\b/i.test(fs.readFileSync(path.join(ROOT, 'assets/css/tokens.css'), 'utf8')) && /--white\s*:\s*#(fff|ffffff)\b/i.test(fs.readFileSync(path.join(ROOT, 'assets/css/tokens.css'), 'utf8')));

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const htmlCands = [];
  for (const m of html.matchAll(/\b(?:fill|stroke|stop-color|flood-color|style|bgcolor|color|text|link)\s*=\s*"([^"]*)"/g)) htmlCands.push(...candidates(m[1], 'index.html ' + m[0].slice(0, 30)));
  const htmlBad = await nonNeutral(await colourWords(htmlCands.filter((c) => !/^(none|currentcolor)$/.test(c.value))));
  check('index.html has no coloured fill/stroke/style values', htmlBad.length === 0, htmlBad.slice(0, 4).join(' | '));
  const theme = /<meta name="theme-color" content="([^"]+)"/.exec(html);
  check('theme-color is neutral (black)', !!theme && (await nonNeutral([{ where: 'theme-color', value: theme[1] }])).length === 0, theme && theme[1]);
  const svgBad = [];
  for (const f of ['favicon.svg', 'map-placeholder.svg']) {
    const svg = fs.readFileSync(path.join(ROOT, 'assets/img', f), 'utf8'); const c2 = [];
    for (const m of svg.matchAll(/\b(?:fill|stroke|stop-color|flood-color|lighting-color|style)\s*=\s*"([^"]*)"/g)) c2.push(...candidates(m[1], f));
    for (const m of svg.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) c2.push({ where: f, value: m[0] });
    svgBad.push(...(await nonNeutral(await colourWords(c2))));
  }
  check('favicon and map graphic use only black/white/grey', svgBad.length === 0, svgBad.slice(0, 4).join(' | '));

  const mk = async (w, h) => { const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base + '/index.html', { waitUntil: 'networkidle' }); await p.waitForTimeout(1700); return p; };

  // ---------- 2. logo is one currentColor symbol ----------
  const page = await mk(1440, 900);
  check('logo is a single <symbol id="logo-mark"> that uses currentColor (no hard-coded colours)', await page.evaluate(() => { const s = document.getElementById('logo-mark'); return !!s && !/#[0-9a-fA-F]{3,6}\b/.test(s.innerHTML) && /currentColor/.test(s.innerHTML) && document.querySelectorAll('.brand__mark use[href="#logo-mark"]').length >= 2; }));

  // ---------- 3. computed colours of every visible element are neutral, in every state ----------
  const scan = (pg) => pg.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const toRgb = (v) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#010203'; g.fillStyle = v; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return d[3] === 0 ? null : [d[0], d[1], d[2]]; };
    const FN = /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\([^)]*\)/g;
    const props = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'outlineColor', 'boxShadow', 'textShadow', 'textDecorationColor', 'accentColor', 'caretColor', 'columnRuleColor', 'textEmphasisColor', 'webkitTextFillColor', 'webkitTextStrokeColor'];
    const bad = new Set();
    const check = (cs, label) => {
      const names = [...props, 'fill', 'stroke', 'stopColor', 'floodColor', 'lightingColor'];
      for (const p of names) {
        const v = cs[p]; if (!v || v === 'none' || v === 'auto' || v === 'normal') continue;
        const found = v.match(FN) || (/^[a-z]+$/i.test(v) ? [v] : []);
        for (const f of found) { const rgb = toRgb(f); if (rgb && Math.max(...rgb) - Math.min(...rgb) > 6) bad.add(`${label} ${p}=${f} -> rgb(${rgb})`); }
      }
    };
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('img, picture, video, canvas, [aria-invalid="true"], .field__error, noscript, script, style, template')) continue;
      const label = `${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').split(' ')[0]}`;
      check(getComputedStyle(el), label);
      for (const ps of ['::before', '::after', '::marker', ...(/INPUT|TEXTAREA/.test(el.tagName) ? ['::placeholder'] : [])]) {
        const cs = getComputedStyle(el, ps); if (cs.content && cs.content !== 'none' && cs.content !== 'normal') check(cs, label + ps);
      }
    }
    return [...bad].slice(0, 8);
  });
  // Force hover + focus + active onto every interactive element at once (Chrome DevTools protocol), then scan again.
  const forceStates = async (pg) => {
    const cdp = await pg.context().newCDPSession(pg); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'a, button, input, select, textarea, summary, [tabindex], .card, .amenities li, .gallery__item, .promo, .venue-tab, .tabs__tab, .carousel__dot, .carousel__btn, .social a, .trust__item, .map, .intro__media' });
    for (const nodeId of nodeIds) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover', 'focus', 'focus-visible', 'active'] });
    return nodeIds.length;
  };
  let bad = await scan(page); check('desktop top of page: every element is black/white/grey', bad.length === 0, bad.join(' | '));
  await page.evaluate(() => window.scrollTo(0, 1400)); await page.waitForTimeout(700);
  bad = await scan(page); check('scrolled (solid header): every element is black/white/grey', bad.length === 0, bad.join(' | '));
  await page.locator('.btn--primary').first().hover(); await page.waitForTimeout(300);
  bad = await scan(page); check('hover state of the primary button is neutral', bad.length === 0, bad.join(' | '));
  await page.locator('#vt-reception').scrollIntoViewIfNeeded(); await page.locator('#vt-reception').click(); await page.waitForTimeout(700);
  bad = await scan(page); check('venue section (dark) and tab switch are neutral', bad.length === 0, bad.join(' | '));
  await page.locator('#booking').scrollIntoViewIfNeeded();
  await page.fill('#wedding-guests', '120'); await page.selectOption('#wedding-service', 'ceremony-reception'); await page.fill('#wedding-date', '2031-02-01');
  await page.locator('form[data-kind="wedding"] button[type=submit]').click(); await page.waitForTimeout(800);
  bad = await scan(page); check('booking summary step is neutral', bad.length === 0, bad.join(' | '));

  { const n = await forceStates(page); await page.waitForTimeout(500); bad = await scan(page);
    check(`hover / focus / active states of all ${n} interactive elements are neutral`, n > 40 && bad.length === 0, n <= 40 ? 'forced too few elements: ' + n : bad.join(' | ')); }
  { // same on the dark venue section and the light-card state, scrolled into view so every context is rendered
    const p2 = await mk(1440, 900); await p2.locator('#weddings').scrollIntoViewIfNeeded(); await p2.waitForTimeout(900);
    await forceStates(p2); await p2.waitForTimeout(500); bad = await scan(p2); check('forced states are neutral with the dark venue section in view', bad.length === 0, bad.join(' | ')); }

  { // browser defaults are blue: text selection, native pickers and checkboxes must follow the brand too
    const r = await page.evaluate(() => { const sel = [...document.styleSheets].flatMap((ss) => { try { return [...ss.cssRules]; } catch { return []; } }).filter((x) => x.selectorText && x.selectorText.includes('::selection')).length; return { accent: getComputedStyle(document.documentElement).accentColor, sel }; });
    check('accent-color is set (native pickers/controls are not browser-blue) and ::selection is branded', r.accent !== 'auto' && r.sel >= 1, JSON.stringify(r)); }

  // ---------- 4. primary actions stay visible: contrast of text on fill, in every context ----------
  const btn = (pg, sel) => pg.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const cs = getComputedStyle(el); return { fg: cs.color, bg: cs.backgroundColor, text: el.textContent.trim().slice(0, 24) }; }, sel);
  const verdict = (b) => { if (!b) return 'missing'; const f = parseRgb(b.fg), g = parseRgb(b.bg); if (!f || !g || g.a < 0.99) return `bg not opaque (${b.bg})`; const c = contrast(f.rgb, g.rgb); return c >= 4.5 ? true : `contrast ${c.toFixed(2)} (${b.fg} on ${b.bg})`; };
  const top = await mk(1440, 900);
  for (const [label, sel] of [['header CTA over the hero', '.site-header .btn--primary'], ['hero CTA', '.hero .btn--primary'], ['booking submit (white card)', '#booking .btn--primary'], ['promo CTA (on photo)', '.promo .btn--primary'], ['venue panel CTA (dark section)', '#vp-ceremony .btn']]) {
    const v = verdict(await btn(top, sel)); check(`primary action readable: ${label}`, v === true, String(v));
  }
  await top.evaluate(() => window.scrollTo(0, 1500)); await top.waitForTimeout(700);
  { const v = verdict(await btn(top, '.site-header .btn--primary')); check('primary action readable: header CTA once scrolled (light header)', v === true, String(v)); }
  const mob = await mk(390, 844);
  { const v = verdict(await btn(mob, '.action-bar .btn--primary')); check('primary action readable: mobile action bar', v === true, String(v)); }
  await mob.locator('.site-header .menu-toggle').click(); await mob.waitForTimeout(1300);
  { const v = verdict(await btn(mob, '.drawer__contact .btn--primary')); check('primary action readable: mobile drawer (dark)', v === true, String(v)); }
  bad = await scan(mob); check('mobile drawer open: every element is black/white/grey', bad.length === 0, bad.join(' | '));

  // ---------- 5. keyboard focus ring is visible on light and dark surfaces ----------
  const ring = async (sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.keyboard.press('Shift'); return page.evaluate((s) => {
    const el = document.querySelector(s); el.focus({ focusVisible: true }); const cs = getComputedStyle(el);
    let bg = null, n = el; while (n && !bg) { const c = getComputedStyle(n).backgroundColor; const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(c); if (m && (m[4] === undefined || +m[4] > 0.9)) bg = [+m[1], +m[2], +m[3]]; n = n.parentElement; }
    return { fv: el.matches(':focus-visible'), ow: parseFloat(cs.outlineWidth), os: cs.outlineStyle, oc: cs.outlineColor, shadow: cs.boxShadow, bg };
  }, sel); };
  for (const [label, sel] of [['light surface (contact link)', '.contact__list a'], ['dark section (venue tab)', '.venue-tab[aria-selected="true"]'], ['dark footer link', '.site-footer a']]) {
    await page.waitForTimeout(100); const r = await ring(sel);
    const rings = []; const o = parseRgb(r.oc); if (r.os !== 'none' && r.ow >= 2 && o) rings.push(o.rgb);
    for (const m of (r.shadow || '').matchAll(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)[^)]*\)\s+0px\s+0px\s+0px\s+([\d.]+)px/g)) if (+m[4] >= 2) rings.push([+m[1], +m[2], +m[3]]);
    const ok = r.fv && r.bg && rings.length > 0 && Math.max(...rings.map((c) => contrast(c, r.bg))) >= 3;
    check(`focus ring visible (>= 2px, >= 3:1) on ${label}`, ok, JSON.stringify(r));
  }
  check('no JS errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
