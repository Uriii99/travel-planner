import type { ActivityCategory } from '../../types/trip';
import { fold } from './text';

/**
 * Whole-word matcher over Vietnamese text. JS `\b` only knows ASCII, so a word next to
 * "ă" or "ơ" would never match — use Unicode letter look-arounds instead.
 */
const words = (list: string[]) =>
  new RegExp(`(?<![\\p{L}\\d])(?:${list.join('|')})(?![\\p{L}\\d])`, 'u');

/**
 * Keyword → category on the text AS WRITTEN (lower-case, with diacritics). Diacritics
 * matter: folded, "bảy" = "bay" (flight), "khoai lang" = "lăng" (mausoleum), "An House" =
 * "ăn", "Mua cho X" = "chợ". Order matters too: food first so "tàu hủ" (a dessert) is
 * not a train. First hit wins.
 */
const RULES: [ActivityCategory, RegExp][] = [
  [
    'food',
    words([
      'ăn',
      'ăn sáng',
      'ăn trưa',
      'ăn tối',
      'ăn vặt',
      'bữa',
      'quán ăn',
      'quán cơm',
      'quán nhậu',
      'nhà hàng',
      'cafe',
      'cà phê',
      'coffee',
      'bún',
      'phở',
      'cơm',
      'lẩu',
      'nướng',
      'bánh',
      'chè',
      'hải sản',
      'ốc',
      'tàu hủ',
      'tàu hũ',
      'trà sữa',
      'matcha',
      'xôi',
      'gỏi',
      'nem',
      'kem bơ',
      'bingsu',
      'bakery',
      'highlands',
      'breakfast',
      'lunch',
      'dinner',
      'restaurant',
      'food',
    ]),
  ],
  [
    'move',
    words([
      'máy bay',
      'chuyến bay',
      'sân bay',
      'bay',
      'tàu',
      'tàu hỏa',
      'xe',
      'xe khách',
      'xe máy',
      'xe buýt',
      'bus',
      'grab',
      'taxi',
      'di chuyển',
      'nhà ga',
      'bến xe',
      'metro',
      'xăng',
      'đổ xăng',
      'futa',
      'flight',
      'airport',
      'train',
      'transfer',
    ]),
  ],
  [
    'stay',
    words([
      'khách sạn',
      'ks',
      'homestay',
      'resort',
      'nhà nghỉ',
      'nhận phòng',
      'trả phòng',
      'check ?in',
      'check-in',
      'check ?out',
      'check-out',
      'hotel',
      'inn',
      'nghỉ đêm',
      'ngủ',
    ]),
  ],
  [
    'shopping',
    words([
      'mua',
      'mua sắm',
      'chợ',
      'siêu thị',
      'shopping',
      'đặc sản',
      'quà',
      'mall',
      'market',
      'bách hóa',
      'bách hoá',
      'emart',
      'aeon',
      'kingfood',
      'kingfoods',
    ]),
  ],
  [
    'sight',
    words([
      'tham quan',
      'chụp ảnh',
      'bảo tàng',
      'chùa',
      'đền',
      'dinh',
      'núi',
      'thác',
      'hồ',
      'biển',
      'đảo',
      'công viên',
      'lăng',
      'làng',
      'phố cổ',
      'di tích',
      'đại nội',
      'kinh thành',
      'hoàng thành',
      'thành cổ',
      'tháp',
      'nhà thờ',
      'vịnh',
      'đồi',
      'bức tường',
      'museum',
      'temple',
      'beach',
      'park',
      'view',
      'ngắm',
    ]),
  ],
];

/**
 * For text typed WITHOUT diacritics only ("an sang pho", "tham quan bao tang"): multi-word
 * phrases that cannot be confused once folded. Single folded words are too ambiguous.
 */
const FOLDED_RULES: [ActivityCategory, RegExp][] = [
  ['food', /\b(an sang|an trua|an toi|an vat|nha hang|ca phe|quan an|tra sua|hai san)\b/],
  ['move', /\b(may bay|chuyen bay|san bay|xe khach|xe may|ben xe|nha ga|di chuyen)\b/],
  ['stay', /\b(khach san|nha nghi|nhan phong|tra phong|homestay|resort|hotel)\b/],
  ['shopping', /\b(mua sam|sieu thi|dac san|bach hoa)\b/],
  ['sight', /\b(tham quan|bao tang|cong vien|pho co|di tich|nha tho|chup anh)\b/],
];

/** Explicit category column values. */
// \b after every alternative: "o" (Ở = lưu trú) must not match "other", "an" not "an toàn".
const NAMED: [ActivityCategory, RegExp][] = [
  ['food', /^(an uong|an vat|an|am thuc|quan an|quan cafe|cafe|ca phe|do uong|food|eat|drink)\b/],
  ['move', /^(di chuyen|van chuyen|xe|ve xe|may bay|transport|move|travel|flight)\b/],
  ['stay', /^(luu tru|o|nghi|khach san|homestay|stay|hotel|accommodation)\b/],
  ['sight', /^(tham quan|vui choi|giai tri|check ?in|sight|activity|tour)\b/],
  [
    'shopping',
    /^(mua sam|mua|shopping|qua|gia dung|my pham|quan ao|thoi trang|dien tu|do dien tu)\b/,
  ],
  ['other', /^(khac|other|do dung|chuan bi|misc)\b/],
];

export function categoryFromName(raw: string): ActivityCategory | undefined {
  const f = fold(raw);
  if (!f) return undefined;
  return NAMED.find(([, re]) => re.test(f))?.[0];
}

const VIETNAMESE_MARKS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/** Category guessed from an activity's title/place (URLs ignored: "…dienmayxanh.com" is not "cơm"). */
export function guessCategory(...texts: (string | undefined)[]): ActivityCategory {
  const raw = texts
    .filter(Boolean)
    .join(' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .normalize('NFC')
    .toLowerCase();
  const hit = RULES.find(([, re]) => re.test(raw))?.[0];
  if (hit) return hit;
  if (!VIETNAMESE_MARKS.test(raw)) {
    const f = ` ${fold(raw)} `;
    return FOLDED_RULES.find(([, re]) => re.test(f))?.[0] ?? 'other';
  }
  return 'other';
}
