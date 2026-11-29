import type { PaymentMethod } from '../../types/trip';
import { fold } from './text';

/** "Đã thanh toán" cell → true / false / undefined (blank or unreadable). */
export function readPaid(raw: string): boolean | undefined {
  const f = fold(raw);
  if (!f) return undefined;
  if (/^(true|x|v|✓|✔|1|co|roi|da tra|da thanh toan|yes|y|paid|ok|xong)$/.test(f)) return true;
  if (/^(false|0|khong|chua|chua tra|no|n|unpaid)$/.test(f)) return false;
  return undefined;
}

const METHODS: [PaymentMethod, RegExp][] = [
  ['cash', /\b(tien mat|cash|tm)\b/],
  ['transfer', /\b(chuyen khoan|ck|banking|bank|transfer|momo|zalopay|vnpay|qr)\b/],
  ['card', /\b(the|visa|master ?card|card|credit|debit|jcb|amex)\b/],
];

/**
 * Payment method from free text ("Thẻ visa", "Tiền mặt - Thẻ ngân hàng", "chuyển khoản").
 * When several are named, the FIRST one mentioned wins.
 */
export function readPayment(raw: string | undefined): PaymentMethod | undefined {
  const f = fold(raw ?? '');
  if (!f) return undefined;
  let best: { m: PaymentMethod; at: number } | undefined;
  for (const [m, re] of METHODS) {
    const hit = re.exec(f);
    if (hit && (!best || hit.index < best.at)) best = { m, at: hit.index };
  }
  return best?.m;
}
