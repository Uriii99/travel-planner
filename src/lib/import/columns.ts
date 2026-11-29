import { parseVnd } from '../money';
import { categoryFromName } from './category';
import { detectDayOrder, parseDay } from './dates';
import { readPaid } from './payment';
import { fold } from './text';
import { parseTimes } from './times';
import type { ColumnField, ColumnMapping } from './types';

/**
 * Header synonyms, folded (no diacritics). More specific fields first: "giờ bắt đầu"
 * must become `start`, not the generic `time`.
 */
const HEADER_RULES: [ColumnField, RegExp][] = [
  [
    'start',
    /^((gio|thoi gian|ngay gio) )?(bat dau|tu gio|start( time| date)?|from|begin|check ?in)$/,
  ],
  [
    'end',
    /^((gio|thoi gian|ngay gio) )?(ket thuc|den gio|end( time| date)?|to|until|finish|check ?out)$/,
  ],
  ['date', /^(ngay( di| thang)?|date|day|thu( ngay)?|ngay\/thu|thu\/ngay|n)$/],
  ['time', /^(gio|thoi gian|time|khung gio|luc|gio giac|tu - den|tu-den|start ?- ?end|gio di)$/],
  [
    'title',
    /^(hoat dong|lich trinh|noi dung|cong viec|viec|activity|activities|title|ten|ten hoat dong|su kien|chuong trinh|ke hoach|event|plan|lich|hang muc|muc|item|san pham|khoan chi|mo ta chi tieu)$/,
  ],
  [
    'place',
    /^(dia diem|noi|noi den|diem den|dia chi|vi tri|place|location|address|venue|o dau|mua o)$/,
  ],
  [
    'cost',
    /^(chi phi|chi phi du kien|gia|gia tien|gia ve|thanh tien|so tien|don gia|cost|price|tien|du kien|ngan sach|amount|phi|budget|vnd|total cost)$/,
  ],
  ['note', /^(ghi chu|note|notes|mo ta|description|luu y|chi tiet|details|ghi chu them|muc dich)$/],
  ['category', /^(loai|loai hoat dong|category|type|nhom|phan loai|danh muc|the loai|kind)$/],
  ['paid', /^(da thanh toan|da tra|thanh toan roi|paid|da chot|da mua)$/],
  [
    'payment',
    /^(thanh toan bang|hinh thuc thanh toan|phuong thuc( thanh toan)?|payment( method)?|tra bang)$/,
  ],
  ['link', /^(link|links|url|maps|google maps|ban do|lien ket)$/],
];

