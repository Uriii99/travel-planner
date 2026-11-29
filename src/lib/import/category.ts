import type { ActivityCategory } from '../../types/trip';
import { fold } from './text';

/** Keyword → category, checked in order (first hit wins). Folded (no diacritics). */
const RULES: [ActivityCategory, RegExp][] = [
  [
    'move',
    /\b(bay|may bay|chuyen bay|san bay|tau|xe khach|xe|bus|grab|taxi|di chuyen|ra ga|ga |flight|airport|train|transfer|check ?out)\b/,
  ],
  ['stay', /\b(khach san|homestay|resort|nha nghi|nhan phong|check ?in|hotel|nghi dem|ngu)\b/],
  [
    'food',
    // Not bare "quan": "tham quan" (sightseeing) contains it. Eateries are "quán <món>".
    /\b(an|an sang|an trua|an toi|bua|quan (an|com|bun|pho|nhau|nuong|lau|cafe|ca phe)|nha hang|cafe|ca phe|cf|bun|pho|com|lau|nuong|banh|che|hai san|breakfast|lunch|dinner|restaurant|food)\b/,
  ],
  ['shopping', /\b(mua|cho|sieu thi|shopping|dac san|qua|mall|market)\b/],
  [
    'sight',
    /\b(tham quan|check-in|chup|bao tang|chua|den|dinh|nui|thac|ho|bien|dao|cong vien|lang|pho co|di tich|dai noi|kinh thanh|hoang thanh|thanh co|thap|nha tho|vinh|museum|temple|beach|park|view|ngam)\b/,
  ],
];

/** Explicit category column values. */
const NAMED: [ActivityCategory, RegExp][] = [
  ['food', /^(an uong|an|am thuc|food|eat)/],
  ['move', /^(di chuyen|van chuyen|xe|transport|move|travel)/],
  ['stay', /^(luu tru|o|nghi|khach san|stay|hotel|accommodation)/],
  ['sight', /^(tham quan|vui choi|giai tri|sight|activity|tour)/],
  ['shopping', /^(mua sam|shopping)/],
  ['other', /^(khac|other)/],
];

export function categoryFromName(raw: string): ActivityCategory | undefined {
  const f = fold(raw);
  if (!f) return undefined;
  return NAMED.find(([, re]) => re.test(f))?.[0];
}

export function guessCategory(...texts: (string | undefined)[]): ActivityCategory {
  const f = ` ${fold(texts.filter(Boolean).join(' '))} `;
  return RULES.find(([, re]) => re.test(f))?.[0] ?? 'other';
}
