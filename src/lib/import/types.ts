import type { ActivityCategory, Place } from '../../types/trip';

/** Hard input limits (ROADMAP GĐ5). Checked before reading and again after parsing. */
export const IMPORT_LIMITS = {
  /** Spreadsheets, documents, text. */
  fileBytes: 5 * 1024 * 1024,
  /** Images (OCR step). */
  imageBytes: 10 * 1024 * 1024,
  /** Total decompressed bytes read out of a .xlsx/.docx (zip-bomb guard). */
  unzippedBytes: 50 * 1024 * 1024,
  /** Rows (activities) per import. */
  rows: 2000,
  /** Sheets read from one workbook. */
  sheets: 20,
  /** Parse timeout in the worker. */
  parseMs: 30_000,
} as const;

/** What a source reader produces — before any interpretation of the content. */
export type SourceResult =
  | { kind: 'table'; sheets: { name: string; rows: string[][] }[] }
  | { kind: 'lines'; lines: string[] }
  /** The app's own JSON backup: handled by importTripJson (GĐ4), not by the row pipeline. */
  | { kind: 'tripJson'; text: string };

/** Fields a table column can be mapped to. */
export type ColumnField =
  'date' | 'time' | 'start' | 'end' | 'title' | 'place' | 'note' | 'cost' | 'category' | 'ignore';

/** column index → field */
export type ColumnMapping = ColumnField[];

export type RowWarning =
  | 'no-date'
  | 'bad-date'
  | 'year-guessed'
  | 'bad-time'
  | 'bad-cost'
  | 'out-of-range'
  | 'duplicate'
  | 'truncated';

/**
 * One imported activity, still loosely typed: a day is either a real date or a 1-based
 * day number ("Ngày 2") resolved later against the target trip.
 */
export type ImportRow = {
  /** Stable id for the preview list. */
  key: string;
  include: boolean;
  date?: string; // YYYY-MM-DD
  dayNumber?: number; // 1-based
  startTime?: string; // HH:MM
  endTime?: string;
  title: string;
  placeText?: string;
  /** Set only when the user picked a real place (coordinates) in the preview. */
  place?: Place;
  note?: string;
  cost?: number;
  category: ActivityCategory;
  warnings: RowWarning[];
};

export const WARNING_TEXT: Record<RowWarning, string> = {
  'no-date': 'Chưa có ngày',
  'bad-date': 'Không hiểu ngày',
  'year-guessed': 'Năm được đoán',
  'bad-time': 'Không hiểu giờ',
  'bad-cost': 'Không hiểu chi phí',
  'out-of-range': 'Ngoài ngày chuyến đi',
  duplicate: 'Trùng hoạt động đã có',
  truncated: 'Nội dung quá dài, đã cắt bớt',
};
