/**
 * Issue #94: the itinerary as an Excel file — the rows of itineraryRows, one colour per day
 * (the app's four day colours, cycling), a bold frozen header. Written by hand as
 * SpreadsheetML inside a zip (fflate). Text cells are inline strings, so nothing is ever
 * read as a formula.
 */
import { strToU8, zipSync } from 'fflate';
import type { Trip } from '../types/trip';
import { safeFilename } from './download';
import { ITINERARY_HEADER, itineraryRows } from './itineraryReport';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const WIDTHS = [9, 12, 11, 11, 22, 28, 24, 22, 30, 12, 15, 28, 40];
// cellXfs: 0 plain, 1 header (bold, grey), 2–5 the four day colours.
const HEADER_STYLE = 1;
const dayStyle = (dayNo: number) => 2 + ((dayNo - 1) % 4);
const rowStyle = (dayNo: string | number) => (typeof dayNo === 'number' ? dayStyle(dayNo) : 0);

/** Escapes a text for XML and drops what XML 1.0 forbids: control characters, U+FFFE/FFFF
 *  and lone surrogate halves (e.g. a cut-off emoji). */
const esc = (s: string) =>
  s
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const colName = (i: number) => String.fromCharCode(65 + i);

function cell(ref: string, value: string | number, style: number): string {
  if (typeof value === 'number') return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  if (value === '') return `<c r="${ref}" s="${style}"/>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
}

function rowXml(n: number, values: (string | number)[], style: number): string {
  const cells = values.map((v, i) => cell(`${colName(i)}${n}`, v, style)).join('');
  return `<row r="${n}">${cells}</row>`;
}

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const STYLES =
  XML_HEAD +
  `<styleSheet xmlns="${NS}">` +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  ['FFE2E8F0', 'FFE6F3F4', 'FFF9E9E5', 'FFF5ECDF', 'FFE3F4EC']
    .map(
      (rgb) =>
        `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`,
    )
    .join('') +
  '</fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="6">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  [3, 4, 5, 6]
    .map(
      (fill) =>
        `<xf numFmtId="0" fontId="0" fillId="${fill}" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`,
    )
    .join('') +
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '</styleSheet>';

/** The Excel file of a trip's itinerary. The file name is the trip name, ASCII, .xlsx. */
export function itineraryXlsx(trip: Trip): Uint8Array {
  const body = itineraryRows(trip);
  const rows = [
    rowXml(1, ITINERARY_HEADER, HEADER_STYLE),
    // The day number is written as "Ngày 1", not 1: a column of only 1s would be read back
    // by the importer as a "paid" checkbox column (PR #96 review).
    ...body.map((r, i) =>
      rowXml(
        i + 2,
        [typeof r[0] === 'number' ? `Ngày ${r[0]}` : r[0]!, ...r.slice(1)],
        rowStyle(r[0]!),
      ),
    ),
  ].join('');
  const sheet =
    XML_HEAD +
    `<worksheet xmlns="${NS}" xmlns:r="${REL}">` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${rows}</sheetData>` +
    '</worksheet>';
  const workbook =
    XML_HEAD +
    `<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews>` +
    '<sheets><sheet name="Lịch trình" sheetId="1" r:id="rId1"/></sheets></workbook>';
  return zipSync({
    '[Content_Types].xml': strToU8(
      XML_HEAD +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        '</Types>',
    ),
    '_rels/.rels': strToU8(
      XML_HEAD +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        `<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>` +
        '</Relationships>',
    ),
    'xl/workbook.xml': strToU8(workbook),
    'xl/_rels/workbook.xml.rels': strToU8(
      XML_HEAD +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        `<Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/>` +
        `<Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/>` +
        '</Relationships>',
    ),
    'xl/styles.xml': strToU8(STYLES),
    'xl/worksheets/sheet1.xml': strToU8(sheet),
  });
}

export const itineraryXlsxName = (trip: Trip) => `${safeFilename(trip.name)}-lich-trinh.xlsx`;
