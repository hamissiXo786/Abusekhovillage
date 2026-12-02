// Builds the publishable GitHub Pages site into _site/: only the website files, with absolute URLs for sharing and search.
// Run: node tools/build-pages.mjs
//
// Environment (all optional):
//   SITE_URL        Public address, e.g. https://hamissixo786.github.io/Abusekhovillage/
//                   Default: derived from GITHUB_REPOSITORY (owner lowercased), else the known project URL.
//   SITE_INDEXABLE  "true" to let search engines index the site. Default: hidden (noindex + robots.txt Disallow),
//                   because the site still holds placeholder content. In GitHub: Settings > Secrets and variables >
//                   Actions > Variables > SITE_INDEXABLE=true, then re-run the "Deploy to GitHub Pages" workflow.
//   OUT_DIR / SRC_DIR  Output folder (default _site) and source folder (default: the repo root). Used by the tests.
//
// Every rewrite asserts that the markup it needs is present, so a change to index.html cannot silently ship
// relative share-image URLs: the build fails with a message naming the missing tag.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(process.env.SRC_DIR || fileURLToPath(new URL('..', import.meta.url)));
const OUT = path.resolve(process.env.OUT_DIR || path.join(SRC, '_site'));
const fail = (msg) => { console.error(`build-pages: ${msg}`); process.exit(1); };

if (OUT === SRC || SRC.startsWith(OUT + path.sep)) fail(`refusing to build into ${OUT}: it contains the source`);

const [owner, repoName] = (process.env.GITHUB_REPOSITORY || '').split('/');
let SITE = process.env.SITE_URL || (owner && repoName ? `https://${owner.toLowerCase()}.github.io/${repoName}/` : 'https://hamissixo786.github.io/Abusekhovillage/');
if (!/^https:\/\/[^/]+(\/.*)?$/.test(SITE)) fail(`SITE_URL must be an https URL, got "${SITE}"`);
if (!SITE.endsWith('/')) SITE += '/';
const INDEXABLE = /^(1|true|yes)$/i.test(process.env.SITE_INDEXABLE || '');
const OG_IMAGE = `${SITE}assets/img/og-image.jpg`;

// ---------- index.html ----------
let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const rewrite = (label, pattern, replacement) => {
  if (!pattern.test(html)) fail(`index.html is missing ${label}; the build cannot rewrite it for GitHub Pages`);
  html = html.replace(pattern, replacement);
};
rewrite('<meta property="og:image" ...>', /<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${OG_IMAGE}">\n  <meta property="og:url" content="${SITE}">`);
rewrite('<meta name="twitter:card" ...>', /<meta name="twitter:card" content="[^"]*">/, `$&\n  <meta name="twitter:image" content="${OG_IMAGE}">`);
rewrite('<meta name="theme-color" ...>', /<meta name="theme-color" content="[^"]*">/, `$&\n  <link rel="canonical" href="${SITE}">\n  <meta name="robots" content="${INDEXABLE ? 'index, follow' : 'noindex, nofollow'}">`);
rewrite('the JSON-LD <script type="application/ld+json">', /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_, open, body, close) => {
  let ld; try { ld = JSON.parse(body); } catch (e) { fail(`the JSON-LD in index.html is not valid JSON (${e.message})`); }
  ld.url = SITE; ld.image = OG_IMAGE;
  return `${open}\n  ${JSON.stringify(ld, null, 2).replace(/\n/g, '\n  ')}\n  ${close}`;
});
if (/(?:href|src)="\//.test(html)) fail('index.html contains a root-relative URL, which breaks under a project subpath');

// ---------- assemble _site ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), html);
for (const dir of ['css', 'js', 'fonts', 'img']) {
  const from = path.join(SRC, 'assets', dir);
  if (!fs.existsSync(from)) fail(`assets/${dir} is missing`);
  // CREDITS.md and manifest.json are repository documentation, not site files.
  fs.cpSync(from, path.join(OUT, 'assets', dir), { recursive: true, filter: (s) => !/\.md$/.test(s) && !/manifest\.json$/.test(s) });
}
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
if (fs.existsSync(path.join(SRC, 'CNAME'))) fs.copyFileSync(path.join(SRC, 'CNAME'), path.join(OUT, 'CNAME')); // custom domain

fs.writeFileSync(path.join(OUT, 'robots.txt'), INDEXABLE
  ? `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`
  : 'User-agent: *\nDisallow: /\n');
if (INDEXABLE) {
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></url>\n</urlset>\n`);
}

// 404.html is served for any missing address at any depth, so every URL in it is absolute.
fs.writeFileSync(path.join(OUT, '404.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Page not found | Abusekho Village</title>
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#000000">
  <link rel="icon" href="${SITE}assets/img/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${SITE}assets/css/fonts.css">
  <link rel="stylesheet" href="${SITE}assets/css/tokens.css">
  <link rel="stylesheet" href="${SITE}assets/css/base.css">
  <link rel="stylesheet" href="${SITE}assets/css/components.css">
  <style>
    body { display: grid; min-height: 100svh; place-items: center; background: var(--dark); color: var(--on-dark); text-align: center; padding: var(--s-6) var(--gutter); }
    .nf { display: grid; gap: var(--s-4); justify-items: center; max-width: 32rem; }
    .nf h1 { font-size: var(--step-3); }
    .nf p { color: var(--on-dark-muted); }
    .nf .btn { margin-top: var(--s-3); }
  </style>
</head>
<body>
  <main class="nf">
    <span class="eyebrow">Error 404</span>
    <h1>That page isn't here</h1>
    <p>The address may have changed or the page may never have existed. The home page has weddings, the guesthouse and how to get in touch.</p>
    <a class="btn btn--primary" href="${SITE}">Back to the home page</a>
  </main>
</body>
</html>
`);

const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
const bytes = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? bytes(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log(`build-pages: ${count(OUT)} files, ${(bytes(OUT) / 1024).toFixed(0)} KB -> ${path.relative(process.cwd(), OUT) || '.'}\n  site:      ${SITE}\n  indexing:  ${INDEXABLE ? 'ALLOWED (sitemap written)' : 'hidden from search engines (noindex, robots.txt Disallow)'}`);
