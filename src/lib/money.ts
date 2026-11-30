const VND = new Intl.NumberFormat('vi-VN');

export function formatVnd(amount: number): string {
  return `${VND.format(Math.round(amount))}đ`;
}

export function formatVndShort(amount: number): string {
  if (Math.round(amount / 1000) >= 1000)
    return `${(Math.round(amount / 100_000) / 10).toString().replace('.', ',')}tr`;
  if (amount >= 1000) return `${Math.round(amount / 1000)}k`;
  return formatVnd(amount);
}

const UNIT_RE = /^(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(k|nghìn|ngàn|tr|triệu|m)(\d*)$/;
/** "2.500" / "1.200.000": dots/commas followed by groups of exactly 3 digits are thousands. */
const GROUPED = /^\d{1,3}([.,]\d{3})+$/;

/**
 * Parse Vietnamese money shorthand: "50k", "1tr2", "1.5tr", "1.200.000", "200000đ".
 * Returns null for anything that would lose integer precision or exceed the schema
 * ceiling (1e12) — a too-big number must become a visible form error, not a silent
 * wrong expense that the server then rejects forever (review phase-3 1.1).
 */
const MAX_VND = 1e12;
const valid = (n: number): number | null => (Number.isSafeInteger(n) && n <= MAX_VND ? n : null);

export function parseVnd(input: string): number | null {
  const s = input
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(vnđ|vnd|đ)$/, '');
  if (!s) return null;
  const m = UNIT_RE.exec(s);
  if (m) {
    const [, num, unit, rest] = m as unknown as [string, string, string, string];
    // "2.500k" is 2.500 thousand (Vietnamese grouping), "1.5tr" / "1,5tr" is a decimal.
    const n = GROUPED.test(num)
      ? parseInt(num.replace(/[.,]/g, ''), 10)
      : parseFloat(num.replace(',', '.'));
    if (unit === 'k' || unit === 'nghìn' || unit === 'ngàn')
      return rest ? null : valid(Math.round(n * 1e3));
    if (rest)
      return /[.,]/.test(num) ? null : valid(Math.round((n + parseFloat(`0.${rest}`)) * 1e6));
    return valid(Math.round(n * 1e6));
  }
  if (/^\d+$/.test(s) || GROUPED.test(s)) return valid(parseInt(s.replace(/[.,]/g, ''), 10));
  return null;
}

/**
 * What a money field's raw text means (MoneyInput): empty → no amount, not invalid;
 * unparseable or above the schema ceiling → invalid. Same parser everywhere.
 */
export function readMoney(raw: string): { amount: number | null; invalid: boolean } {
  if (!raw.trim()) return { amount: null, invalid: false };
  const amount = parseVnd(raw);
  return amount === null ? { amount: null, invalid: true } : { amount, invalid: false };
}
