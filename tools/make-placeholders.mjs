// Generates original illustrated SVG placeholders into assets/img/.
// Run: node tools/make-placeholders.mjs
// Replace any generated file with a real photo (same name or update the <img src>) when ready.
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

const grad = (id, stops, vert = true) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}">${stops
    .map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`)
    .join('')}</linearGradient>`;
const glow = (id, c, o = 0.9) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const grain = `<filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .09 0"/></filter>`;
const vignette = (w, h) =>
  `<rect width="${w}" height="${h}" fill="url(#vg)"/><rect width="${w}" height="${h}" filter="url(#n)"/>`;
const vgDef = `<radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>`;

const wrap = (w, h, label, defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}"><defs>${defs}${grain}${vgDef}</defs>${body}${vignette(w, h)}</svg>\n`;

function palm(x, y, s, color, lean = 0) {
  let g = `<g transform="translate(${x} ${y})">`;
  g += `<path d="M0 0 Q ${f(s * 0.08 + lean)} ${f(-s * 0.5)} ${f(lean)} ${f(-s)}" stroke="#2b1d12" stroke-width="${f(s * 0.045)}" fill="none" stroke-linecap="round"/>`;
  g += `<g transform="translate(${f(lean)} ${f(-s)})" fill="none" stroke="${color}" stroke-width="${f(s * 0.03)}" stroke-linecap="round">`;
  for (let a = -160; a <= -20; a += 28) {
    g += `<path transform="rotate(${a + 90})" d="M0 0 Q ${f(s * 0.32)} ${f(-s * 0.12)} ${f(s * 0.55)} ${f(s * 0.12)}" stroke-width="${f(s * 0.05)}"/>`;
  }
  return g + `</g></g>`;
}

function village(file, w, h, o) {
  const r = rng(o.seed);
  const defs = grad('sky', o.sky) + glow('sg', o.glow) + (o.extra || '');
  let b = `<rect width="${w}" height="${h}" fill="url(#sky)"/>`;
  b += `<circle cx="${f(w * o.sx)}" cy="${f(h * o.sy)}" r="${f(h * 0.34)}" fill="url(#sg)"/>`;
  b += `<circle cx="${f(w * o.sx)}" cy="${f(h * o.sy)}" r="${f(h * 0.06)}" fill="${o.sun}"/>`;
  const ys = [0.6, 0.7, 0.82];
  const hill = (c, y, amp, ph) =>
    `<path d="M0 ${h} L0 ${f(y)} C ${f(w * 0.22)} ${f(y - amp)}, ${f(w * 0.5)} ${f(y + amp * ph)}, ${f(w * 0.75)} ${f(y - amp * 0.4)} S ${w} ${f(y - amp * 0.2)} ${w} ${f(y)} L${w} ${h}Z" fill="${c}"/>`;
  b += hill(o.hills[0], h * ys[0], h * 0.1, 0.6);
  b += hill(o.hills[1], h * ys[1], h * 0.07, 0.9);
  // houses
  for (let k = 0; k < 9; k++) {
    const x = w * (0.1 + k * 0.095) + r() * w * 0.02;
    const s = h * (0.05 + r() * 0.035);
    const y = h * (0.745 + r() * 0.02);
    b += `<rect x="${f(x)}" y="${f(y - s)}" width="${f(s * 1.5)}" height="${f(s)}" fill="${o.wall}"/>`;
    b += `<polygon points="${f(x - s * 0.15)},${f(y - s)} ${f(x + s * 0.75)},${f(y - s * 1.55)} ${f(x + s * 1.65)},${f(y - s)}" fill="${o.roof}"/>`;
    b += `<rect x="${f(x + s * 0.5)}" y="${f(y - s * 0.62)}" width="${f(s * 0.45)}" height="${f(s * 0.62)}" fill="${o.win}" opacity=".95"/>`;
  }
  b += hill(o.hills[2], h * ys[2], h * 0.05, 1.1);
  // foreground
  b += palm(w * 0.06, h * 1.02, h * 0.62, o.leaf, h * 0.04);
  b += palm(w * 0.94, h * 1.03, h * 0.7, o.leaf, -h * 0.05);
  b += palm(w * 0.86, h * 1.04, h * 0.46, o.leaf, -h * 0.02);
  writeFileSync(new URL(file, OUT), wrap(w, h, o.label, defs, b));
}

