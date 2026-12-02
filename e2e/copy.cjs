// Positioning checks: the site is a wedding venue first and a guesthouse second, with no student framing anywhere,
// and the copy states no invented facts (prices, capacities, years, distances).
const fs = require('fs'), path = require('path'), os = require('os'), { spawnSync } = require('child_process');
const { start, check, done } = require('./lib.cjs');
const REPO = process.env.COPY_ROOT || path.resolve(__dirname, '..');
const BANNED = /\b(stud(?:y|ies|ying|ents?)|academic|leas(?:e|es|ed|ing)|learners?|hostels?|varsity|colleges?|campus(?:es)?|dorm\w*|residences?|residents?|tenants?|move[\s\u2010-\u2015-]+in|semesters?|undergrad\w*|universit\w+)\b/i;
const clean = (t) => t.replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, '');   // soft hyphens and zero-width characters cannot hide a word
const read = (f) => clean(fs.readFileSync(path.join(REPO, f), 'utf8'));
const list = (dir, re) => fs.readdirSync(path.join(REPO, dir)).filter((f) => re.test(f)).map((f) => dir + '/' + f);
const listJs = list('assets/js', /\.js$/), listCss = list('assets/css', /\.css$/), listSvg = list('assets/img', /\.svg$/), listTools = list('tools', /\.(mjs|cjs|js)$/);

