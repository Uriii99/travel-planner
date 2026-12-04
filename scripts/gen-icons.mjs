/**
 * Generates the PWA icons (public/icons/icon-192.png, icon-512.png, maskable variants):
 * the "Sổ Tay Kế Hoạch" brand mark — a ring-bound notebook with a tick and an amber
 * bookmark ribbon on the brand-teal tile. SAME geometry as src/components/BrandMark.tsx
 * (48-unit grid) — change both together. No native deps: shapes are rasterised here with
 * 4×4 supersampling and PNG-encoded by hand (RGBA, filter 0). Run: node scripts/gen-icons.mjs
 *
 * Maskable: the tile fills the whole square (the OS applies its own mask); the mark already
 * sits inside the 40%-radius safe zone (farthest point ≈ 0.36 of the size from the centre).
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

// Colours = the @theme tokens in src/index.css (+ Tailwind amber-400).
const BRAND_600 = [0x15, 0x5e, 0x75];
const BRAND_200 = [0xb0, 0xda, 0xe4];
const WHITE = [255, 255, 255];
const AMBER_400 = [0xfb, 0xbf, 0x24];

/** Inside a rounded rectangle (x, y, w, h, r) — all in 48-unit coordinates. */
function inRoundRect(px, py, x, y, w, h, r) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const dx = Math.max(x + r - px, 0, px - (x + w - r));
  const dy = Math.max(y + r - py, 0, py - (y + h - r));
  return dx * dx + dy * dy <= r * r;
}

/** Distance from point to segment a-b. */
function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function inPolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const RIBBON = [
  [28, 10],
  [32.5, 10],
  [32.5, 18.5],
  [30.25, 16.7],
  [28, 18.5],
];
const TICK = [
  [19.5, 24.5],
  [23, 28],
  [29.5, 21],
];

/** Colour [r, g, b] or null (transparent) at a point of the 48-unit grid. */
function colourAt(x, y, maskable) {
  // Painter's order: tile, notebook, rings, ribbon, tick (as in BrandMark.tsx).
  if (!inRoundRect(x, y, 0, 0, 48, 48, maskable ? 0 : 11)) return null;
  let c = BRAND_600;
  if (inRoundRect(x, y, 14, 10, 21, 28, 3)) c = WHITE;
  for (const ry of [14.8, 20.8, 26.8, 32.8]) {
    if (inRoundRect(x, y, 11, ry, 6, 2.4, 1.2)) c = BRAND_200;
  }
  if (inPolygon(x, y, RIBBON)) c = AMBER_400;
  const dTick = Math.min(
    segDist(x, y, ...TICK[0], ...TICK[1]),
    segDist(x, y, ...TICK[1], ...TICK[2]),
  );
  if (dTick <= 1.5) c = BRAND_600;
  return c;
}

function png(size, maskable) {
  const SS = 4; // 4×4 supersampling per pixel
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let py = 0; py < size; py++) {
    const row = py * (size * 4 + 1);
    raw[row] = 0; // filter: none
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = ((px + (sx + 0.5) / SS) / size) * 48;
          const y = ((py + (sy + 0.5) / SS) / size) * 48;
          const c = colourAt(x, y, maskable);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          a++;
        }
      }
      const i = row + 1 + px * 4;
      raw[i] = a ? Math.round(r / a) : 0;
      raw[i + 1] = a ? Math.round(g / a) : 0;
      raw[i + 2] = a ? Math.round(b / a) : 0;
      raw[i + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // 8-bit, truecolor + alpha (transparent corners on the rounded tile)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  writeFileSync(`public/icons/icon-${size}.png`, png(size, false));
  writeFileSync(`public/icons/maskable-${size}.png`, png(size, true));
}
console.log('icons written');