function room(file, w, h, o) {
  const defs =
    grad('wall', [[0, o.wall], [1, o.wall2]]) + grad('win', o.view) + glow('lamp', '#ffd58a', 0.8) + grad('floor', [[0, o.floor], [1, o.floor2]]);
  let b = `<rect width="${w}" height="${h}" fill="url(#wall)"/>`;
  b += `<rect y="${f(h * 0.7)}" width="${w}" height="${f(h * 0.3)}" fill="url(#floor)"/>`;
  // window
  const wx = w * o.wx, ww = w * o.ww, wy = h * 0.1, wh = h * 0.46;
  b += `<rect x="${f(wx)}" y="${f(wy)}" width="${f(ww)}" height="${f(wh)}" fill="url(#win)"/>`;
  b += `<path d="M${f(wx)} ${f(wy + wh)} C ${f(wx + ww * 0.3)} ${f(wy + wh * 0.62)}, ${f(wx + ww * 0.6)} ${f(wy + wh * 0.8)}, ${f(wx + ww)} ${f(wy + wh * 0.58)} L${f(wx + ww)} ${f(wy + wh)}Z" fill="${o.hill}"/>`;
  b += `<g stroke="${o.frame}" stroke-width="${f(w * 0.008)}" fill="none"><rect x="${f(wx)}" y="${f(wy)}" width="${f(ww)}" height="${f(wh)}"/><path d="M${f(wx + ww / 2)} ${f(wy)}V${f(wy + wh)}M${f(wx)} ${f(wy + wh * 0.5)}H${f(wx + ww)}"/></g>`;
  b += `<rect x="${f(wx - w * 0.05)}" y="${f(wy - h * 0.02)}" width="${f(w * 0.05)}" height="${f(wh + h * 0.12)}" fill="${o.curtain}"/><rect x="${f(wx + ww)}" y="${f(wy - h * 0.02)}" width="${f(w * 0.05)}" height="${f(wh + h * 0.12)}" fill="${o.curtain}"/>`;
  // rug
  b += `<ellipse cx="${f(w * 0.4)}" cy="${f(h * 0.88)}" rx="${f(w * 0.34)}" ry="${f(h * 0.06)}" fill="${o.rug}" opacity=".85"/>`;
  // beds
  o.beds.forEach(([bx, bw]) => {
    const x = w * bx, bwid = w * bw;
    b += `<rect x="${f(x)}" y="${f(h * 0.34)}" width="${f(bwid)}" height="${f(h * 0.22)}" rx="${f(h * 0.015)}" fill="${o.head}"/>`;
    b += `<rect x="${f(x - w * 0.01)}" y="${f(h * 0.5)}" width="${f(bwid + w * 0.02)}" height="${f(h * 0.2)}" rx="${f(h * 0.03)}" fill="${o.bed}"/>`;
    b += `<rect x="${f(x + bwid * 0.08)}" y="${f(h * 0.46)}" width="${f(bwid * 0.38)}" height="${f(h * 0.06)}" rx="${f(h * 0.025)}" fill="#fffaf0"/><rect x="${f(x + bwid * 0.54)}" y="${f(h * 0.46)}" width="${f(bwid * 0.38)}" height="${f(h * 0.06)}" rx="${f(h * 0.025)}" fill="#fffaf0"/>`;
    b += `<rect x="${f(x - w * 0.01)}" y="${f(h * 0.6)}" width="${f(bwid + w * 0.02)}" height="${f(h * 0.12)}" rx="${f(h * 0.025)}" fill="${o.blanket}"/>`;
    b += `<rect x="${f(x)}" y="${f(h * 0.7)}" width="${f(w * 0.012)}" height="${f(h * 0.05)}" fill="#2b1d12"/><rect x="${f(x + bwid - w * 0.012)}" y="${f(h * 0.7)}" width="${f(w * 0.012)}" height="${f(h * 0.05)}" fill="#2b1d12"/>`;
  });
  // lamp + table
  const lx = w * o.lamp;
  b += `<circle cx="${f(lx)}" cy="${f(h * 0.48)}" r="${f(h * 0.18)}" fill="url(#lamp)"/>`;
  b += `<rect x="${f(lx - w * 0.03)}" y="${f(h * 0.6)}" width="${f(w * 0.06)}" height="${f(h * 0.13)}" fill="${o.head}"/>`;
  b += `<rect x="${f(lx - w * 0.004)}" y="${f(h * 0.5)}" width="${f(w * 0.008)}" height="${f(h * 0.1)}" fill="#2b1d12"/>`;
  b += `<polygon points="${f(lx - w * 0.03)},${f(h * 0.5)} ${f(lx + w * 0.03)},${f(h * 0.5)} ${f(lx + w * 0.018)},${f(h * 0.43)} ${f(lx - w * 0.018)},${f(h * 0.43)}" fill="#ffe2a8"/>`;
  if (o.chair) {
    b += `<rect x="${f(w * 0.72)}" y="${f(h * 0.62)}" width="${f(w * 0.18)}" height="${f(h * 0.14)}" rx="${f(h * 0.04)}" fill="${o.chair}"/><rect x="${f(w * 0.74)}" y="${f(h * 0.5)}" width="${f(w * 0.14)}" height="${f(h * 0.16)}" rx="${f(h * 0.05)}" fill="${o.chair}" opacity=".92"/>`;
  }
  writeFileSync(new URL(file, OUT), wrap(w, h, o.label, defs, b));
}

