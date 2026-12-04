/**
 * Renders the PWA / iPhone icons from public/icons/brand-mark.svg (the single source of the
 * logo — see src/components/BrandMark.tsx), so the home-screen icon matches the web logo:
 *
 *   icon-192/512.png      rounded tile, transparent corners (manifest purpose "any")
 *   maskable-192/512.png  full-bleed square, mark shrunk into the 40%-radius safe zone
 *                         (Android crops it to a circle / squircle itself)
 *   apple-touch-icon.png  180×180 full-bleed, opaque (iOS ignores the manifest icons, adds
 *                         its own rounded mask and turns transparency black)
 *   brand-glyph.svg       the mark alone (no tile), cropped — the login screen puts it on
 *                         frosted glass over the photo (BrandMark variant="glyph")
 *
 * Uses headless Chrome to rasterise the SVG (dev-time only; no npm dependency).
 * Run: node scripts/gen-icons.mjs   (CHROME=/path/to/chrome to override the default path)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SRC = readFileSync('public/icons/brand-mark.svg', 'utf8');

/** Full-bleed variant: square tile, the mark scaled around the centre. */
function fullBleed(scale) {
  const svg = SRC.replace(/(<rect id="tile"[^>]*?)rx="\d+"/, '$1rx="0"').replace(
    '<g id="mark">',
    `<g id="mark" transform="translate(256 256) scale(${scale}) translate(-256 -256)">`,
  );
  if (svg === SRC) throw new Error('brand-mark.svg: #tile / #mark not found');
  return svg;
}

// Re-encode Chrome's PNG smaller: per-row best filter + deflate level 9 (lossless).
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
const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

function optimisePng(file) {
  const buf = readFileSync(file);
  let pos = 8;
  let ihdr;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') ihdr = Buffer.from(data);
    if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const w = ihdr.readUInt32BE(0);
  const h = ihdr.readUInt32BE(4);
  const bpp = { 2: 3, 6: 4 }[ihdr[9]];
  if (ihdr[8] !== 8 || !bpp || ihdr[12] !== 0) return; // only 8-bit RGB(A), not interlaced
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  // Unfilter into plain scanlines.
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      const v = raw[src + x];
      px[y * stride + x] =
        (f === 0
          ? v
          : f === 1
            ? v + a
            : f === 2
              ? v + b
              : f === 3
                ? v + ((a + b) >> 1)
                : v + paeth(a, b, c)) & 0xff;
    }
  }
  // Re-filter: per row, the filter with the smallest sum of absolute residuals.
  const out = Buffer.alloc(h * (stride + 1));
  const row = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    let best = null;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? px[y * stride + x - bpp] : 0;
        const b = y > 0 ? px[(y - 1) * stride + x] : 0;
        const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
        const v = px[y * stride + x];
        const r =
          (f === 0
            ? v
            : f === 1
              ? v - a
              : f === 2
                ? v - b
                : f === 3
                  ? v - ((a + b) >> 1)
                  : v - paeth(a, b, c)) & 0xff;
        row[x] = r;
        score += r < 128 ? r : 256 - r;
      }
      if (score < bestScore) {
        bestScore = score;
        best = [f, Buffer.from(row)];
      }
    }
    out[y * (stride + 1)] = best[0];
    best[1].copy(out, y * (stride + 1) + 1);
  }
  ihdr[10] = 0;
  ihdr[11] = 0;
  writeFileSync(
    file,
    Buffer.concat([
      buf.subarray(0, 8),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(out, { level: 9, memLevel: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
}

const tmp = mkdtempSync(join(tmpdir(), 'gen-icons-'));
function render(svg, size, out, opaque) {
  const html = join(tmp, `${size}.html`);
  writeFileSync(
    html,
    `<!doctype html><style>html,body{margin:0;background:${opaque ? '#155e75' : 'transparent'}}` +
      `svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--default-background-color=00000000',
      `--window-size=${size},${size}`,
      `--screenshot=${resolve(out)}`,
      pathToFileURL(html).href,
    ],
    { stdio: 'ignore' },
  );
  optimisePng(out);
}

/** The mark without its tile, cropped to the notebook + pencil (no Chrome needed). */
function writeGlyph() {
  const svg = SRC.replace(/\s*<rect id="tile"[^>]*\/>/, '')
    .replace(/\s*<ellipse id="shine"[^>]*\/>/, '')
    .replace('viewBox="0 0 512 512"', 'viewBox="120 86 376 376"')
    .replace(
      /(<svg[^>]*>)/,
      '$1\n  <!-- GENERATED by scripts/gen-icons.mjs from brand-mark.svg — do not edit by hand. -->',
    );
  if (svg.includes('id="tile"') || svg.includes('id="shine"') || !svg.includes('120 86 376 376'))
    throw new Error('brand-mark.svg: could not derive the glyph');
  writeFileSync('public/icons/brand-glyph.svg', svg);
}

try {
  writeGlyph();
  // The farthest point of the mark (pencil eraser) is ~230/512 from the centre; × 0.84 →
  // ~193 px, inside the maskable safe circle (radius 40% = 205 px).
  const maskable = fullBleed(0.84);
  const apple = fullBleed(0.86);
  for (const size of [192, 512]) {
    render(SRC, size, `public/icons/icon-${size}.png`, false);
    render(maskable, size, `public/icons/maskable-${size}.png`, true);
  }
  render(apple, 180, 'public/icons/apple-touch-icon.png', true);
  console.log('icons written');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
