import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readDocx } from './sources/docx';
import { ImportError, parseSource } from './sources/index';
import { decodeText, markdownTable, readJson, readPasted } from './sources/text';
import { formatKind, readXlsx } from './sources/xlsx';
import { readZipEntries } from './sources/zip';

// ---------- fixtures built in memory (no binary files in the repo) ----------

const W = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function xlsx(opts: { date1904?: boolean; hiddenFirst?: boolean } = {}): Uint8Array {
  const sheets = opts.hiddenFirst
    ? `<sheet name="Ẩn" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Lịch trình" sheetId="2" r:id="rId2"/>`
    : `<sheet name="Lịch trình" sheetId="1" r:id="rId2"/>`;
  return zipSync({
    'xl/workbook.xml': strToU8(
      `<workbook ${W} ${R}><workbookPr${opts.date1904 ? ' date1904="1"' : ''}/><sheets>${sheets}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`,
    ),
    'xl/sharedStrings.xml': strToU8(
      `<sst ${W}><si><t>Ngày</t></si><si><t>Giờ</t></si><si><t>Hoạt động</t></si>
       <si><r><t>Ăn </t></r><r><t>sáng</t></r><rPh><t>PHONETIC</t></rPh></si>
       <si><t>Chi phí</t></si><si><t>Bà Nà &amp; Cầu Vàng</t></si></sst>`,
    ),
    // xf 0 general, xf 1 = built-in 14 (date), xf 2 = custom hh:mm (time)
    'xl/styles.xml': strToU8(
      `<styleSheet ${W}><numFmts><numFmt numFmtId="164" formatCode="hh:mm"/></numFmts>
       <cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet ${W}><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>bí mật</t></is></c></row></sheetData></worksheet>`,
    ),
    'xl/worksheets/sheet2.xml': strToU8(
      `<worksheet ${W}><sheetData>
        <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>4</v></c></row>
        <row r="2"><c r="A2" s="1"><v>${opts.date1904 ? 44629 : 46091}</v></c><c r="B2" s="2"><v>0.3125</v></c><c r="C2" t="s"><v>3</v></c><c r="D2"><v>50000</v></c></row>
        <row r="4"><c r="C4" t="s"><v>5</v></c><c r="D4" t="str"><f>B2*2</f><v>800k</v></c></row>
      </sheetData></worksheet>`,
    ),
  });
}