function wedding(file, w, h, o) {
  const r = rng(o.seed);
  const defs = grad('sky', o.sky) + glow('sg', o.glow) + grad('grass', o.grass);
  let b = `<rect width="${w}" height="${h}" fill="url(#sky)"/>`;
  b += `<circle cx="${f(w * 0.5)}" cy="${f(h * 0.5)}" r="${f(h * 0.5)}" fill="url(#sg)"/>`;
  b += `<path d="M0 ${f(h * 0.55)} C ${f(w * 0.3)} ${f(h * 0.5)}, ${f(w * 0.7)} ${f(h * 0.58)}, ${w} ${f(h * 0.5)} V${h} H0Z" fill="${o.far}"/>`;
  b += `<rect y="${f(h * 0.6)}" width="${w}" height="${f(h * 0.4)}" fill="url(#grass)"/>`;
  // aisle
  b += `<polygon points="${f(w * 0.47)},${f(h * 0.6)} ${f(w * 0.53)},${f(h * 0.6)} ${f(w * 0.74)},${h} ${f(w * 0.26)},${h}" fill="${o.aisle}" opacity=".9"/>`;
  // chairs
  for (let row = 0; row < 6; row++) {
    const t = row / 5, y = h * (0.64 + t * 0.3), sc = 0.5 + t * 1.1;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const off = (0.07 + k * 0.075) * sc * w * 0.52;
        const cx = w * 0.5 + side * (w * 0.06 * sc + off);
        const cw = w * 0.03 * sc, ch = h * 0.07 * sc;
        b += `<rect x="${f(cx - cw / 2)}" y="${f(y - ch)}" width="${f(cw)}" height="${f(ch)}" rx="${f(cw * 0.2)}" fill="${o.chair}"/>`;
        b += `<rect x="${f(cx - cw / 2)}" y="${f(y - ch * 1.45)}" width="${f(cw)}" height="${f(ch * 0.5)}" rx="${f(cw * 0.2)}" fill="${o.chair}" opacity=".85"/>`;
      }
    }
  }
  // arch
  const cx = w * 0.5, aw = w * 0.1, gy = h * 0.62, ah = h * 0.22;
  b += `<path d="M${f(cx - aw)} ${f(gy)} V${f(gy - ah)} A${f(aw)} ${f(aw)} 0 0 1 ${f(cx + aw)} ${f(gy - ah)} V${f(gy)}" fill="none" stroke="${o.arch}" stroke-width="${f(w * 0.012)}" stroke-linecap="round"/>`;
  for (let i = 0; i < 46; i++) {
    const a = Math.PI * (i / 45);
    const px = cx - Math.cos(a) * aw + (r() - 0.5) * w * 0.02;
    const py = gy - ah - Math.sin(a) * aw + (r() - 0.5) * w * 0.02;
    b += `<circle cx="${f(px)}" cy="${f(py)}" r="${f(w * (0.008 + r() * 0.01))}" fill="${o.flowers[i % o.flowers.length]}"/>`;
  }
  // fairy lights
  for (let i = 0; i < 22; i++) {
    const x = w * (i / 21), y = h * (0.12 + Math.sin(i / 21 * Math.PI) * 0.1);
    b += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(w * 0.012)}" fill="#ffe2a8" opacity=".35"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(w * 0.0035)}" fill="#fff3d1"/>`;
  }
  writeFileSync(new URL(file, OUT), wrap(w, h, o.label, defs, b));
}

