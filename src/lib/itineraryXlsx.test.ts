import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { planTable } from './import/pipeline';
import { tableToRows } from './import/rows';
import { parseSource } from './import/sources';
import { addActivity, addBooking, createTrip } from '../store/tripOps';
import type { Trip } from '../types/trip';
import { ITINERARY_HEADER, itineraryRows } from './itineraryReport';
import { itineraryXlsx, itineraryXlsxName } from './itineraryXlsx';

function trip(): Trip {
  let t = createTrip({ name: 'Đà Lạt', startDate: '2027-01-15', endDate: '2027-01-16' });
  t = addActivity(t, t.days[1]!.id, {
    title: 'Cà phê Tùng',
    category: 'food',
    startTime: '09:00',
    place: { name: 'Cà phê Tùng', lat: 11.94, lng: 108.44, address: 'Đà Lạt' },
    plannedCost: 50000,
    status: 'planned',
    note: 'ngồi view đồi',
  } as never);
  t = addBooking(t, {
    type: 'bus',
    title: 'Phương Trang chiều đi',
    start: '2027-01-15T00:32',
    cost: 640000,
    place: { name: 'Phương Trang', lat: 10.8, lng: 106.6, address: '66 Hoàng Văn Thụ' },
  });
  t = addBooking(t, {
    type: 'hotel',
    title: 'Meek House ĐL',
    start: '2027-01-15T14:00',
    end: '2027-01-18T12:00',
    code: 'MH1',
    place: { name: 'Meek Home', lat: 11.938, lng: 108.459, address: '44 Khe Sanh' },
  });
  return t;
}

const dec = new TextDecoder();
const sheetXml = (bytes: Uint8Array) => dec.decode(unzipSync(bytes)['xl/worksheets/sheet1.xml']!);
const rowXml = (xml: string, n: number) =>
  xml.match(new RegExp(`<row r="${n}"[^>]*>([\\s\\S]*?)</row>`))?.[1] ?? '';
/** The style index (s="…") of every cell in a row. */
const styles = (xml: string, n: number) =>
  [...rowXml(xml, n).matchAll(/<c r="[A-Z]+\d+" s="(\d+)"/g)].map((m) => Number(m[1]));

