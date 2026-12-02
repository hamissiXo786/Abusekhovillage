// Regenerates assets/img/og-image.jpg (1200x630 share image) from the hero photo with a dark overlay and the wordmark.
// Run after replacing the hero photo:  npm run og      (needs Playwright: npm install)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const os = require('os');
const R = path.resolve(__dirname, '..') + '/';
(async () => {
  const font = fs.readFileSync(R + 'assets/fonts/caveat-brush-latin.woff2').toString('base64');
  const hero = fs.readFileSync(R + 'assets/img/photos/hero-1920.webp').toString('base64');
  const html = `<meta charset="utf-8"><style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font})}body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:#000}img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.s{position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,.72))}.t{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:#fff}.k{letter-spacing:.3em;font:700 22px sans-serif;text-transform:uppercase}.n{font:400 190px B;margin:10px 0;text-shadow:0 6px 30px rgba(0,0,0,.5)}</style><img src="data:image/webp;base64,${hero}"><div class="s"></div><div class="t"><div class="k">Weddings · Guesthouse · Celebrations</div><div class="n">Abusekho Village</div></div>`;
  const tmp = path.join(os.tmpdir(), 'og-' + process.pid + '.html'); fs.writeFileSync(tmp, html);
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto('file://' + tmp); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(600);
  await p.screenshot({ path: R + 'assets/img/og-image.jpg', type: 'jpeg', quality: 82 }); await b.close(); fs.unlinkSync(tmp);
  console.log('wrote assets/img/og-image.jpg');
})();
