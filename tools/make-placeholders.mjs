// Generates the two non-photographic brand assets into assets/img/: favicon.svg and a greyscale map-placeholder.svg.
// Run: node tools/make-placeholders.mjs
// The interface is black, white and grey only; every other image on the site is a real photograph.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../assets/img/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const f = (n) => Math.round(n * 10) / 10;

const grain = `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .09 0"/></filter>`;
const vgDef = `<radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>`;

const wrap = (w, h, label, defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}"><defs>${defs}${grain}${vgDef}</defs>${body}<rect width="${w}" height="${h}" fill="url(#vg)"/><rect width="${w}" height="${h}" filter="url(#n)"/></svg>\n`;

// ---------- greyscale map placeholder: map blocks in greys, river a mid grey, pin black with a white centre ----------
function mapPlaceholder(file, w, h) {
  const r = rng(77);
  let b = `<rect width="${w}" height="${h}" fill="#e6e6e6"/>`;
  for (let i = 0; i < 38; i++) {
    const x = r() * w, y = r() * h, bw = 70 + r() * 150, bh = 50 + r() * 110;
    b += `<rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(bh)}" rx="10" fill="${r() > 0.82 ? '#d0d0d0' : '#f5f5f5'}"/>`;
  }
  b += `<path d="M-20 ${h * 0.72} C ${w * 0.25} ${h * 0.55}, ${w * 0.45} ${h * 0.95}, ${w * 0.7} ${h * 0.68} S ${w} ${h * 0.5} ${w + 20} ${h * 0.58}" stroke="#a6a6a6" stroke-width="46" fill="none"/>`;
  const road = (d, wd) => `<path d="${d}" stroke="#ffffff" stroke-width="${wd}" fill="none" stroke-linecap="round"/>`;
  b += road(`M-20 ${h * 0.3} L${w + 20} ${h * 0.38}`, 26) + road(`M${w * 0.28} -20 L${w * 0.36} ${h + 20}`, 22) + road(`M${w * 0.7} -20 L${w * 0.62} ${h + 20}`, 18) + road(`M-20 ${h * 0.12} L${w + 20} ${h * 0.08}`, 12);
  b += `<ellipse cx="${w * 0.5}" cy="${h * 0.62}" rx="26" ry="9" fill="#000000" opacity=".25"/><path d="M${w * 0.5} ${h * 0.6} c-34 -48 -52 -72 -52 -100 a52 52 0 1 1 104 0 c0 28 -18 52 -52 100z" fill="#000000"/><circle cx="${w * 0.5}" cy="${h * 0.6 - 100}" r="20" fill="#ffffff"/>`;
  writeFileSync(new URL(file, OUT), wrap(w, h, 'Map with a location pin', '', b));
}
mapPlaceholder('map-placeholder.svg', 1200, 900);

// ---------- favicon: black rounded square, white sun disc above a white roof-and-walls outline ----------
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#000000"/><circle cx="32" cy="18" r="7" fill="#ffffff"/><path d="M10 46 L32 30 L54 46" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 46 V54 H46 V46" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`;
writeFileSync(new URL('favicon.svg', OUT), mark);
console.log('favicon.svg and map-placeholder.svg written');
