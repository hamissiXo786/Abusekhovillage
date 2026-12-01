// Builds a publishable copy of the site for hosting as a claude.ai Artifact.
// Run: node tools/build-artifact.mjs      (output: .artifact/ to publish, .artifact-test/ to test locally)
//
// What changes versus the source site, and why:
//  - The artifact host wraps the page in its own <html>/<head>/<body>, so those tags (and the charset and viewport meta) are removed.
//  - Fonts are embedded as data: URIs (the one font source an artifact is always allowed to use).
//  - Scroll reveals are switched off (data-reveal removed) so every section is visible without scrolling to trigger it.
//  - The title becomes a plain name.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, '.artifact');
const TEST = join(ROOT, '.artifact-test');

let html = readFileSync(join(ROOT, 'index.html'), 'utf8');
html = html
  .replace(/<!doctype html>\s*/i, '')
  .replace(/<html[^>]*>\s*/i, '')
  .replace(/<\/?head>\s*/gi, '')
  .replace(/<body[^>]*>\s*/i, '')
  .replace(/<\/body>\s*|<\/html>\s*/gi, '')
  .replace(/<meta charset[^>]*>\s*/i, '')
  .replace(/<meta name="viewport"[^>]*>\s*/i, '')
  .replace(/<link rel="preload" as="font"[^>]*>\s*/g, '')
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Abusekho Village</title>')
  .replace(/\sdata-reveal(="")?(?=[\s>])/g, '');
if (/<(html|head|body)\b/i.test(html)) throw new Error('document tags remain');

// fonts -> data URIs
let fonts = readFileSync(join(ROOT, 'assets/css/fonts.css'), 'utf8');
fonts = fonts.replace(/url\("\.\.\/fonts\/([^"]+)"\)/g, (_, f) => `url("data:font/woff2;base64,${readFileSync(join(ROOT, 'assets/fonts', f)).toString('base64')}")`);

const build = (dir, wrap) => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const d of ['css', 'js', 'img']) cpSync(join(ROOT, 'assets', d), join(dir, 'assets', d), { recursive: true });
  writeFileSync(join(dir, 'assets/css/fonts.css'), fonts);
  writeFileSync(join(dir, 'index.html'), wrap ? wrapper(html) : html);
};

// Local stand-in for the host's skeleton, used only to test the build.
const wrapper = (body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>
</head><body>
${body}
</body></html>
`;

build(OUT, false);
build(TEST, true);

const list = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? list(p) : [relative(OUT, p)]; });
const files = list(OUT).filter((f) => f !== 'index.html').sort();
writeFileSync(join(OUT, '..', '.artifact-files.json'), JSON.stringify(files, null, 2));
console.log(`built ${files.length + 1} files. index.html: ${(html.length / 1024).toFixed(0)} KB, fonts.css: ${(fonts.length / 1024).toFixed(0)} KB`);
