import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * GĐ 8 UI-1 (docs/ui-ux-plan §3): the colour tokens in src/index.css keep WCAG AA for the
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
    for (const fill of [
      'brand-600',
      'brand-700',
      'tomato-600',
      'sage-600',
      'day-1',
      'day-2',
      'day-3',
      'day-4',
      'day-5',
    ]) {
      expect(contrast(WHITE, token(fill)), fill).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('dark text on the sand FAB is ≥ 4.5:1', () => {
    expect(contrast(token('accent-950'), token('accent-400'))).toBeGreaterThanOrEqual(4.5);
  });
});