function hall(file, w, h, o) {
  const r = rng(o.seed);
  const defs = grad('bg', o.bg) + glow('lg', '#ffd58a', 0.7) + grad('fl', o.floor) + grad('dusk', o.dusk);
  let b = `<rect width="${w}" height="${h}" fill="url(#bg)"/>`;
  // arched windows
  for (let i = 0; i < 5; i++) {
    const x = w * (0.1 + i * 0.18), ww = w * 0.1, y = h * 0.16, hh = h * 0.34;
    b += `<path d="M${f(x)} ${f(y + hh)} V${f(y + ww / 2)} A${f(ww / 2)} ${f(ww / 2)} 0 0 1 ${f(x + ww)} ${f(y + ww / 2)} V${f(y + hh)}Z" fill="url(#dusk)"/>`;
  }
  b += `<rect y="${f(h * 0.54)}" width="${w}" height="${f(h * 0.46)}" fill="url(#fl)"/>`;
  // tables
  for (let i = 0; i < 3; i++) {
    const y = h * (0.62 + i * 0.12), sc = 0.7 + i * 0.3;
    b += `<polygon points="${f(w * 0.12)},${f(y)} ${f(w * 0.88)},${f(y)} ${f(w * (0.88 + 0.04 * sc))},${f(y + h * 0.06 * sc)} ${f(w * (0.12 - 0.04 * sc))},${f(y + h * 0.06 * sc)}" fill="${o.cloth}"/>`;
    for (let k = 0; k < 9; k++) {
      const x = w * (0.17 + k * 0.085);
      b += `<circle cx="${f(x)}" cy="${f(y + h * 0.015 * sc)}" r="${f(w * 0.011 * sc)}" fill="${o.plate}"/><rect x="${f(x - 2)}" y="${f(y - h * 0.04 * sc)}" width="4" height="${f(h * 0.04 * sc)}" fill="${o.candle}"/>`;
    }
  }
  // lights
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = h * (0.04 + r() * 0.2);
    b += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(w * 0.02)}" fill="url(#lg)" opacity="${f(0.4 + r() * 0.5)}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(w * 0.0035)}" fill="#fff3d1"/>`;
  }
  writeFileSync(new URL(file, OUT), wrap(w, h, o.label, defs, b));
}

function garden(file, w, h, o) {
  const r = rng(o.seed);
  const defs = grad('sky', o.sky) + grad('gr', o.grass) + glow('lg', '#ffd58a', 0.7);
  let b = `<rect width="${w}" height="${h}" fill="url(#sky)"/>`;
  b += `<rect y="${f(h * 0.5)}" width="${w}" height="${f(h * 0.5)}" fill="url(#gr)"/>`;
  for (let i = 0; i < 14; i++) {
    const x = r() * w, y = h * (0.42 + r() * 0.12), s = h * (0.1 + r() * 0.12);
    b += `<rect x="${f(x - s * 0.04)}" y="${f(y)}" width="${f(s * 0.08)}" height="${f(s * 0.7)}" fill="#3a2a1a"/>`;
    b += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.6)}" fill="${o.trees[i % o.trees.length]}"/><circle cx="${f(x + s * 0.3)}" cy="${f(y + s * 0.1)}" r="${f(s * 0.45)}" fill="${o.trees[(i + 1) % o.trees.length]}"/>`;
  }
  b += `<path d="M${f(w * 0.46)} ${f(h * 0.62)} C ${f(w * 0.3)} ${f(h * 0.75)}, ${f(w * 0.7)} ${f(h * 0.85)}, ${f(w * 0.5)} ${h} H${f(w * 0.9)} C ${f(w * 0.85)} ${f(h * 0.85)}, ${f(w * 0.6)} ${f(h * 0.75)}, ${f(w * 0.54)} ${f(h * 0.62)}Z" fill="${o.path}"/>`;
  // pergola
  for (const x of [0.28, 0.72]) b += `<rect x="${f(w * x)}" y="${f(h * 0.3)}" width="${f(w * 0.018)}" height="${f(h * 0.4)}" fill="${o.wood}"/>`;
  b += `<rect x="${f(w * 0.26)}" y="${f(h * 0.28)}" width="${f(w * 0.48)}" height="${f(h * 0.03)}" fill="${o.wood}"/>`;
  for (let i = 0; i < 18; i++) {
    const x = w * (0.27 + i * 0.027);
    b += `<circle cx="${f(x)}" cy="${f(h * 0.33)}" r="${f(w * 0.015)}" fill="url(#lg)"/><circle cx="${f(x)}" cy="${f(h * 0.33)}" r="${f(w * 0.0035)}" fill="#fff3d1"/>`;
  }
  for (let i = 0; i < 90; i++) b += `<circle cx="${f(r() * w)}" cy="${f(h * (0.72 + r() * 0.28))}" r="${f(w * (0.004 + r() * 0.006))}" fill="${o.flowers[i % o.flowers.length]}"/>`;
  writeFileSync(new URL(file, OUT), wrap(w, h, o.label, defs, b));
}

