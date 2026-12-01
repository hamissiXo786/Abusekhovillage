// Proves e2e/brand.cjs can actually fail: plants off-brand colours in throwaway copies of the site and
// requires brand.cjs to reject every one. A mutation that "survives" means the guard has a loophole.
// Run: node e2e/brand-selftest.cjs        (about 2 minutes)
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const REPO = path.resolve(__dirname, '..');
const MUTATIONS = [
  { name: 'hsl() in ::selection', file: 'assets/css/home.css', add: '\n::selection{background:hsl(45 90% 50%)}\n' },
  { name: 'named colour on a pseudo-element (nav underline)', file: 'assets/css/home.css', add: '\n.primary-nav a::after{background:goldenrod}\n' },
  { name: 'named colour on the active carousel dot', file: 'assets/css/home.css', add: '\n.carousel__dot[aria-current="true"]::before{background:tomato}\n' },
  { name: 'lab() ring on card hover', file: 'assets/css/home.css', add: '\n.card:hover{box-shadow:0 0 0 4px lab(45 20 60)}\n' },
  { name: 'danger red used on a button hover (not an error state)', file: 'assets/css/home.css', add: '\n.btn--outline:hover{background:var(--danger)}\n' },
  { name: 'success-green hex literal outside tokens.css', file: 'assets/css/home.css', add: '\n.venue-tab:hover .venue-tab__icon{border-color:#1f6b45}\n' },
  { name: 'oklch() heading colour', file: 'assets/css/home.css', add: '\n.section-head h2{color:oklch(0.62 0.13 75)}\n' },
  { name: 'accent-color gold', file: 'assets/css/home.css', add: '\n:root{accent-color:gold}\n' },
  { name: 'gold in the map graphic', file: 'assets/img/map-placeholder.svg', replace: ['#e6e6e6', '#e2ab4e'] },
  { name: 'coloured hover on gallery images', file: 'assets/css/home.css', add: '\n.gallery__item:hover{outline:3px solid rgb(226 171 78)}\n' },
];
const copyRepo = (dest) => fs.cpSync(REPO, dest, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules|\.superpowers|\.artifact|\.artifact-test)([\\/]|$)/.test(s) });
const run = (root) => new Promise((resolve) => { const p = spawn('node', [path.join(REPO, 'e2e/brand.cjs')], { env: { ...process.env, SITE_ROOT: root }, stdio: 'ignore' }); p.on('exit', (c) => resolve(c)); });
(async () => {
  const baseline = path.join(os.tmpdir(), 'brand-base-' + process.pid); copyRepo(baseline);
  const okBase = (await run(baseline)) === 0; console.log(`${okBase ? 'PASS' : 'FAIL'}  baseline (unmodified site) passes brand.cjs`);
  let survived = 0;
  const queue = [...MUTATIONS];
  const worker = async () => { for (let m; (m = queue.shift());) {
    const dir = path.join(os.tmpdir(), `brand-mut-${process.pid}-${MUTATIONS.indexOf(m)}`); copyRepo(dir);
    const f = path.join(dir, m.file); let s = fs.readFileSync(f, 'utf8');
    if (m.replace) { if (!s.includes(m.replace[0])) { console.log(`FAIL  ${m.name} (mutation target missing)`); survived++; continue; } s = s.replace(m.replace[0], m.replace[1]); } else s += m.add;
    fs.writeFileSync(f, s);
    const code = await run(dir); const killed = code !== 0;
    console.log(`${killed ? 'PASS' : 'FAIL'}  brand.cjs rejects: ${m.name}${killed ? '' : '  -> SURVIVED (loophole)'}`); if (!killed) survived++;
    fs.rmSync(dir, { recursive: true, force: true });
  } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  fs.rmSync(baseline, { recursive: true, force: true });
  const bad = survived + (okBase ? 0 : 1);
  console.log(bad ? `\n${bad} problem(s)` : '\nAll mutations rejected'); process.exit(bad ? 1 : 0);
})();