export function fieldForHeader(header: string): ColumnField | undefined {
  const h = fold(header)
    .replace(/[()*:.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!h) return undefined;
  return HEADER_RULES.find(([, re]) => re.test(h))?.[0];
}

/** A row looks like a header when ≥ 2 of its cells name a known column. */
export function isHeaderRow(row: string[]): boolean {
  return row.filter((c) => fieldForHeader(c)).length >= 2;
}

/**
 * Column mapping for a table. With a header row: by header names (each field used at
 * most once). Without: by content — the column that is mostly dates → date, mostly
 * times → time, mostly money → cost, the longest text → title.
 */
export function guessMapping(rows: string[][], hasHeader: boolean, year: number): ColumnMapping {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const mapping: ColumnMapping = Array.from({ length: width }, () => 'ignore' as ColumnField);
  const used = new Set<ColumnField>();
  const take = (i: number, f: ColumnField) => {
    if (used.has(f) || mapping[i] !== 'ignore') return;
    mapping[i] = f;
    used.add(f);
  };

  if (hasHeader) {
    rows[0]!.forEach((h, i) => {
      const f = fieldForHeader(h);
      if (f) take(i, f);
    });
    // "time" + a separate "end" header means time is really the start.
    if (used.has('time') && used.has('end') && !used.has('start')) {
      mapping[mapping.indexOf('time')] = 'start';
    }
    fillByContent(rows.slice(1), mapping, take);
    if (!used.has('title')) fillTitleByLength(rows.slice(1), mapping, take);
    return mapping;
  }

  const sample = rows.slice(0, 50);
  const share = (i: number, test: (v: string) => boolean) => {
    const vals = sample.map((r) => (r[i] ?? '').trim()).filter(Boolean);
    return vals.length ? vals.filter(test).length / vals.length : 0;
  };
  // Each column is read in its own day order: d/m unless its values prove m/d
  // ("3/25/2026"), so a US-locale CSV date column is still recognised as dates.
  const dayIn = (i: number) => {
    const order = detectDayOrder(sample.map((r) => r[i] ?? ''));
    return (v: string) => {
      const d = parseDay(v, year, false, order);
      return !!d && !('error' in d);
    };
  };
  const isDay = (v: string) => {
    const d = parseDay(v, year);
    return !!d && !('error' in d);
  };
  const isTime = (v: string) => !!parseTimes(v).start && parseTimes(v).rest.length < 3;
  const isMoney = (v: string) => parseVnd(v) !== null && !isDay(v);
  for (let i = 0; i < width; i++) if (share(i, dayIn(i)) >= 0.6) take(i, 'date');
  for (let i = 0; i < width; i++) if (share(i, isTime) >= 0.6) take(i, 'time');
  for (let i = 0; i < width; i++) if (share(i, isMoney) >= 0.6) take(i, 'cost');
  fillByContent(sample, mapping, take);
  fillTitleByLength(sample, mapping, take);
  return mapping;
}

/** Non-empty values of column i in the first 200 data rows. */
const valuesOf = (rows: string[][], i: number) =>
  rows
    .slice(0, 200)
    .map((r) => (r[i] ?? '').trim())
    .filter(Boolean);

/**
 * Unmapped columns recognised by what they hold, whatever their header says
 * ("Hoạt động 2" holding Ở / Di chuyển / Ăn uống is a category column; a column of
 * only TRUE/FALSE next to costs is "paid").
 */
function fillByContent(
  rows: string[][],
  mapping: ColumnMapping,
  take: (i: number, f: ColumnField) => void,
) {
  mapping.forEach((f, i) => {
    if (f !== 'ignore') return;
    const vals = valuesOf(rows, i);
    if (vals.length < 3) return;
    const distinct = new Set(vals.map(fold));
    if (vals.filter((v) => categoryFromName(v)).length / vals.length >= 0.7 && distinct.size <= 12)
      take(i, 'category');
    else if (mapping.includes('cost') && vals.every((v) => readPaid(v) !== undefined))
      take(i, 'paid');
  });
}

/**
 * A cross-tab summary ("Cột 1 | Tháng 1 … Tháng 12 | Năm") holds totals, not
 * activities — the importer says so instead of turning "Bụng bự: 891940" into a plan.
 */
export function isSummaryTable(rows: string[][]): boolean {
  const header = rows.find((r) => r.some((c) => c.trim())) ?? [];
  const months = header.filter((c) =>
    /^(thang|month|t)\s*(0?[1-9]|1[0-2])$|^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*$/.test(
      fold(c),
    ),
  ).length;
  return months >= 6;
}

/** The unmapped column with the longest average text becomes the title; the next, note. */
function fillTitleByLength(
  rows: string[][],
  mapping: ColumnMapping,
  take: (i: number, f: ColumnField) => void,
) {
  const avg = mapping
    .map((f, i) => ({
      i,
      f,
      len: rows.reduce((s, r) => s + (r[i] ?? '').trim().length, 0) / Math.max(1, rows.length),
    }))
    .filter((c) => c.f === 'ignore' && c.len > 0)
    .sort((a, b) => b.len - a.len);
  if (avg[0]) take(avg[0].i, 'title');
  if (avg[1]) take(avg[1].i, 'note');
}

/** Stable key for "remember this mapping for these headers". */
export const headerSignature = (header: string[]): string => header.map((h) => fold(h)).join('|');