function catering(file, w, h, o) {
  const r = rng(o.seed);
  let b = `<rect width="${w}" height="${h}" fill="${o.cloth}"/>`;
  for (let i = 0; i < 4; i++) {
    const cx = w * (0.18 + i * 0.215), cy = h * 0.5;
    b += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * 0.2)}" fill="${o.plate}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * 0.14)}" fill="none" stroke="${o.rim}" stroke-width="3"/>`;
    b += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h * 0.06)}" fill="${o.food[i % o.food.length]}"/>`;
    b += `<rect x="${f(cx - h * 0.27)}" y="${f(cy - h * 0.14)}" width="5" height="${f(h * 0.28)}" fill="${o.rim}"/><rect x="${f(cx + h * 0.25)}" y="${f(cy - h * 0.14)}" width="5" height="${f(h * 0.28)}" fill="${o.rim}"/>`;
    b += `<circle cx="${f(cx + h * 0.22)}" cy="${f(cy - h * 0.3)}" r="${f(h * 0.045)}" fill="#bcd7dd" opacity=".7"/>`;
  }
  b += `<rect x="0" y="${f(h * 0.78)}" width="${w}" height="${f(h * 0.1)}" fill="${o.runner}"/>`;
  for (let i = 0; i < 40; i++) b += `<ellipse cx="${f(r() * w)}" cy="${f(h * (0.05 + r() * 0.18))}" rx="${f(w * 0.02)}" ry="${f(w * 0.008)}" transform="rotate(${f(r() * 180)} ${f(r() * w)} ${f(h * 0.1)})" fill="${o.leaf}" opacity=".85"/>`;
  for (let i = 0; i < 5; i++) b += `<circle cx="${f(w * (0.1 + i * 0.2))}" cy="${f(h * 0.83)}" r="${f(h * 0.03)}" fill="#fff3d1"/><circle cx="${f(w * (0.1 + i * 0.2))}" cy="${f(h * 0.83)}" r="${f(h * 0.07)}" fill="url(#cg)"/>`;
  writeFileSync(new URL(file, OUT), wrap(w, h, o.label, glow('cg', '#ffd58a', 0.6), b));
}

// ---------- scenes ----------
village('hero.svg', 1920, 1080, {
  seed: 3, label: 'Illustrated sunrise over a hillside village with palm trees',
  sky: [[0, '#2a3b55'], [0.45, '#c9805a'], [1, '#f2c27a']], glow: '#ffd9a0', sun: '#fff1cf', sx: 0.68, sy: 0.5,
  hills: ['#6f5a62', '#4a4a47', '#1c3226'], wall: '#f1e3c9', roof: '#b4532f', win: '#ffd27a', leaf: '#142a1e',
});
village('gallery-village.svg', 1200, 900, {
  seed: 9, label: 'Illustrated village at golden hour',
  sky: [[0, '#6c8fb0'], [0.6, '#f2cf9b'], [1, '#f6e0b7']], glow: '#fff0c8', sun: '#fff8e1', sx: 0.3, sy: 0.4,
  hills: ['#8aa17f', '#5f7f5c', '#2f5a42'], wall: '#f6ead3', roof: '#c06a3d', win: '#ffd27a', leaf: '#1d3f2b',
});

