import { excelSerialToDate } from '../dates';
import { excelFractionToTime } from '../times';
import { IMPORT_LIMITS, type SourceResult } from '../types';
import { cleanUrl } from '../links';
import { attr, walkXml } from './xml';
import { ImportError, readZipEntries, utf8 } from './zip';

type DateKind = 'date' | 'time' | 'datetime' | null;

/** Built-in number formats that are dates/times (ECMA-376 §18.8.30). */
const BUILTIN: Record<number, DateKind> = {
  14: 'date',
  15: 'date',
  16: 'date',
  17: 'date',
  22: 'datetime',
  18: 'time',
  19: 'time',
  20: 'time',
  21: 'time',
  45: 'time',
  46: 'time',
  47: 'time',
  27: 'date',
  28: 'date',
  29: 'date',
  30: 'date',
  31: 'date',
  34: 'date',
  35: 'date',
  36: 'date',
  50: 'date',
  51: 'date',
  52: 'date',
  53: 'date',
  54: 'date',
  55: 'date',
  56: 'date',
  57: 'date',
  58: 'date',
  32: 'time',
  33: 'time',
};

/** Classify a custom format code: quoted text and [colour]/[$-…] blocks don't count. */
export function formatKind(code: string): DateKind {
  const f = code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '').toLowerCase();
  const hasTime = /[hs]/.test(f);
  // "m" is minutes next to h/s, months otherwise.
  const hasDate = /[dy]/.test(f) || (/m/.test(f) && !hasTime);
  if (hasDate && hasTime) return 'datetime';
  if (hasDate) return 'date';
  if (hasTime) return 'time';
  return null;
}

const colIndex = (ref: string) => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '').toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/**
 * Read an .xlsx (Excel, Google Sheets "Download → .xlsx") into string tables, one per
 * visible sheet. Shared/inline strings resolved; date- and time-formatted numbers turned
 * into "YYYY-MM-DD" / "HH:MM" / "YYYY-MM-DD HH:MM" (1900 and 1904 date systems). Formulas
 * use their cached value. Only the XML parts needed are inflated (zip-bomb cap).
 */
export function readXlsx(bytes: Uint8Array): SourceResult {
  const entries = readZipEntries(
    bytes,
    (n) =>
      n === 'xl/workbook.xml' ||
      n === 'xl/_rels/workbook.xml.rels' ||
      n === 'xl/sharedStrings.xml' ||
      n === 'xl/styles.xml' ||
      /^xl\/worksheets\/[^/]+\.xml$/.test(n) ||
      // Per-sheet relationships: where each <hyperlink r:id> points.
      /^xl\/worksheets\/_rels\/[^/]+\.xml\.rels$/.test(n),
  );
  const workbook = entries.get('xl/workbook.xml');
  if (!workbook) throw new ImportError('Không đọc được file Excel (thiếu workbook).');

  // Sheets in tab order (hidden ones skipped) + the 1904 date system flag.
  const sheets: { name: string; rid: string }[] = [];
  let date1904 = false;
  walkXml(utf8(workbook), {
    open(name, attrs) {
      if (name === 'workbookPr') {
        const v = attr(attrs(), 'date1904');
        date1904 = v === '1' || v === 'true';
      }
      if (name === 'sheet') {
        const a = attrs();
        if (attr(a, 'state') === 'hidden' || attr(a, 'state') === 'veryHidden') return;
        sheets.push({
          name: attr(a, 'name') ?? `Sheet ${sheets.length + 1}`,
          rid: attr(a, 'id') ?? '',
        });
      }
    },
  });

  const targets = new Map<string, string>();
  const rels = entries.get('xl/_rels/workbook.xml.rels');
  if (rels)
    walkXml(utf8(rels), {
      open(name, attrs) {
        if (name !== 'Relationship') return;
        const a = attrs();
        const target = (a.Target ?? '').replace(/^\/?(xl\/)?/, '');
        if (a.Id) targets.set(a.Id, `xl/${target}`);
      },
    });

  const strings = readSharedStrings(entries.get('xl/sharedStrings.xml'));
  const styleKinds = readStyleKinds(entries.get('xl/styles.xml'));

  const out: { name: string; rows: string[][] }[] = [];
  sheets.slice(0, IMPORT_LIMITS.sheets).forEach((s, i) => {
    const path = targets.get(s.rid) ?? `xl/worksheets/sheet${i + 1}.xml`;
    const xml = entries.get(path);
    if (!xml) return;
    const relsPath = path.replace(/^(.*\/)([^/]+)$/, '$1_rels/$2.rels');
    const links = readExternalTargets(entries.get(relsPath));
    const rows = readSheet(utf8(xml), strings, styleKinds, date1904, links);
    if (rows.length) out.push({ name: s.name, rows });
  });
  if (!out.length) throw new ImportError('File Excel không có dữ liệu.');
  return { kind: 'table', sheets: out };
}

