import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * GĐ 8 UI-1 (docs/ui_ux_design.md, section 2): the colour tokens in src/index.css keep WCAG AA for the
 * pairs the app actually renders — text ≥ 4.5:1, form-control borders / icons ≥ 3:1. Reads
 * the real @theme values, so a later palette tweak that drops below AA fails here.
 */
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const token = (name: string): string => {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`token --color-${name} not found`);
  return m[1]!;
};

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

const WHITE = '#ffffff';
const SLATE_100 = '#f1f5f9';

describe('colour tokens keep WCAG AA (GĐ 8 UI-1)', () => {
  it('secondary text (slate-500) reads ≥ 4.5:1 on every light surface', () => {
    const text = token('slate-500');
    for (const surface of [
      WHITE,
      SLATE_100,
      token('paper'),
      token('brand-50'),
      token('sage-50'),
      token('accent-50'),
    ]) {
      expect(contrast(text, surface), `slate-500 on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('form-control borders (field) are ≥ 3:1 on white and on the paper', () => {
    expect(contrast(token('field'), WHITE)).toBeGreaterThanOrEqual(3);
    expect(contrast(token('field'), token('paper'))).toBeGreaterThanOrEqual(3);
  });

  it('white text on solid fills (buttons, hero, status, day markers) is ≥ 4.5:1', () => {
    for (const fill of ['brand-700', 'sage-600', 'day-1', 'day-2', 'day-3', 'day-4']) {
      expect(contrast(WHITE, token(fill)), fill).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('day-coloured number on white (skipped dot / marker) is ≥ 4.5:1 — no opacity fade', () => {
    for (const day of ['day-1', 'day-2', 'day-3', 'day-4'])
      expect(contrast(token(day), WHITE), day).toBeGreaterThanOrEqual(4.5);
    // The old look (white on a 60 % faded day-1 fill over paper) failed — keep it out.
    expect(css).not.toMatch(/\.mk-skipped\s*\{[^}]*opacity/);
  });

  it('dark ink on the aqua primary (buttons, FAB, active pills) is ≥ 4.5:1', () => {
    // Aqua Splash (#85CED1) is a light fill — white text fails on it, so the primary
    // carries brand-900 ink instead (phase-8 palette revision). Guard the pair here.
    for (const fill of ['brand-400', 'brand-500', 'brand-100'])
      expect(contrast(token('brand-900'), token(fill)), fill).toBeGreaterThanOrEqual(4.5);
  });

  it('the active day tab (brand-400 fill) carries brand-900 / brand-800 ink ≥ 4.5:1 (review UI-4)', () => {
    for (const ink of ['brand-900', 'brand-800'])
      expect(contrast(token(ink), token('brand-400')), ink).toBeGreaterThanOrEqual(4.5);
  });

  it('focus ring / today dot / selected border (brand-700) is ≥ 3:1 on white and on the aqua fill', () => {
    expect(contrast(token('brand-700'), WHITE)).toBeGreaterThanOrEqual(3);
    expect(contrast(token('brand-700'), token('brand-400'))).toBeGreaterThanOrEqual(3);
  });

  it('no faded brand-500 focus ring left in the app (≈ 1.3:1 on white — review UI-4)', () => {
    const dir = new URL('../', import.meta.url);
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.includes('.test.'),
    );
    expect(files.length).toBeGreaterThan(20);
    for (const f of files)
      expect(readFileSync(new URL(f.replace(/\\/g, '/'), dir), 'utf8'), f).not.toContain(
        'ring-brand-500/40',
      );
  });

  it('the selected map marker halo follows the brand token (no old raw rgb)', () => {
    expect(css).toMatch(/\.mk-sel\s*\{[^}]*var\(--color-brand-700\)/);
    expect(css).not.toContain('rgb(21 94 117');
  });

  it('dark ink on the amber "now" fills (today CTA, next stop, hero) is ≥ 4.5:1', () => {
    for (const fill of ['accent-400', 'accent-500'])
      expect(contrast(token('accent-950'), token(fill)), fill).toBeGreaterThanOrEqual(4.5);
  });

  it('brand links on light surfaces are ≥ 4.5:1', () => {
    for (const surface of [WHITE, token('paper'), token('brand-100')])
      expect(contrast(token('brand-700'), surface), surface).toBeGreaterThanOrEqual(4.5);
  });
});

describe('motion tokens and reduced motion (review PR #47)', () => {
  it('reduced motion stops animations — except spinners, which would look frozen', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('*:not(.animate-spin)');
    expect(block).not.toMatch(/^\s*\*,\s*$/m); // no bare `*` selector left in it
  });

  it('no token silently replaces a Tailwind utility or generates nothing', () => {
    expect(css).not.toMatch(/--ease-out:/); // would override Tailwind's ease-out
    expect(css).not.toMatch(/--duration-[a-z]+:/); // v4 has no duration namespace
    expect(css).toMatch(/--ease-brand:/);
    expect(css).toMatch(/--motion-fast:\s*120ms/);
  });
});

describe('form controls use the field border (F25, review PR #47)', () => {
  it('import preview cells and the Hôm nay note are not on slate-200 any more', () => {
    for (const file of ['../features/import/PreviewTable.tsx', '../features/today/TodayView.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).toContain('border-field');
    }
    const preview = readFileSync(
      new URL('../features/import/PreviewTable.tsx', import.meta.url),
      'utf8',
    );
    expect(preview).not.toMatch(/const cell = '[^']*border-slate-200/);
  });
});

/** sRGB hex → CIE Lab (D65), for "do two colours look different" (ΔE76). */
const lab = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const xyz = [
    (0.4124 * r! + 0.3576 * g! + 0.1805 * b!) / 0.95047,
    0.2126 * r! + 0.7152 * g! + 0.0722 * b!,
    (0.0193 * r! + 0.1192 * g! + 0.9505 * b!) / 1.08883,
  ].map((t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116));
  return [116 * xyz[1]! - 16, 500 * (xyz[0]! - xyz[1]!), 200 * (xyz[1]! - xyz[2]!)];
};
const deltaE = (a: string, b: string) => {
  const [x, y] = [lab(a), lab(b)];
  return Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!);
};

describe('expense category colours', () => {
  const CATS = ['food', 'transport', 'stay', 'ticket', 'shopping', 'other'];

  it('every pair of bar fills looks different (ΔE ≥ 25) — shopping was the same grey as other', () => {
    for (const [i, a] of CATS.entries())
      for (const b of CATS.slice(i + 1)) {
        const d = deltaE(token(`cat-${a}-fill`), token(`cat-${b}-fill`));
        expect(d, `${a} vs ${b}`).toBeGreaterThanOrEqual(25);
      }
  });

  // Ink is text on white (≥ 4.5:1) and the icon on its /15 icon-box tint (non-text, ≥ 3:1).
  it('category ink is ≥ 4.5:1 on white and its icon ≥ 3:1 on its own /15 tint', () => {
    const tint = (hex: string) =>
      '#' +
      [1, 3, 5]
        .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.15 + 255 * 0.85))
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('');
    for (const c of CATS.filter((x) => x !== 'other')) {
      const ink = token(`cat-${c}`);
      expect(contrast(ink, WHITE), `${c} on white`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ink, tint(ink)), `${c} on its tint`).toBeGreaterThanOrEqual(3);
    }
  });
});