room('room-single.svg', 1200, 900, {
  label: 'Illustrated single student room with a bed and a window', wall: '#efe3cf', wall2: '#e4d3b8', floor: '#b88c5f', floor2: '#8f6a43',
  view: [[0, '#9cc3d9'], [1, '#e9f1e2']], hill: '#6f9a72', frame: '#fbf7f0', curtain: '#c98f2e', rug: '#a65e43',
  head: '#6b4a2f', bed: '#f4efe6', blanket: '#2d5a45', beds: [[0.1, 0.34]], lamp: 0.52, wx: 0.62, ww: 0.26,
});
room('room-sharing.svg', 1200, 900, {
  label: 'Illustrated shared student room with two beds', wall: '#e8efe6', wall2: '#d7e2d4', floor: '#b79a76', floor2: '#8f7552',
  view: [[0, '#a8d0e0'], [1, '#f0f4e6']], hill: '#7aa57a', frame: '#fbf7f0', curtain: '#6b8e7a', rug: '#b4532f',
  head: '#55432f', bed: '#f4efe6', blanket: '#c98f2e', beds: [[0.05, 0.26], [0.36, 0.26]], lamp: 0.32, wx: 0.7, ww: 0.22,
});
room('room-premium.svg', 1200, 900, {
  label: 'Illustrated premium en-suite room with a large bed and armchair', wall: '#f4ead8', wall2: '#e6d6ba', floor: '#a97c52', floor2: '#7d5a38',
  view: [[0, '#f2b98a'], [0.5, '#f7d9a8'], [1, '#d8e3c9']], hill: '#5d8a62', frame: '#fffaf0', curtain: '#b4532f', rug: '#2d5a45',
  head: '#3c2a1b', bed: '#fffaf0', blanket: '#b4532f', beds: [[0.07, 0.45]], lamp: 0.6, wx: 0.66, ww: 0.24, chair: '#2d5a45',
});
room('gallery-room.svg', 1200, 900, {
  label: 'Illustrated bright study room', wall: '#f3eddc', wall2: '#e3d8bd', floor: '#c19a6b', floor2: '#97724a',
  view: [[0, '#b7dbe8'], [1, '#f6f0da']], hill: '#86ad7a', frame: '#fffaf0', curtain: '#e2ab4e', rug: '#6b8e7a',
  head: '#5b4631', bed: '#f4efe6', blanket: '#a65e43', beds: [[0.08, 0.32]], lamp: 0.46, wx: 0.6, ww: 0.28,
});

wedding('venue-wedding.svg', 1200, 900, {
  seed: 5, label: 'Illustrated outdoor wedding ceremony with a floral arch', sky: [[0, '#6f7fa8'], [0.55, '#f0b28b'], [1, '#f8dcae']], glow: '#ffe3b5',
  far: '#6d7f67', grass: [[0, '#6f8f5c'], [1, '#4d7345']], aisle: '#f6ead3', chair: '#fbf3e3', arch: '#f6ead3', flowers: ['#f6c9cf', '#fbf3e3', '#e08f7d', '#f3d28b', '#9cc58f'],
});
wedding('promo-wedding.svg', 1200, 800, {
  seed: 12, label: 'Illustrated wedding arch at dusk', sky: [[0, '#3a3f66'], [0.6, '#c9788a'], [1, '#f2b98a']], glow: '#ffd2a0',
  far: '#43506a', grass: [[0, '#41614d'], [1, '#2c4a3a']], aisle: '#f3e6d0', chair: '#f4ead8', arch: '#f3e6d0', flowers: ['#f6c9cf', '#fbf3e3', '#e08f7d', '#f3d28b'],
});
hall('venue-events.svg', 1200, 900, {
  seed: 7, label: 'Illustrated banquet hall with long tables and string lights', bg: [[0, '#2a1d17'], [1, '#4a3322']], floor: [[0, '#6b4a30'], [1, '#3d2a1a']],
  dusk: [[0, '#3a4a7a'], [1, '#e8a77a']], cloth: '#f6ead3', plate: '#fffaf0', candle: '#e2ab4e',
});
garden('venue-gardens.svg', 1200, 900, {
  seed: 21, label: 'Illustrated garden with a pergola and lanterns', sky: [[0, '#8fb4cf'], [1, '#f6e1b4']], grass: [[0, '#7aa05f'], [1, '#4f7c45']],
  trees: ['#3f6f4a', '#2f5a3c', '#5f8a4c'], path: '#e6d3ad', wood: '#6b4a2f', flowers: ['#f6c9cf', '#fbf3e3', '#f3d28b', '#e08f7d'],
});
catering('venue-catering.svg', 1200, 900, {
  seed: 4, label: 'Illustrated dinner table with plates, glasses and candles', cloth: '#f2e6cf', plate: '#fffaf0', rim: '#c9b78f',
  food: ['#b4532f', '#2d5a45', '#c98f2e', '#8a3b2a'], runner: '#2d5a45', leaf: '#3f6f4a',
});
wedding('gallery-wedding.svg', 1200, 900, {
  seed: 33, label: 'Illustrated wedding venue lawn', sky: [[0, '#88a9c7'], [1, '#f6e1b4']], glow: '#fff0c8',
  far: '#7d9a73', grass: [[0, '#7aa05f'], [1, '#5a8450']], aisle: '#f6ead3', chair: '#fffaf0', arch: '#f6ead3', flowers: ['#fbf3e3', '#f3d28b', '#f6c9cf'],
});
hall('gallery-hall.svg', 1200, 900, {
  seed: 15, label: 'Illustrated reception hall at night', bg: [[0, '#1d2b3a'], [1, '#2d3f4f']], floor: [[0, '#4a3a2c'], [1, '#2a2018']],
  dusk: [[0, '#243457'], [1, '#c98f6a']], cloth: '#f4ead8', plate: '#fffaf0', candle: '#e2ab4e',
});
village('promo-early.svg', 1200, 800, {
  seed: 17, label: 'Illustrated campus village at sunrise', sky: [[0, '#4a6a8f'], [0.6, '#f0b98a'], [1, '#f8dcae']], glow: '#ffe3b5', sun: '#fff8e1', sx: 0.75, sy: 0.4,
  hills: ['#7c8f78', '#52725a', '#24493a'], wall: '#f6ead3', roof: '#b4532f', win: '#ffd27a', leaf: '#143024',
});
garden('gallery-garden.svg', 1200, 900, {
  seed: 44, label: 'Illustrated evening garden', sky: [[0, '#4a5a85'], [1, '#e8b085']], grass: [[0, '#4f7a4a'], [1, '#33573a']],
  trees: ['#2f5a3c', '#3f6f4a', '#244a33'], path: '#d9c39a', wood: '#5a3f27', flowers: ['#f6c9cf', '#f3d28b', '#fbf3e3'],
});