function readSharedStrings(bytes: Uint8Array | undefined): string[] {
  if (!bytes) return [];
  const out: string[] = [];
  let cur: string[] | null = null;
  let inT = false;
  let skip = 0; // <rPh> phonetic runs are not cell text
  walkXml(utf8(bytes), {
    open(name) {
      if (name === 'si') cur = [];
      else if (name === 'rPh') skip++;
      else if (name === 't') inT = true;
    },
    close(name) {
      if (name === 'si' && cur) {
        out.push(cur.join(''));
        cur = null;
      } else if (name === 'rPh') skip--;
      else if (name === 't') inT = false;
    },
    text(t) {
      if (cur && inT && !skip) cur.push(t);
    },
  });
  return out;
}

/** cellXfs index → date kind of its number format. */
function readStyleKinds(bytes: Uint8Array | undefined): DateKind[] {
  if (!bytes) return [];
  const custom = new Map<number, DateKind>();
  const kinds: DateKind[] = [];
  let inCellXfs = false;
  walkXml(utf8(bytes), {
    open(name, attrs) {
      if (name === 'numFmt') {
        const a = attrs();
        custom.set(Number(a.numFmtId), formatKind(a.formatCode ?? ''));
      } else if (name === 'cellXfs') inCellXfs = true;
      else if (name === 'xf' && inCellXfs) {
        const id = Number(attrs().numFmtId ?? 0);
        kinds.push(custom.get(id) ?? BUILTIN[id] ?? null);
      }
    },
    close(name) {
      if (name === 'cellXfs') inCellXfs = false;
    },
  });
  return kinds;
}

/** Relationship id → external URL (hyperlink targets of one sheet). */
function readExternalTargets(bytes: Uint8Array | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!bytes) return out;
  walkXml(utf8(bytes), {
    open(name, attrs) {
      if (name !== 'Relationship') return;
      const a = attrs();
      if (a.Id && a.Target && /hyperlink$/i.test(a.Type ?? '')) out.set(a.Id, a.Target);
    },
  });
  return out;
}

/** =HYPERLINK("https://…"; "label") — the URL argument when it is a string literal. */
const HYPERLINK_F = /^\s*=?\s*HYPERLINK\(\s*"((?:[^"]|"")*)"/i;

