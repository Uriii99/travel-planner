import { IMPORT_LIMITS, type SourceResult } from '../types';
import { walkXml } from './xml';
import { ImportError, readZipEntries, utf8 } from './zip';

/**
 * Read a .docx: top-level tables (rows × cells of plain text) and the paragraphs outside
 * them. Text only — runs, tabs and line breaks; deleted text (tracked changes) and field
 * codes are dropped. Nothing is turned into HTML.
 * Result: the tables when there is at least one real table (≥ 2 rows × ≥ 2 columns),
 * otherwise the paragraphs as lines.
 */
export function readDocx(bytes: Uint8Array): SourceResult {
  const entries = readZipEntries(bytes, (n) => n === 'word/document.xml');
  const doc = entries.get('word/document.xml');
  if (!doc) throw new ImportError('Không đọc được file Word (thiếu nội dung).');

  const tables: string[][][] = [];
  const paragraphs: string[] = [];
  let tableDepth = 0;
  let rows: string[][] = [];
  let cells: string[] = [];
  let cellParas: string[] = [];
  let para: string[] = [];
  let inT = 0; // only <w:t> holds document text (not w:delText, w:instrText, whitespace)

  walkXml(utf8(doc), {
    open(name) {
      switch (name) {
        case 'tbl':
          tableDepth++;
          if (tableDepth === 1) rows = [];
          break;
        case 'tr':
          if (tableDepth === 1) cells = [];
          break;
        case 'tc':
          if (tableDepth === 1) cellParas = [];
          break;
        case 'p':
          para = [];
          break;
        case 'tab':
          para.push('\t');
          break;
        case 'br':
        case 'cr':
          para.push('\n');
          break;
        case 't':
          inT++;
          break;
      }
    },
    close(name) {
      switch (name) {
        case 'p': {
          const text = para.join('');
          if (tableDepth > 0) cellParas.push(text);
          else if (paragraphs.length < IMPORT_LIMITS.rows * 4) paragraphs.push(...text.split('\n'));
          para = [];
          break;
        }
        case 'tc':
          if (tableDepth === 1) cells.push(cellParas.join('\n').trim());
          break;
        case 'tr':
          if (tableDepth === 1 && rows.length <= IMPORT_LIMITS.rows) rows.push(cells);
          break;
        case 'tbl':
          if (tableDepth === 1) tables.push(rows);
          tableDepth--;
          break;
        case 't':
          inT--;
          break;
      }
    },
    text(t) {
      if (inT > 0) para.push(t);
    },
  });

  const real = tables.filter((t) => t.length >= 2 && Math.max(...t.map((r) => r.length)) >= 2);
  if (real.length)
    return {
      kind: 'table',
      sheets: real.map((rows, i) => ({ name: `Bảng ${i + 1}`, rows })),
    };
  const lines = paragraphs.filter((l) => l.trim());
  if (!lines.length) throw new ImportError('File Word không có nội dung.');
  return { kind: 'lines', lines };
}