function mapPlaceholder(file, w, h) {
  const r = rng(77);
  let b = `<rect width="${w}" height="${h}" fill="#e9e2cf"/>`;
  for (let i = 0; i < 38; i++) {
    const x = r() * w, y = r() * h, bw = 70 + r() * 150, bh = 50 + r() * 110;
    b += `<rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="${f(bh)}" rx="10" fill="${r() > 0.82 ? '#cfe0bd' : '#f5f0e2'}"/>`;
  }
  b += `<path d="M-20 ${h * 0.72} C ${w * 0.25} ${h * 0.55}, ${w * 0.45} ${h * 0.95}, ${w * 0.7} ${h * 0.68} S ${w} ${h * 0.5} ${w + 20} ${h * 0.58}" stroke="#bcd7dd" stroke-width="46" fill="none"/>`;
  const road = (d, wd) => `<path d="${d}" stroke="#fffaf0" stroke-width="${wd}" fill="none" stroke-linecap="round"/>`;
  b += road(`M-20 ${h * 0.3} L${w + 20} ${h * 0.38}`, 26) + road(`M${w * 0.28} -20 L${w * 0.36} ${h + 20}`, 22) + road(`M${w * 0.7} -20 L${w * 0.62} ${h + 20}`, 18) + road(`M-20 ${h * 0.12} L${w + 20} ${h * 0.08}`, 12);
  b += `<ellipse cx="${w * 0.5}" cy="${h * 0.62}" rx="26" ry="9" fill="#14281f" opacity=".25"/><path d="M${w * 0.5} ${h * 0.6} c-34 -48 -52 -72 -52 -100 a52 52 0 1 1 104 0 c0 28 -18 52 -52 100z" fill="#b4532f"/><circle cx="${w * 0.5}" cy="${h * 0.6 - 100}" r="20" fill="#fbf7f0"/>`;
  writeFileSync(new URL(file, OUT), wrap(w, h, 'Illustrated map with a location pin', '', b));
}
mapPlaceholder('map-placeholder.svg', 1200, 900);

// favicon / logo mark
const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#14281f"/><circle cx="32" cy="22" r="8" fill="#e2ab4e"/><path d="M10 46 L32 30 L54 46" fill="none" stroke="#fbf7f0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 46 V54 H46 V46" fill="none" stroke="#fbf7f0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>\n`;
writeFileSync(new URL('favicon.svg', OUT), mark);
console.log('placeholders written');