describe('itinerary Excel file (issue #94)', () => {
  it('TC-001: one row per screen row after the header; each day gets its own colour (4 colours, cycling)', () => {
    const t = trip();
    const xml = sheetXml(itineraryXlsx(t));
    const rows = itineraryRows(t);
    expect(xml.match(/<row r="\d+"/g)).toHaveLength(rows.length + 1);
    // Day 1 rows: style 2 (colour 1); day 2 rows: style 3 (colour 2).
    expect(styles(xml, 2).every((s) => s === 2)).toBe(true);
    expect(styles(xml, 2 + rows.filter((r) => r[0] === 1).length).every((s) => s === 3)).toBe(true);
  });

  it('TC-001: the header row is bold and the first row is frozen', () => {
    const xml = sheetXml(itineraryXlsx(trip()));
    expect(styles(xml, 1).every((s) => s === 1)).toBe(true);
    expect(xml).toContain(
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>',
    );
  });

  it('TC-002: UTF-8 XML with Vietnamese text', () => {
    const xml = sheetXml(itineraryXlsx(trip()));
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>')).toBe(true);
    expect(xml).toContain('Phương Trang chiều đi');
    expect(xml).toContain('Cà phê Tùng');
  });

  it('TC-003: a title or note starting with = is plain text (inline string), never a formula', () => {
    let t = trip();
    t = addActivity(t, t.days[0]!.id, {
      title: '=HYPERLINK("https://x.y")',
      category: 'other',
      status: 'planned',
      note: '+1 bạn',
    } as never);
    const xml = sheetXml(itineraryXlsx(t));
    expect(xml).not.toContain('<f>');
    expect(xml).toContain(
      '<is><t xml:space="preserve">=HYPERLINK(&quot;https://x.y&quot;)</t></is>',
    );
    expect(xml).toContain('<is><t xml:space="preserve">+1 bạn</t></is>');
  });

  it('TC-004: an empty trip exports the header row only; an empty day keeps its row', () => {
    const empty = {
      ...createTrip({ name: 'x', startDate: '2027-01-15', endDate: '2027-01-15' }),
      days: [],
    };
    expect(sheetXml(itineraryXlsx(empty)).match(/<row r="\d+"/g)).toHaveLength(1);
    const day = createTrip({ name: 'x', startDate: '2027-01-15', endDate: '2027-01-15' });
    expect(sheetXml(itineraryXlsx(day)).match(/<row r="\d+"/g)).toHaveLength(2);
  });

  it('TC-006: a booking outside the plan has no day colour (no day number)', () => {
    let t = trip();
    t = addBooking(t, { type: 'train', title: 'Tàu về', start: '2027-02-01T06:00', cost: 300000 });
    const xml = sheetXml(itineraryXlsx(t));
    const n = itineraryRows(t).length; // last row is the outside booking
    expect(styles(xml, n + 1).every((s) => s === 0)).toBe(true);
  });

  it('TC-007: the file reads back in the importer with the same header and the same rows', () => {
    const t = trip();
    const parsed = parseSource({
      kind: 'file',
      name: itineraryXlsxName(t),
      bytes: itineraryXlsx(t),
    });
    expect(parsed.kind).toBe('table');
    if (parsed.kind !== 'table') return;
    const rows = parsed.sheets[0]!.rows;
    expect(rows[0]).toEqual(ITINERARY_HEADER);
    expect(rows.slice(1).map((r) => r[5])).toEqual(itineraryRows(t).map((r) => String(r[5])));
    expect(rows.some((r) => r.includes('Phương Trang chiều đi'))).toBe(true);
  });

  it('a one-day trip read back: the day column ("Ngày 1") is not taken for "paid" (PR #96 review)', () => {
    let t = createTrip({ name: 'Một ngày', startDate: '2027-01-15', endDate: '2027-01-15' });
    for (const title of ['A', 'B', 'C'])
      t = addActivity(t, t.days[0]!.id, {
        title,
        category: 'food',
        status: 'planned',
        plannedCost: 100000,
      } as never);
    const parsed = parseSource({ kind: 'file', name: 'x.xlsx', bytes: itineraryXlsx(t) });
    if (parsed.kind !== 'table') throw new Error('not a table');
    expect(parsed.sheets[0]!.rows[1]![0]).toBe('Ngày 1');
    const plan = planTable(parsed.sheets[0]!.rows, 2027);
    expect(plan.mapping).not.toContain('paid');
    const rows = tableToRows(plan.rows, plan.mapping, { hasHeader: true, year: 2027 });
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => !r.paid)).toBe(true);
  });

  it('an empty day reads back as no activity (PR #96 review)', () => {
    const t = createTrip({ name: 'Trống', startDate: '2027-01-15', endDate: '2027-01-15' });
    const parsed = parseSource({ kind: 'file', name: 'x.xlsx', bytes: itineraryXlsx(t) });
    if (parsed.kind !== 'table') throw new Error('not a table');
    const plan = planTable(parsed.sheets[0]!.rows, 2027);
    expect(tableToRows(plan.rows, plan.mapping, { hasHeader: true, year: 2027 })).toEqual([]);
  });

  it('TC-003: <, &, quotes and a leading - or @ are stored as plain, escaped text', () => {
    let t = trip();
    t = addActivity(t, t.days[0]!.id, {
      title: 'A < B & C - 1 @x',
      category: 'other',
      status: 'planned',
    } as never);
    const xml = sheetXml(itineraryXlsx(t));
    expect(xml).toContain('<is><t xml:space="preserve">A &lt; B &amp; C - 1 @x</t></is>');
    expect(xml).not.toContain('<f>');
  });

  it('drops what XML 1.0 forbids: lone surrogates and U+FFFE/FFFF; keeps whole emoji (PR #96 review)', () => {
    let t = trip();
    t = addActivity(t, t.days[0]!.id, {
      title: 'Cắt\uD83D dở\uFFFE\uFFFF xong 😀',
      category: 'other',
      status: 'planned',
    } as never);
    const xml = sheetXml(itineraryXlsx(t));
    expect(xml).toContain('<t xml:space="preserve">Cắt dở xong 😀</t>');
    expect(xml).not.toMatch(/[\uFFFE\uFFFF]/);
  });

  it('file name is the trip name, ascii, .xlsx', () => {
    expect(itineraryXlsxName(trip())).toBe('da-lat-lich-trinh.xlsx');
  });
});
