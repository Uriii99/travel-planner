import { IMPORT_LIMITS, type SourceResult } from '../types';
import { readDocx } from './docx';
import { decodeText, readDelimited, readJson, readPasted, readPlainText } from './text';
import { extensionOf } from './formats';
import { readXlsx } from './xlsx';
import { ImportError } from './zip';

export { ImportError };
export { ACCEPTED_EXTENSIONS, extensionOf } from './formats';

export type ImportJob =
  { kind: 'text'; text: string } | { kind: 'file'; name: string; bytes: Uint8Array };

/** Formats we deliberately do not read, with what to do instead. */
const UNSUPPORTED: Record<string, string> = {
  xls: 'File .xls đời cũ — mở bằng Excel và lưu lại thành .xlsx hoặc .csv.',
  doc: 'File .doc đời cũ — mở bằng Word và lưu lại thành .docx.',
  pdf: 'Chưa hỗ trợ PDF — copy nội dung rồi dán vào ô "Dán nội dung".',
  heic: 'Ảnh HEIC chưa đọc được — chụp màn hình hoặc đổi sang JPG/PNG.',
  jpg: 'Đọc chữ từ ảnh (OCR) sẽ có ở bước tiếp theo.',
  jpeg: 'Đọc chữ từ ảnh (OCR) sẽ có ở bước tiếp theo.',
  png: 'Đọc chữ từ ảnh (OCR) sẽ có ở bước tiếp theo.',
  webp: 'Đọc chữ từ ảnh (OCR) sẽ có ở bước tiếp theo.',
};

/** One import job → raw content. Throws ImportError with a Vietnamese message. */
export function parseSource(job: ImportJob): SourceResult {
  if (job.kind === 'text') {
    if (job.text.length > IMPORT_LIMITS.fileBytes)
      throw new ImportError('Nội dung quá dài (tối đa 5 MB).');
    return readPasted(job.text.normalize('NFC'));
  }
  const ext = extensionOf(job.name);
  if (UNSUPPORTED[ext]) throw new ImportError(UNSUPPORTED[ext]!);
  if (job.bytes.length > IMPORT_LIMITS.fileBytes)
    throw new ImportError('File quá lớn (tối đa 5 MB).');
  switch (ext) {
    case 'xlsx':
    case 'xlsm':
      return readXlsx(job.bytes);
    case 'docx':
      return readDocx(job.bytes);
    case 'csv':
      return readDelimited(decodeText(job.bytes));
    case 'tsv':
      return readDelimited(decodeText(job.bytes), '\t');
    case 'json':
      return readJson(decodeText(job.bytes));
    case 'txt':
    case 'md':
    case 'markdown':
      return readPlainText(decodeText(job.bytes));
    default:
      throw new ImportError(
        'Định dạng chưa hỗ trợ — dùng .xlsx, .csv, .docx, .txt, .md hoặc .json.',
      );
  }
}