function readSheet(
  xml: string,
  strings: string[],
  kinds: DateKind[],
  date1904: boolean,
  relTargets: Map<string, string> = new Map(),
) {
  const rows: string[][] = [];
  let row: string[] | null = null;
  let cell: { col: number; row: number; t: string; s: number } | null = null;
  let value = '';
  let formula = '';
  let inV = false;
  let inT = false;
  let inF = false;
  /** Hidden links: "row,col" → URL, from <hyperlink> and from HYPERLINK() formulas. */
  const cellLinks = new Map<string, string>();
  const hyperlinkRefs: { ref: string; url: string }[] = [];
  const maxRows = IMPORT_LIMITS.rows + 1;

  const convert = (c: { t: string; s: number }, v: string): string => {
    switch (c.t) {
      case 's':
        return strings[Number(v)] ?? '';
      case 'inlineStr':
      case 'str':
        return v;
      case 'b':
        return v === '1' ? 'TRUE' : 'FALSE';
      case 'e':
        return '';
      case 'd':
        return v.slice(0, 16).replace('T', ' ');
    }
    const n = Number(v);
    const kind = kinds[c.s];
    if (v === '' || !Number.isFinite(n)) return v;
    // Plain number: Google Sheets writes "3460000.0" / "2024.0", Excel may use "2.4E6"
    // → an integer is written as one, so every downstream parser sees "3460000".
    if (!kind) return Number.isInteger(n) ? String(n) : v;
    const serial = date1904 ? n + 1462 : n;
    if (kind === 'time') return excelFractionToTime(n) ?? v;
    const date = excelSerialToDate(serial);
    if (!date) return v;
    if (kind === 'date' || Number.isInteger(n)) return date;
    return `${date} ${excelFractionToTime(n)}`;
  };

  const merges: string[] = [];
  walkXml(xml, {
    open(name, attrs) {
      if (name === 'mergeCell') {
        if (merges.length < 5000) merges.push(attrs().ref ?? '');
        return;
      }
      if (name === 'hyperlink') {
        // External link → its relationship target ("location" is a jump inside the file).
        const a = attrs();
        const id = attr(a, 'id');
        const url = id ? relTargets.get(id) : undefined;
        if (url && a.ref && hyperlinkRefs.length < 5000) hyperlinkRefs.push({ ref: a.ref, url });
        return;
      }
      if (rows.length >= maxRows) return;
      if (name === 'row') {
        const r = Number(attrs().r);
        // Keep row positions: blank rows between blocks still separate them.
        while (Number.isFinite(r) && rows.length < r - 1 && rows.length < maxRows) rows.push([]);
        row = [];
      } else if (name === 'c' && row) {
        const a = attrs();
        cell = {
          col: a.r ? colIndex(a.r) : row.length,
          row: rows.length,
          t: a.t ?? 'n',
          s: Number(a.s ?? 0),
        };
        value = '';
        formula = '';
      } else if (name === 'v') inV = true;
      else if (name === 'f') inF = true;
      else if (name === 't') inT = true;
    },
    close(name) {
      if (name === 'v') inV = false;
      else if (name === 't') inT = false;
      else if (name === 'f') inF = false;
      else if (name === 'c' && row && cell) {
        if (cell.col < 200) row[cell.col] = convert(cell, value);
        const f = HYPERLINK_F.exec(formula);
        if (f && cell.col < 200)
          cellLinks.set(`${cell.row},${cell.col}`, f[1]!.replace(/""/g, '"'));
        cell = null;
      } else if (name === 'row' && row) {
        if (rows.length < maxRows) rows.push(Array.from(row, (v) => v ?? ''));
        row = null;
      }
    },
    text(t) {
      if (cell && (inV || (inT && cell.t === 'inlineStr'))) value += t;
      else if (cell && inF && formula.length < 4000) formula += t;
    },
  });
  for (const { ref, url } of hyperlinkRefs) {
    const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/i.exec(ref);
    if (!m) continue;
    const c1 = colIndex(m[1]!);
    const r1 = Number(m[2]) - 1;
    const c2 = m[3] ? colIndex(m[3]) : c1;
    const r2 = m[4] ? Number(m[4]) - 1 : r1;
    if (r2 < r1 || c2 < c1 || (r2 - r1 + 1) * (c2 - c1 + 1) > 2000) continue;
    for (let r = r1; r <= r2; r++)
      for (let c = c1; c <= c2; c++)
        if (!cellLinks.has(`${r},${c}`)) cellLinks.set(`${r},${c}`, url);
  }
  appendLinks(rows, cellLinks);
  fillMerges(rows, merges);
  // Trim trailing empty rows.
  while (rows.length && rows.at(-1)!.every((v) => !v.trim())) rows.pop();
  return rows;
}

/**
 * A hidden link (a place name hyperlinked to Google Maps) is written after the cell text
 * on its own line, so the same URL rules apply as to a link typed into a cell. Only
 * http(s) is kept — "javascript:" and other schemes never reach the table. The visible
 * text stays first, so header detection and column guessing still see "An House".
 */
export function appendLinks(rows: string[][], links: Map<string, string>): void {
  for (const [key, raw] of links) {
    const [r, c] = key.split(',').map(Number) as [number, number];
    const row = rows[r];
    const url = cleanUrl(raw);
    if (!row || !url || c >= 200) continue;
    while (row.length < c) row.push('');
    const text = row[c] ?? '';
    if (text.includes(url) || text.includes(raw.trim())) continue;
    row[c] = text ? `${text}\n${url}` : url;
  }
}

/**
 * Merged cells ("Ngày" spanning a day's rows, "Hạng mục" spanning a group): Excel stores
 * the value only in the top-left cell — copy it into every cell of the range so each
 * row carries it. Ranges are clipped to the rows read; huge ranges (> 20 000 cells,
 * e.g. a decorative banner over the whole sheet) are ignored.
 */
export function fillMerges(rows: string[][], refs: string[]): void {
  for (const ref of refs) {
    const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(ref);
    if (!m) continue;
    const c1 = colIndex(m[1]!);
    const r1 = Number(m[2]) - 1;
    const c2 = colIndex(m[3]!);
    const r2 = Math.min(Number(m[4]) - 1, rows.length - 1);
    if (r1 < 0 || r1 >= rows.length || c2 < c1 || r2 < r1) continue;
    if ((r2 - r1 + 1) * (c2 - c1 + 1) > 20_000 || c2 >= 200) continue;
    const value = rows[r1]![c1] ?? '';
    if (!value) continue;
    for (let r = r1; r <= r2; r++) {
      const row = rows[r]!;
      for (let c = c1; c <= c2; c++) {
        while (row.length < c) row.push('');
        if (!row[c]) row[c] = value;
      }
    }
  }
}
