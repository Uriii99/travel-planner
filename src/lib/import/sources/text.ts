import Papa from 'papaparse';
import { IMPORT_LIMITS, type SourceResult } from '../types';
import { ImportError } from './zip';

/**
 * Bytes → text. UTF-8 (BOM or not) first; UTF-16 when it has a BOM (Excel "Unicode
 * text"); otherwise invalid UTF-8 falls back to windows-1258, the code page of older
 * Vietnamese Excel CSV exports. Always returned in NFC: windows-1258 writes tone marks as
 * separate combining characters ("Nội" = N ô ̣ i), and the parsers expect composed text.
 */
export function decodeText(b: Uint8Array): string {
  return decodeRaw(b).normalize('NFC');
}

function decodeRaw(b: Uint8Array): string {
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf)
    return new TextDecoder('utf-8').decode(b.subarray(3));
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    return new TextDecoder('windows-1258').decode(b);
  }
}

/** Delimited text (CSV, TSV, ";"-separated) → one table. Quotes and in-cell newlines handled. */
export function readDelimited(text: string, delimiter?: string): SourceResult {
  const res = Papa.parse<string[]>(text, {
    delimiter: delimiter ?? '',
    delimitersToGuess: [',', '\t', ';', '|'],
    skipEmptyLines: 'greedy',
    preview: IMPORT_LIMITS.rows + 1,
  });
  const rows = res.data.map((r) => r.map((c) => String(c ?? '')));
  if (!rows.length) throw new ImportError('File không có dữ liệu.');
  // A single column is not a table: treat it as lines of text.
  if (Math.max(...rows.map((r) => r.length)) < 2)
    return { kind: 'lines', lines: rows.map((r) => r[0] ?? '') };
  return { kind: 'table', sheets: [{ name: 'Bảng', rows }] };
}

const isSeparatorRow = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
const splitMdRow = (l: string) =>
  l
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.replace(/\\\|/g, '|').trim());

/** The largest Markdown pipe table in the text, or null. */
export function markdownTable(text: string): string[][] | null {
  const lines = text.split(/\r?\n/);
  let best: string[][] | null = null;
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i]!.includes('|') || !isSeparatorRow(lines[i + 1]!)) continue;
    const rows = [splitMdRow(lines[i]!)];
    let j = i + 2;
    for (; j < lines.length && lines[j]!.includes('|') && lines[j]!.trim(); j++)
      rows.push(splitMdRow(lines[j]!));
    if (!best || rows.length > best.length) best = rows;
    i = j - 1;
  }
  return best && best.length >= 2 ? best : null;
}

const toLines = (text: string): SourceResult => ({
  kind: 'lines',
  lines: text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, IMPORT_LIMITS.rows * 4),
});

/**
 * Pasted text: a block copied from Google Sheets / Excel arrives as TSV (cells split by
 * tabs) → table; a Markdown table → table; anything else → lines.
 */
export function readPasted(text: string): SourceResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) throw new ImportError('Chưa có nội dung để nhập.');
  const tabbed = lines.filter((l) => l.includes('\t')).length;
  if (tabbed >= Math.max(1, lines.length * 0.6)) return readDelimited(text, '\t');
  const md = markdownTable(text);
  if (md) return { kind: 'table', sheets: [{ name: 'Bảng', rows: md }] };
  return toLines(text);
}

/** .txt / .md file: Markdown table when present, else lines. */
export function readPlainText(text: string): SourceResult {
  const md = markdownTable(text);
  if (md) return { kind: 'table', sheets: [{ name: 'Bảng', rows: md }] };
  if (!text.trim()) throw new ImportError('File không có nội dung.');
  return toLines(text);
}

const scalar = (v: unknown): string =>
  v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);

/**
 * .json: the app's own trip backup → tripJson (restored by importTripJson, GĐ4);
 * an array of objects → table (keys = header, in first-seen order); an array of arrays
 * → table.
 */
export function readJson(text: string): SourceResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError('File JSON không hợp lệ.');
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const o = data as Record<string, unknown>;
    if (Array.isArray(o.days) && typeof o.startDate === 'string') return { kind: 'tripJson', text };
    const list = Object.values(o).find(Array.isArray);
    if (list) data = list;
  }
  if (!Array.isArray(data) || data.length === 0)
    throw new ImportError('JSON cần là danh sách hoạt động hoặc file sao lưu chuyến đi.');
  const items = data.slice(0, IMPORT_LIMITS.rows);
  if (items.every(Array.isArray))
    return {
      kind: 'table',
      sheets: [{ name: 'JSON', rows: items.map((r: unknown[]) => r.map(scalar)) }],
    };
  const keys: string[] = [];
  for (const it of items)
    if (it && typeof it === 'object')
      for (const k of Object.keys(it)) if (!keys.includes(k)) keys.push(k);
  if (!keys.length) throw new ImportError('JSON không có trường nào để nhập.');
  const rows = items.map((it) => keys.map((k) => scalar((it as Record<string, unknown>)?.[k])));
  return { kind: 'table', sheets: [{ name: 'JSON', rows: [keys, ...rows] }] };
}
