import { parseVnd } from '../money';
import { parseDay } from './dates';
import { fold } from './text';
import { parseTimes } from './times';
import type { ColumnField, ColumnMapping } from './types';

/**
 * Header synonyms, folded (no diacritics). More specific fields first: "giờ bắt đầu"
 * must become `start`, not the generic `time`.
 */
const HEADER_RULES: [ColumnField, RegExp][] = [
  ['start', /^(gio )?(bat dau|tu gio|start( time)?|from|begin)$/],
  ['end', /^(gio )?(ket thuc|den gio|end( time)?|to|until|finish)$/],
  ['date', /^(ngay( di| thang)?|date|day|thu( ngay)?|ngay\/thu|thu\/ngay|n)$/],
  ['time', /^(gio|thoi gian|time|khung gio|luc|gio giac|tu - den|tu-den)$/],
  [
    'title',
    /^(hoat dong|lich trinh|noi dung|cong viec|viec|activity|activities|title|ten|ten hoat dong|su kien|chuong trinh|ke hoach|event|plan|lich)$/,
  ],
  ['place', /^(dia diem|noi|noi den|diem den|dia chi|place|location|address|venue|o dau)$/],
  [
    'cost',
    /^(chi phi|chi phi du kien|gia|gia ve|cost|price|tien|so tien|du kien|ngan sach|amount|phi|budget|vnd)$/,
  ],
  ['note', /^(ghi chu|note|notes|mo ta|description|luu y|chi tiet|details|ghi chu them)$/],
  ['category', /^(loai|category|type|nhom|phan loai)$/],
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
    if (!used.has('title')) fillTitleByLength(rows.slice(1), mapping, take);
    return mapping;
  }

  const sample = rows.slice(0, 50);
  const share = (i: number, test: (v: string) => boolean) => {
    const vals = sample.map((r) => (r[i] ?? '').trim()).filter(Boolean);
    return vals.length ? vals.filter(test).length / vals.length : 0;
  };
  const isDay = (v: string) => {
    const d = parseDay(v, year);
    return !!d && !('error' in d);
  };
  const isTime = (v: string) => !!parseTimes(v).start && parseTimes(v).rest.length < 3;
  const isMoney = (v: string) => parseVnd(v) !== null && !isDay(v);
  for (let i = 0; i < width; i++) if (share(i, isDay) >= 0.6) take(i, 'date');
  for (let i = 0; i < width; i++) if (share(i, isTime) >= 0.6) take(i, 'time');
  for (let i = 0; i < width; i++) if (share(i, isMoney) >= 0.6) take(i, 'cost');
  fillTitleByLength(sample, mapping, take);
  return mapping;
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
