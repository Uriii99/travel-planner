// @vitest-environment jsdom
/**
 * Google Maps links in imported plans: hidden xlsx hyperlinks (<hyperlink r:id> + sheet
 * rels, =HYPERLINK()), a separate link column, links mixed into Vị trí / notes, pasted
 * text and pasted HTML; coordinates read from the URL; unsafe URLs refused.
 * All data is invented.
 */
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { tripSchema } from '../../types/tripSchema';
import { applyImport } from './apply';
import { cleanUrl, isMapsLink, placeFromLink, takeUrls } from './links';
import { htmlTableToTsv } from './paste';
import { buildRows } from './pipeline';
import { parseSource } from './sources/index';
import type { ImportRow, SourceResult } from './types';

const W = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink';

const PIN =
  'https://www.google.com/maps/place/Eo+Gi%C3%B3/@13.8,109.2,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d13.8091!4d109.2964';
const VIEW = 'https://www.google.com/maps/@13.7765,109.2236,15z';
const QUERY = 'https://maps.google.com/?q=13.7765,109.2236';
const SHORT = 'https://maps.app.goo.gl/AbCdEf123';

const t = (ref: string, text: string) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;

/** A sheet whose place names are hyperlinks (Excel "Insert link" / Google Sheets chip). */
function hyperlinkedXlsx(): Uint8Array {
  return zipSync({
    'xl/workbook.xml': strToU8(
      `<workbook ${W} ${R}><sheets><sheet name="Lịch trình" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet ${W} ${R}><sheetData>
        <row r="1">${t('A1', 'Ngày')}${t('B1', 'Hoạt động')}${t('C1', 'Vị trí')}${t('D1', 'Ghi chú')}</row>
        <row r="2">${t('A2', '12/04/2026')}${t('B2', 'Ngắm hoàng hôn')}${t('C2', 'Eo Gió')}${t('D2', 'mang áo khoác')}</row>
        <row r="3">${t('A3', '12/04/2026')}${t('B3', 'Ăn tối')}${t('C3', 'Quán Gió Biển')}</row>
        <row r="4">${t('A4', '13/04/2026')}<c r="B4" t="str"><f>HYPERLINK("${QUERY}","Cà phê sáng")</f><v>Cà phê sáng</v></c>${t('C4', 'Quán Nhỏ')}</row>
        <row r="5">${t('A5', '13/04/2026')}${t('B5', 'Bấm vào đây')}${t('C5', 'Chợ đêm')}</row>
      </sheetData>
      <hyperlinks>
        <hyperlink ref="C2" r:id="rLink1"/>
        <hyperlink ref="C3" r:id="rLink2" display="Quán Gió Biển"/>
        <hyperlink ref="C5" r:id="rLink3"/>
        <hyperlink ref="D2" location="'Sheet2'!A1"/>
      </hyperlinks></worksheet>`,
    ),
    'xl/worksheets/_rels/sheet1.xml.rels': strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rLink1" Type="${HL}" Target="${PIN.replace(/&/g, '&amp;')}" TargetMode="External"/>
        <Relationship Id="rLink2" Type="${HL}" Target="${SHORT}" TargetMode="External"/>
        <Relationship Id="rLink3" Type="${HL}" Target="javascript:alert(1)" TargetMode="External"/>
      </Relationships>`,
    ),
  });
}

const rowsFrom = (src: SourceResult) => {
  if (src.kind === 'tripJson') throw new Error('unexpected');
  return buildRows(src, { year: 2026 });
};
const byTitle = (rows: ImportRow[], title: string) => rows.find((r) => r.title === title)!;

describe('cleanUrl — only http(s)', () => {
  it('refuses javascript:, data:, other schemes, credentials and bare words', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com/a',
      'vbscript:msgbox',
      'https://user:pass@evil.example/',
      'https://localhost/x',
      'Eo Gió',
      '',
    ])
      expect(cleanUrl(bad), bad).toBeNull();
  });

  it('keeps http(s), trims trailing punctuation, upgrades Google to https', () => {
    expect(cleanUrl('https://maps.app.goo.gl/AbC).')).toBe('https://maps.app.goo.gl/AbC');
    expect(cleanUrl('http://maps.google.com/?q=1,2')).toBe('https://maps.google.com/?q=1,2');
    expect(cleanUrl('http://khachsan.vn/phong')).toBe('http://khachsan.vn/phong');
  });

  it('recognises every common Google Maps form', () => {
    for (const u of [
      PIN,
      VIEW,
      QUERY,
      SHORT,
      'https://goo.gl/maps/xyz',
      'https://www.google.com.vn/maps/place/X',
    ])
      expect(isMapsLink(u), u).toBe(true);
    expect(isMapsLink('https://goo.gl/abc')).toBe(false); // goo.gl but not /maps
    expect(isMapsLink('https://example.com/maps')).toBe(false);
  });
});

describe('coordinates from the link', () => {
  it('reads !3d!4d, @lat,lng and ?q=lat,lng', () => {
    expect(placeFromLink(PIN, 'Eo Gió')).toMatchObject({
      name: 'Eo Gió',
      lat: 13.8091,
      lng: 109.2964,
      mapsUrl: PIN,
    });
    expect(placeFromLink(VIEW, '')).toMatchObject({ lat: 13.7765, lng: 109.2236 });
    expect(placeFromLink(QUERY, 'Quán')).toMatchObject({ lat: 13.7765, lng: 109.2236 });
  });

  it('the sheet name wins; the URL /place/ name only when the sheet has none', () => {
    expect(placeFromLink(PIN, '')!.name).toBe('Eo Gió');
    expect(placeFromLink(PIN, 'Ghềnh đá')!.name).toBe('Ghềnh đá');
  });

  it('no coordinates: short links, out-of-range values, non-Google hosts', () => {
    expect(placeFromLink(SHORT, 'X')).toBeUndefined();
    expect(placeFromLink('https://www.google.com/maps/@95.1,200.5,15z', 'X')).toBeUndefined();
    expect(placeFromLink('https://maps.google.com/?q=13.7,-181', 'X')).toBeUndefined();
    expect(placeFromLink('https://example.com/maps/@13.7,109.2,15z', 'X')).toBeUndefined();
  });

  it('takeUrls tidies only the separators next to a URL', () => {
    expect(takeUrls(`An House - ${SHORT}`)).toEqual({ urls: [SHORT], rest: 'An House' });
    expect(takeUrls(`Bản đồ: ${SHORT}`).rest).toBe('Bản đồ');
    expect(takeUrls('- tôm nướng\n- hàu').rest).toBe('- tôm nướng\n- hàu');
  });
});

describe('xlsx hidden hyperlinks', () => {
  const src = parseSource({ kind: 'file', name: 'plan.xlsx', bytes: hyperlinkedXlsx() });

  it('the reader writes the hyperlink target after the visible text', () => {
    if (src.kind !== 'table') throw new Error('table expected');
    const rows = src.sheets[0]!.rows;
    expect(rows[1]![2]).toBe(`Eo Gió\n${PIN}`);
    expect(rows[2]![2]).toBe(`Quán Gió Biển\n${SHORT}`);
    expect(rows[3]![1]).toBe(`Cà phê sáng\n${QUERY}`);
    expect(rows[4]![2]).toBe('Chợ đêm'); // javascript: target dropped
    expect(rows[1]![3]).toBe('mang áo khoác'); // internal "location" link ignored
  });

  it('a hyperlinked place with a pin → coordinates + link, clean place name', () => {
    const r = byTitle(rowsFrom(src), 'Ngắm hoàng hôn');
    expect(r).toMatchObject({
      link: PIN,
      place: { name: 'Eo Gió', lat: 13.8091, lng: 109.2964, mapsUrl: PIN },
      note: 'mang áo khoác',
    });
  });

  it('a short maps.app.goo.gl link is kept whole, without coordinates', () => {
    const r = byTitle(rowsFrom(src), 'Ăn tối');
    expect(r).toMatchObject({ link: SHORT, placeText: 'Quán Gió Biển' });
    expect(r.place).toBeUndefined();
  });

  it('=HYPERLINK() on the activity name → link + coordinates, name stays clean', () => {
    const r = byTitle(rowsFrom(src), 'Cà phê sáng');
    expect(r.link).toMatch(/^https:\/\/maps\.google\.com\/\?q=13\.7765,109\.2236$/);
    expect(r.place).toMatchObject({ name: 'Quán Nhỏ', lat: 13.7765, lng: 109.2236 });
  });

  it('a javascript: hyperlink never becomes a link', () => {
    const r = byTitle(rowsFrom(src), 'Bấm vào đây');
    expect(r.link).toBeUndefined();
    expect(r.placeText).toBe('Chợ đêm');
  });

  it('saved activities carry place, coordinates and link, and pass tripSchema', () => {
    const res = applyImport(rowsFrom(src), {
      kind: 'new',
      name: 'Quy Nhơn',
      startDate: '2026-04-12',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(tripSchema.safeParse(res.trip).success).toBe(true);
    const acts = res.trip.days.flatMap((d) => d.activities);
    expect(acts.find((a) => a.title === 'Ngắm hoàng hôn')).toMatchObject({
      link: PIN,
      place: { name: 'Eo Gió', lat: 13.8091, lng: 109.2964, mapsUrl: PIN },
    });
    expect(acts.find((a) => a.title === 'Ăn tối')).toMatchObject({ link: SHORT });
    expect(acts.some((a) => a.link?.startsWith('javascript'))).toBe(false);
  });
});

describe('links typed into cells (CSV / pasted TSV)', () => {
  const tsv = [
    'Ngày\tHoạt động\tVị trí\tGoogle Maps\tGhi chú',
    `12/04/2026\tTắm biển\tBãi Xép\t${VIEW}\t`,
    `12/04/2026\tCafe\tQuán Mộc - ${SHORT}\t\t`,
    `13/04/2026\tChợ\tChợ Lớn\t\tđi sớm, bản đồ ${QUERY}`,
    `13/04/2026\tKhách sạn\tKS Biển\thttps://booking.example/ks ${PIN}\t`,
    `13/04/2026\tLừa\tX\tjavascript:alert(document.cookie)\t`,
  ].join('\n');
  const rows = rowsFrom(parseSource({ kind: 'text', text: tsv }));

  it('a separate "Google Maps" column is the link column', () => {
    expect(byTitle(rows, 'Tắm biển')).toMatchObject({
      link: VIEW,
      place: { name: 'Bãi Xép', lat: 13.7765, lng: 109.2236 },
    });
  });

  it('a link mixed into Vị trí or the note is split out', () => {
    expect(byTitle(rows, 'Cafe')).toMatchObject({ link: SHORT, placeText: 'Quán Mộc' });
    const cho = byTitle(rows, 'Chợ');
    expect(cho.note).toBe('đi sớm, bản đồ');
    expect(cho.place).toMatchObject({ name: 'Chợ Lớn', lat: 13.7765 });
  });

  it('a Google Maps link wins over another link in the same row', () => {
    expect(byTitle(rows, 'Khách sạn').link).toBe(PIN);
  });

  it('javascript: in the link column → no link, a warning', () => {
    const r = byTitle(rows, 'Lừa');
    expect(r.link).toBeUndefined();
    expect(r.warnings).toContain('bad-link');
  });
});

