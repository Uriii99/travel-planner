/**
 * Generates the PWA icons (public/icons/icon-192.png, icon-512.png, maskable variants)
 * as a teal (brand) rounded square with a white map pin — no native deps, PNG encoded
 * by hand (truecolor, no alpha in IDAT filter-0 scanlines). Run: node scripts/gen-icons.mjs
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

function png(size, maskable) {
  // RGB buffer; blue background with a white pin: circle head + triangle tail.
  const px = new Uint8Array(size * size * 3);
  const cx = size / 2;
  const cy = size * 0.42;
  const headR = size * (maskable ? 0.16 : 0.2);
  const tailTop = cy + headR * 0.5;
  const tailBottom = cy + headR * 2.1;
  const halfAtTail = (y) => headR * 0.75 * (1 - (y - tailTop) / (tailBottom - tailTop));
  const radius = maskable ? 0 : size * 0.18; // maskable fills the whole tile
  const inRounded = (x, y) => {
    if (!radius) return true;
    const r = radius;
    const dx = Math.max(0, Math.max(r - x, x - (size - r)));
    const dy = Math.max(0, Math.max(r - y, y - (size - r)));
    return dx * dx + dy * dy <= r * r;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 3;
      const inside = inRounded(x, y);

      const t = y / size; // brand teal #155e75, slightly lighter towards the bottom
      const base = inside
        ? [21 + Math.round(t * 14), 94 + Math.round(t * 18), 117 + Math.round(t * 18)]
        : [0, 0, 0];
      // white pin
      const dHead = Math.hypot(x - cx, y - cy);
      const inHead = dHead <= headR;
      const inTail = y >= tailTop && y <= tailBottom && Math.abs(x - cx) <= halfAtTail(y);
      const inHole = dHead <= headR * 0.42;
      if (inside && (inHead || inTail) && !inHole) {
        px[i] = 255;
        px[i + 1] = 255;
        px[i + 2] = 255;
      } else {
        px[i] = base[0];
        px[i + 1] = base[1];
        px[i + 2] = base[2];
      }
    }
  }
  // scanlines with filter byte 0
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    Buffer.from(px.buffer, y * size * 3, size * 3).copy(raw, y * (size * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // 8-bit, truecolor RGB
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