function docx(body: string): Uint8Array {
  return zipSync({
    'word/document.xml': strToU8(
      `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
    ),
  });
}
const p = (text: string) => `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const tc = (text: string) => `<w:tc>${p(text)}</w:tc>`;
const tr = (...cells: string[]) => `<w:tr>${cells.map(tc).join('')}</w:tr>`;

// ---------- tests ----------

describe('xlsx reader', () => {
  it('shared/rich/inline strings, date & time formats, formulas, blank rows', () => {
    const r = readXlsx(xlsx());
    expect(r.kind).toBe('table');
    if (r.kind !== 'table') return;
    expect(r.sheets.map((s) => s.name)).toEqual(['Lịch trình']);
    expect(r.sheets[0]!.rows).toEqual([
      ['Ngày', 'Giờ', 'Hoạt động', 'Chi phí'],
      ['2026-03-10', '07:30', 'Ăn sáng', '50000'], // rich text joined, phonetic run dropped
      [],
      ['', '', 'Bà Nà & Cầu Vàng', '800k'], // entity decoded, formula's cached value
    ]);
  });

  it('1904 date system (Excel for Mac) and hidden sheets skipped', () => {
    const r = readXlsx(xlsx({ date1904: true, hiddenFirst: true }));
    if (r.kind !== 'table') throw new Error('table expected');
    expect(r.sheets.map((s) => s.name)).toEqual(['Lịch trình']);
    expect(r.sheets[0]!.rows[1]![0]).toBe('2026-03-10');
  });

  it('format codes', () => {
    expect(formatKind('dd/mm/yyyy')).toBe('date');
    expect(formatKind('hh:mm')).toBe('time');
    expect(formatKind('[$-vi-VN]d mmmm yyyy h:mm')).toBe('datetime');
    expect(formatKind('#,##0 "đ"')).toBeNull();
    expect(formatKind('"Ngày" 0')).toBeNull(); // quoted text is not a date code
  });

  it('end to end: xlsx → rows', () => {
    const r = parseSource({ kind: 'file', name: 'lich-trinh.xlsx', bytes: xlsx() });
    expect(r.kind).toBe('table');
  });
});

describe('docx reader', () => {
  it('reads the table (rows × cells), not the paragraphs', () => {
    const r = readDocx(
      docx(
        p('Lịch trình Huế') +
          `<w:tbl>${tr('Ngày', 'Giờ', 'Hoạt động')}${tr('10/3', '8h', 'Đại Nội')}${tr('', '14h', 'Lăng Tự Đức')}</w:tbl>`,
      ),
    );
    expect(r).toEqual({
      kind: 'table',
      sheets: [
        {
          name: 'Bảng 1',
          rows: [
            ['Ngày', 'Giờ', 'Hoạt động'],
            ['10/3', '8h', 'Đại Nội'],
            ['', '14h', 'Lăng Tự Đức'],
          ],
        },
      ],
    });
  });

  it('merged cells keep the grid: gridSpan, gridBefore, vMerge (review PR #13)', () => {
    const cell = (text: string, pr = '') =>
      `<w:tc>${pr ? `<w:tcPr>${pr}</w:tcPr>` : ''}${p(text)}</w:tc>`;
    const row = (cells: string, trPr = '') =>
      `<w:tr>${trPr ? `<w:trPr>${trPr}</w:trPr>` : ''}${cells}</w:tr>`;
    const r = readDocx(
      docx(
        '<w:tbl>' +
          row(cell('Ngày') + cell('Giờ') + cell('Hoạt động') + cell('Chi phí')) +
          row(
            cell('10/3', '<w:vMerge w:val="restart"/>') + cell('8h') + cell('Phở') + cell('50k'),
          ) +
          // continues "10/3"; one cell spans Giờ + Hoạt động
          row(
            cell('', '<w:vMerge/>') +
              cell('Cả buổi chiều tự do', '<w:gridSpan w:val="2"/>') +
              cell('0'),
          ) +
          // the row starts one grid column in (no day cell at all)
          row(cell('9h') + cell('Lăng') + cell('150k'), '<w:gridBefore w:val="1"/>') +
          '</w:tbl>',
      ),
    );
    expect(r.kind === 'table' && r.sheets[0]!.rows).toEqual([
      ['Ngày', 'Giờ', 'Hoạt động', 'Chi phí'],
      ['10/3', '8h', 'Phở', '50k'],
      ['10/3', 'Cả buổi chiều tự do', '', '0'],
      ['', '9h', 'Lăng', '150k'],
    ]);
  });

  it('no table: paragraphs as lines; tabs/breaks kept; deleted text and field codes dropped', () => {
    const r = readDocx(
      docx(
        p('Ngày 1') +
          `<w:p><w:r><w:t>8h</w:t></w:r><w:r><w:tab/><w:t>Phở</w:t><w:br/><w:t>dòng 2</w:t></w:r>` +
          `<w:del><w:r><w:delText>XOÁ</w:delText></w:r></w:del><w:r><w:instrText>HYPERLINK</w:instrText></w:r></w:p>`,
      ),
    );
    expect(r).toEqual({ kind: 'lines', lines: ['Ngày 1', '8h\tPhở', 'dòng 2'] });
  });

  it('XXE: external entities are never resolved', () => {
    const evil = zipSync({
      'word/document.xml': strToU8(
        `<?xml version="1.0"?><!DOCTYPE d [<!ENTITY x SYSTEM "file:///etc/passwd">]><w:document xmlns:w="w"><w:body>${p('an toàn &x;')}</w:body></w:document>`,
      ),
    });
    const r = readDocx(evil);
    // The undeclared-in-practice reference stays inert text (or vanishes) — the file is
    // never read: no fetch/fs access exists in the parser at all.
    if (r.kind !== 'lines') throw new Error('lines expected');
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]!.startsWith('an toàn')).toBe(true);
    expect(r.lines[0]).not.toMatch(/root:|\/bin\//);
  });
});

describe('zip safety', () => {
  it('stops once inflated bytes exceed the cap (zip bomb), whatever the headers claim', () => {
    const bomb = zipSync({ 'word/document.xml': new Uint8Array(200_000) }); // zeros: tiny zip
    expect(bomb.length).toBeLessThan(2000);
    expect(() => readZipEntries(bomb, () => true, 100_000)).toThrow(ImportError);
    expect(readZipEntries(bomb, () => true, 300_000).get('word/document.xml')).toHaveLength(
      200_000,
    );
  });

  it('only wanted entries are inflated', () => {
    const z = zipSync({ 'a.xml': strToU8('a'), 'huge.bin': new Uint8Array(500_000) });
    const out = readZipEntries(z, (n) => n === 'a.xml', 1000);
    expect([...out.keys()]).toEqual(['a.xml']);
  });

  it('not a zip / corrupt → clear errors', () => {
    expect(() => readXlsx(strToU8('hello'))).toThrow(/không đúng định dạng/);
    const z = zipSync({ 'word/document.xml': strToU8('<a>') });
    expect(() => readDocx(z)).toThrow();
  });
});

describe('text sources', () => {
  it('UTF-8 BOM, UTF-16LE and windows-1258 (decomposed → NFC)', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...strToU8('Hà Nội')]))).toBe('Hà Nội');
    const u16 = new Uint8Array([0xff, 0xfe, 0x48, 0, 0xe0, 0]); // "Hà"
    expect(decodeText(u16)).toBe('Hà');
    // windows-1258: H à N ô <combining dot below> i
    const cp = new Uint8Array([0x48, 0xe0, 0x20, 0x4e, 0xf4, 0xf2, 0x69]);
    expect(decodeText(cp)).toBe('Hà Nội');
  });

  it('pasted Google Sheets block (TSV) → table, cells with quotes/newlines', () => {
    const r = readPasted('Ngày\tGiờ\tHoạt động\n10/3\t8h\t"Ăn sáng\nphở"\n11/3\t9h\tChùa');
    expect(r).toEqual({
      kind: 'table',
      sheets: [
        {
          name: 'Bảng',
          rows: [
            ['Ngày', 'Giờ', 'Hoạt động'],
            ['10/3', '8h', 'Ăn sáng\nphở'],
            ['11/3', '9h', 'Chùa'],
          ],
        },
      ],
    });
  });

  it('pasted prose → lines; markdown table → table', () => {
    expect(readPasted('Ngày 1\n8h Phở\n\n10h Chùa').kind).toBe('lines');
    expect(markdownTable('| Ngày | Hoạt động |\n|---|---|\n| 10/3 | Phở \\| bún |')).toEqual([
      ['Ngày', 'Hoạt động'],
      ['10/3', 'Phở | bún'],
    ]);
  });

  it('CSV file with ";" delimiter (Excel VN locale)', () => {
    const r = parseSource({
      kind: 'file',
      name: 'a.csv',
      bytes: strToU8('Ngày;Hoạt động;Chi phí\n10/3;Phở;"50.000"\n'),
    });
    expect(r).toEqual({
      kind: 'table',
      sheets: [
        {
          name: 'Bảng',
          rows: [
            ['Ngày', 'Hoạt động', 'Chi phí'],
            ['10/3', 'Phở', '50.000'],
          ],
        },
      ],
    });
  });

  it('JSON: trip backup, list of objects, list of arrays', () => {
    expect(readJson(JSON.stringify({ startDate: '2026-01-01', days: [] })).kind).toBe('tripJson');
    expect(readJson('[{"ngày":"10/3","hoạt động":"Phở"},{"ngày":"11/3","giờ":"8h"}]')).toEqual({
      kind: 'table',
      sheets: [
        {
          name: 'JSON',
          rows: [
            ['ngày', 'hoạt động', 'giờ'],
            ['10/3', 'Phở', ''],
            ['11/3', '', '8h'],
          ],
        },
      ],
    });
    expect(() => readJson('{"a":1}')).toThrow(ImportError);
    expect(() => readJson('nope')).toThrow(ImportError);
  });
});

describe('parseSource guards', () => {
  it.each([
    ['plan.xls', /\.xlsx/],
    ['plan.doc', /\.docx/],
    ['plan.pdf', /PDF/],
    ['anh.heic', /Google Lens/],
    ['anh.jpg', /Google Lens/],
    ['anh.PNG', /Google Lens/],
    ['anh.webp', /Google Lens/],
    ['plan.exe', /chưa hỗ trợ/],
  ])('%s → helpful message', (name, msg) => {
    expect(() => parseSource({ kind: 'file', name, bytes: new Uint8Array(4) })).toThrow(msg);
  });

  it('size cap before reading', () => {
    expect(() =>
      parseSource({ kind: 'file', name: 'a.csv', bytes: new Uint8Array(5 * 1024 * 1024 + 1) }),
    ).toThrow(/5 MB/);
  });
});