(async () => {
  // ---------- 1. no student framing in any shipped or published text ----------
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-404-'));
  spawnSync('node', [path.join(REPO, 'tools/build-pages.mjs')], { env: { ...process.env, OUT_DIR: out, SITE_URL: 'https://example.github.io/Abusekhovillage/' } });
  const files = ['index.html', 'README.md', 'package.json', 'assets/img/CREDITS.md', 'assets/img/photos/manifest.json', ...listTools, ...listJs, ...listCss, ...listSvg];
  const hits = [];
  for (const f of files) { const m = read(f).match(new RegExp(BANNED.source, 'gi')); if (m) hits.push(`${f}: ${[...new Set(m.map((x) => x.toLowerCase()))].join(', ')}`); }
  const nf = fs.existsSync(path.join(out, '404.html')) ? clean(fs.readFileSync(path.join(out, '404.html'), 'utf8')) : '';
  if (BANNED.test(nf)) hits.push('404.html: ' + nf.match(BANNED)[0]);
  check('no student framing (student, study, academic, lease, campus, residence, move-in...) in the page, scripts, styles (incl. generated content), SVGs, package.json, photo alts, credits, README, tools or 404', hits.length === 0, hits.join(' | '));
  const og = read('tools/make-og-image.cjs');
  check('the share-image tool declares UTF-8 (otherwise its middle dots render as "Â·")', /<meta\s+charset=["']?utf-?8/i.test(og) && !/\u00c2/.test(og));
  check('the built 404 page exists and talks about weddings and the guesthouse', /wedding/i.test(nf) && /guesthouse/i.test(nf));

  // ---------- 2. search and sharing metadata ----------
  const html = read('index.html');
  const title = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
  const meta = (k) => (new RegExp(`<meta[^>]*(?:name|property)="${k}"[^>]*content="([^"]*)"`).exec(html) || [])[1] || '';
  check('title is "Abusekho Village | Wedding Venue & Guesthouse"', title.replace(/&amp;/g, '&') === 'Abusekho Village | Wedding Venue & Guesthouse', title);
  check('meta description and og:title/og:description lead with weddings and mention the guesthouse', /wedding/i.test(meta('description')) && /guesthouse/i.test(meta('description')) && meta('og:title') === title && /wedding/i.test(meta('og:description')), meta('description'));
  let ld = null; try { ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]); } catch {}
  check('JSON-LD is an EventVenue and LodgingBusiness whose description starts with the wedding venue', !!ld && [].concat(ld['@type']).includes('EventVenue') && [].concat(ld['@type']).includes('LodgingBusiness') && /^wedding/i.test(ld.description || '') && /guesthouse/i.test(ld.description || ''), JSON.stringify(ld && ld.description));
  const readme = read('README.md').split('\n').slice(0, 14).join('\n');
  check('README opens by describing a wedding venue and guesthouse', /wedding venue/i.test(readme) && /guesthouse/i.test(readme));

  // ---------- 3. the page itself ----------
  const { base, browser, close } = await start();
  const errors = [];
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/index.html', { waitUntil: 'networkidle' });
  const nav = await page.evaluate(() => [...document.querySelectorAll('.primary-nav a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]));
  check('primary nav is Weddings, The Guesthouse, Gallery, Contact (in that order)', JSON.stringify(nav) === JSON.stringify([['Weddings', '#weddings'], ['The Guesthouse', '#stay'], ['Gallery', '#gallery'], ['Contact', '#contact']]), JSON.stringify(nav));
  check('header call to action is "Plan your wedding"', /plan your wedding/i.test(await page.locator('.site-header .btn--primary').innerText()));
  const hero = await page.evaluate(() => ({ kicker: [...document.querySelectorAll('.hero__kicker span')].map((s) => s.textContent.trim().toLowerCase()), primary: document.querySelector('.hero .btn--primary').textContent.trim(), prefill: document.querySelector('.hero .btn--primary').getAttribute('data-prefill'), secondary: document.querySelector('.hero .btn--outline-light').textContent.trim(), secondaryHref: document.querySelector('.hero .btn--outline-light').getAttribute('href'), h1: document.querySelector('h1').textContent.trim() }));
  check('hero kicker reads Weddings · Guesthouse · Celebrations', JSON.stringify(hero.kicker) === JSON.stringify(['weddings', 'guesthouse', 'celebrations']), JSON.stringify(hero.kicker));
  check('hero primary button is "Plan your wedding" and prefills the wedding form; the secondary is "See the guesthouse"', /plan your wedding/i.test(hero.primary) && hero.prefill === 'wedding:ceremony-reception' && /see the guesthouse/i.test(hero.secondary) && hero.secondaryHref === '#stay', JSON.stringify(hero));
  check('the single h1 is still the brand name', hero.h1 === 'Abusekho Village', hero.h1);

  const order = await page.evaluate(() => { const q = (s) => document.querySelector(s); const before = (a, b) => !!(q(a) && q(b) && (q(a).compareDocumentPosition(q(b)) & Node.DOCUMENT_POSITION_FOLLOWING)); return { chain: [['.hero', '#booking'], ['#booking', '#welcome'], ['#welcome', '#weddings'], ['#weddings', '#stay'], ['#stay', '#amenities'], ['#amenities', '.testimonials'], ['.testimonials', '.promos'], ['.promos', '#gallery'], ['#gallery', '#contact']].filter(([a, b]) => !before(a, b)), stale: ['#village', '#rooms', '#venue'].filter((s) => q(s)) }; });
  check('sections run hero, booking, welcome, WEDDINGS, guesthouse, amenities, testimonials, promos, gallery, contact', order.chain.length === 0, 'out of order or missing: ' + JSON.stringify(order.chain));
  check('no stale section ids (#village, #rooms, #venue) remain', order.stale.length === 0, order.stale.join(','));

  const text = await page.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style,svg').forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, ' '); });
  const attrText = await page.evaluate(() => [...document.querySelectorAll('[alt],[aria-label],[title],[placeholder]')].flatMap((e) => ['alt', 'aria-label', 'title', 'placeholder'].map((a) => e.getAttribute(a)).filter(Boolean)).concat([...document.querySelectorAll('svg [aria-label], svg title, svg desc')].map((e) => e.textContent || e.getAttribute('aria-label'))).join(' | '));
  const seen = BANNED.exec(clean(text + ' | ' + attrText));
  check('the rendered text, alt text, labels, titles and placeholders contain no student framing', !seen, seen ? seen[0] : '');
  const count = (re) => (text.match(re) || []).length;
  const wed = count(/wedding/gi), room = count(/\brooms?\b/gi);
  check(`weddings are the central theme: "wedding" appears at least 12 times and more often than "room" (${wed} vs ${room})`, wed >= 12 && wed > room, `${wed} vs ${room}`);
  check('the word "guesthouse" appears on the page (it is positioned as a guesthouse)', count(/guesthouse/gi) >= 4, String(count(/guesthouse/gi)));

  const booking = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('.tabs [role="tab"]')].map((t) => t.textContent.trim()), wLabels: ['wedding-date', 'wedding-guests', 'wedding-service'].map((id) => document.querySelector(`label[for="${id}"]`)?.textContent.trim()), sLabels: ['stay-checkIn', 'stay-nights', 'stay-roomType'].map((id) => document.querySelector(`label[for="${id}"]`)?.textContent.trim()) }));
  check('booking tabs are "Wedding enquiry" then "Book a stay"', /^wedding/i.test(booking.tabs[0]) && /stay/i.test(booking.tabs[1]), JSON.stringify(booking.tabs));
  check('booking field labels are wedding-first and student-free', /wedding date/i.test(booking.wLabels[0]) && /guests/i.test(booking.wLabels[1]) && /check-in/i.test(booking.sLabels[0]) && /night/i.test(booking.sLabels[1]) && /room/i.test(booking.sLabels[2]), JSON.stringify(booking));

  const stay = await page.evaluate(() => ({ h2: document.querySelector('#stay h2')?.textContent, cards: [...document.querySelectorAll('#stay .card')].map((c) => c.querySelector('[data-prefill]')?.getAttribute('data-prefill')), names: [...document.querySelectorAll('#stay .card h3')].map((h) => h.textContent.trim()) }));
  check('the guesthouse section has three cards: Bridal Suite, Double Room, Twin Room, each with a stay prefill', /guesthouse|stay/i.test(stay.h2 || '') && JSON.stringify(stay.cards) === JSON.stringify(['stay:suite', 'stay:double', 'stay:twin']) && JSON.stringify(stay.names) === JSON.stringify(['Bridal Suite', 'Double Room', 'Twin Room']), JSON.stringify(stay));
  const promos = await page.evaluate(() => [...document.querySelectorAll('.promo [data-prefill]')].map((a) => a.getAttribute('data-prefill')));
  check('the two promos prefill the wedding form and a stay', JSON.stringify(promos) === JSON.stringify(['wedding:ceremony-reception', 'stay:double']), JSON.stringify(promos));
  const authors = await page.evaluate(() => [...document.querySelectorAll('.slide__author')].map((a) => a.textContent.replace(/\s+/g, ' ').trim()));
  check('every testimonial is still labelled "Sample testimonial", and at least one comes from a couple', authors.length >= 3 && authors.every((a) => /sample testimonial/i.test(a)) && authors.some((a) => /couple|bride|groom/i.test(a)), JSON.stringify(authors));

  // ---------- 4. no invented facts: prices, capacities, years, distances ----------
  const INVENTED = /(?:[R$€£]\s?\d)|\b(?:19|20)\d{2}\b|\b\d+\s*(?:guests?|people|persons?|rooms?|beds?|km|kilomet\w+|minutes?|mins?|years?|acres?|hectares?|seats?|capacity)\b|\b(?:sleeps?|accommodates?|seats|capacity of|up to \d+)\b/i;
  // every content section, plus the footer text with its copyright line removed (the year there is not a claim about the venue)
  const claims = await page.evaluate(() => ['#welcome', '.trust', '#weddings', '#stay', '#amenities', '.testimonials', '.promos', '.hero', '#contact', '#booking', '.site-footer'].map((s) => [s, (document.querySelector(s)?.textContent || '').replace(/©[^|]*?reserved\./i, '').replace(/\s+/g, ' ')]));
  const bad = claims.filter(([, t]) => INVENTED.test(t)).map(([s, t]) => `${s}: "${t.match(INVENTED)[0]}"`);
  check('copy states no invented facts (no prices, years, guest/room/seat counts, capacities, distances) in any content section, testimonial, contact, footer or booking text', claims.every(([, t]) => t.length > 20) && bad.length === 0, bad.join(' | ') || 'a section is empty or missing');

  // ---------- 5. calls to action and small details ----------
  const cta = await page.evaluate(() => ({ header: document.querySelector('.site-header .btn--primary')?.getAttribute('data-prefill'), drawer: [...document.querySelectorAll('.drawer .btn--primary, .mobile-drawer .btn--primary, #drawer .btn--primary')].map((a) => a.getAttribute('data-prefill')), tag: [...document.querySelectorAll('.brand__tag')].map((t) => t.textContent.trim()) }));
  check('every "Plan your wedding" button (header, drawer, hero) prefills the wedding form', cta.header === 'wedding:ceremony-reception' && cta.drawer.length >= 1 && cta.drawer.every((d) => d === 'wedding:ceremony-reception'), JSON.stringify(cta));
  check('the brand tagline leads with weddings ("Village · Weddings & Stays")', cta.tag.length >= 2 && cta.tag.every((t) => t === 'Village · Weddings & Stays'), JSON.stringify(cta.tag));
  const unused = await page.evaluate(() => [...document.querySelectorAll('symbol[id]')].map((s) => s.id).filter((id) => !document.querySelector(`use[href="#${id}"]`)));
  check('the SVG sprite holds no unused symbols', unused.length === 0, unused.join(', '));
  const alts = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('img[alt]')].map((i) => [i.getAttribute('src'), i.alt])));
  const altText = Object.values(alts).join(' | ') + ' ' + read('assets/img/photos/manifest.json') + ' ' + read('assets/img/CREDITS.md');
  check('photo alt text and credits are neutral: no place name or invented claim ("Drakensberg", "ready for a wedding party", "simple")', !/drakensberg|ready for a wedding party|\bsimple\b/i.test(altText), (altText.match(/drakensberg|ready for a wedding party|\bsimple\b/i) || [''])[0]);
  const readmeAll = read('README.md');
  check('README "Claims to confirm" lists the venue claims on the page (seating, open-air ceremony, table layouts, gardens, shade, linen)', /claims to confirm/i.test(readmeAll) && ['seating', 'open-air', 'layout', 'garden', 'shad', 'linen', 'mingle', 'generous'].every((w) => new RegExp(w, 'i').test((readmeAll.split(/claims to confirm/i)[1] || '').split('**Testimonials**')[0])), 'missing claims');
  check('no JS errors', errors.length === 0, errors.join(' | '));
  await close(); done();
})().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
