// Proves e2e/copy.cjs can actually fail: plants off-theme words, invented facts and regressions in throwaway copies of
// the site and requires copy.cjs to reject every one. A mutation that "survives" means the guard has a loophole.
// Run: node e2e/copy-selftest.cjs        (about 3 minutes)
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const REPO = path.resolve(__dirname, '..');
const MUTATIONS = [
  { name: 'the word "students" in page copy', file: 'index.html', replace: ['<p>The guesthouse has rooms', '<p>Students welcome. The guesthouse has rooms'] },
  { name: 'a soft hyphen hiding "stu­dent"', file: 'index.html', replace: ['<p>The guesthouse has rooms', '<p>Stu­dent rooms. The guesthouse has rooms'] },
  { name: '"move‑in" with a non-breaking hyphen', file: 'index.html', replace: ['<p>The guesthouse has rooms', '<p>Move‑in day. The guesthouse has rooms'] },
  { name: '"leasing" in page copy', file: 'index.html', replace: ['<p>The guesthouse has rooms', '<p>Flexible leasing. The guesthouse has rooms'] },
  { name: '"hostel" in an alt attribute', file: 'index.html', replace: ['alt="', 'alt="hostel '] },
  { name: '"Study" in CSS generated content', file: 'assets/css/home.css', add: '\n.eyebrow::before{content:"Study space"}\n' },
  { name: '"campus" in an SVG label', file: 'assets/img/favicon.svg', replace: ['<svg', '<svg aria-label="campus"'] },
  { name: '"hostel" in package.json', file: 'package.json', replace: ['{', '{"x-note":"hostel rooms",'] },
  { name: 'student wording in the 404 page copy', file: 'tools/build-pages.mjs', replace: ['guesthouse', 'student guesthouse'] },
  { name: 'share-image tool loses its UTF-8 declaration', file: 'tools/make-og-image.cjs', replace: ['<meta charset="utf-8">', ''] },
  { name: 'an invented price in the footer', file: 'index.html', replace: ['<span>© 2026', '<span>Rooms from R850 a night. © 2026'] },
  { name: 'an invented capacity ("sleeps 12")', file: 'index.html', replace: ['<span>© 2026', '<span>Sleeps 12. © 2026'] },
  { name: 'an invented guest count in a testimonial', file: 'index.html', replace: ['Sample testimonial', 'Sample testimonial, 250 guests'] },
  { name: 'header "Plan your wedding" loses its prefill', file: 'index.html', replace: ['href="#booking" data-prefill="wedding:ceremony-reception">Plan your wedding <svg class="icon icon-arrow" aria-hidden="true"><use href="#i-arrow"/></svg></a>\n        <button', 'href="#booking">Plan your wedding <svg class="icon icon-arrow" aria-hidden="true"><use href="#i-arrow"/></svg></a>\n        <button'], optional: true },
  { name: 'brand tagline goes back to "Stay & Celebrate"', file: 'index.html', replace: ['Village · Weddings &amp; Stays', 'Village · Stay &amp; Celebrate'] },
  { name: 'an unused sprite symbol', file: 'index.html', replace: ['<symbol id="i-menu"', '<symbol id="i-unused" viewBox="0 0 24 24"><path d="M0 0"/></symbol>\n    <symbol id="i-menu"'] },
  { name: '"Drakensberg" back in the photo alt text', file: 'assets/img/photos/manifest.json', replace: ['Green grassy slopes', 'Green grassy Drakensberg slopes'] },
  { name: 'README drops the open-air claim', file: 'README.md', replace: ['open-air', 'outdoor'] },
];
const copyRepo = (dest) => fs.cpSync(REPO, dest, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules|\.superpowers|\.artifact|\.artifact-test)([\\/]|$)/.test(s) });
const run = (root) => new Promise((resolve) => { const p = spawn('node', [path.join(REPO, 'e2e/copy.cjs')], { env: { ...process.env, SITE_ROOT: root, COPY_ROOT: root }, stdio: 'ignore' }); p.on('exit', (c) => resolve(c)); });
(async () => {
  const baseline = path.join(os.tmpdir(), 'copy-base-' + process.pid); copyRepo(baseline);
  const okBase = (await run(baseline)) === 0; console.log(`${okBase ? 'PASS' : 'FAIL'}  baseline (unmodified site) passes copy.cjs`);
  let survived = 0;
  const queue = [...MUTATIONS];
  const worker = async () => { for (let m; (m = queue.shift());) {
    const dir = path.join(os.tmpdir(), `copy-mut-${process.pid}-${MUTATIONS.indexOf(m)}`); copyRepo(dir);
    const f = path.join(dir, m.file); let s = fs.readFileSync(f, 'utf8');
    if (m.replace) { if (!s.includes(m.replace[0])) { console.log(`FAIL  ${m.name} (mutation target missing)`); survived++; fs.rmSync(dir, { recursive: true, force: true }); continue; } s = s.replace(m.replace[0], m.replace[1]); } else s += m.add;
    fs.writeFileSync(f, s);
    const code = await run(dir); const killed = code !== 0;
    console.log(`${killed ? 'PASS' : 'FAIL'}  copy.cjs rejects: ${m.name}${killed ? '' : '  -> SURVIVED (loophole)'}`); if (!killed) survived++;
    fs.rmSync(dir, { recursive: true, force: true });
  } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  fs.rmSync(baseline, { recursive: true, force: true });
  const bad = survived + (okBase ? 0 : 1);
  console.log(bad ? `\n${bad} problem(s)` : '\nAll mutations rejected'); process.exit(bad ? 1 : 0);
})();