describe('free text with a link on its own line', () => {
  it('the link line belongs to the activity above', () => {
    const rows = rowsFrom(
      parseSource({
        kind: 'text',
        text: `Ngày 1 – 12/4\n8h Ăn sáng bánh xèo\n${SHORT}\n10h Eo Gió\nBản đồ: ${PIN}`,
      }),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ title: 'Ăn sáng bánh xèo', link: SHORT });
    expect(rows[0]!.note).toBeUndefined();
    expect(rows[1]).toMatchObject({ title: 'Eo Gió', link: PIN, place: { lat: 13.8091 } });
  });
});

describe('pasting cells copied from Google Sheets (HTML clipboard)', () => {
  it('keeps hidden cell links as text after the cell value', () => {
    const html = `<google-sheets-html-origin><table><tbody>
      <tr><td>Ngày</td><td>Hoạt động</td><td>Vị trí</td></tr>
      <tr><td>12/04/2026</td><td>Hoàng hôn</td><td><a href="${PIN.replace(/&/g, '&amp;')}">Eo Gió</a></td></tr>
      <tr><td>12/04/2026</td><td>Lừa</td><td><a href="javascript:alert(1)">Bấm</a><script>alert(2)</script></td></tr>
    </tbody></table></google-sheets-html-origin>`;
    const tsv = htmlTableToTsv(html)!;
    expect(tsv).toContain(`12/04/2026\tHoàng hôn\t"Eo Gió\n${PIN}"`);
    expect(tsv).not.toContain('javascript');
    expect(tsv).not.toContain('alert(2)'); // <script> text is a separate node, never a cell link
    const rows = rowsFrom(parseSource({ kind: 'text', text: tsv }));
    expect(byTitle(rows, 'Hoàng hôn')).toMatchObject({
      link: PIN,
      place: { name: 'Eo Gió', lat: 13.8091 },
    });
    expect(byTitle(rows, 'Lừa').link).toBeUndefined();
  });

  it('no links in the HTML → null (plain-text paste goes ahead)', () => {
    expect(htmlTableToTsv('<table><tr><td>a</td></tr></table>')).toBeNull();
    expect(htmlTableToTsv('')).toBeNull();
  });
});
