import { cleanUrl } from './links';

/** Clipboard HTML larger than this is ignored (plain text is used instead). */
const MAX_HTML = 5 * 1024 * 1024;

const NBSP = String.fromCharCode(0xa0);

const tsvCell = (v: string) => (/[\t\n"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * Copying cells from Google Sheets / Excel puts TSV in text/plain but the hyperlinks only
 * in text/html. When the HTML holds a table with links, rebuild the TSV with each cell's
 * link written after its text (same layout as the xlsx reader), so "An House" hyperlinked
 * to Google Maps keeps its link. Returns null when there is nothing to gain — the caller
 * then lets the normal plain-text paste happen.
 *
 * Safe on untrusted HTML: DOMParser documents are inert (no scripts run, no resources
 * load); only textContent and href attributes are read, and hrefs pass `cleanUrl`
 * (http/https only). Nothing is ever inserted into the page.
 */
export function htmlTableToTsv(html: string): string | null {
  if (!html || html.length > MAX_HTML || !/<table/i.test(html) || !/<a\s/i.test(html)) return null;
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Their text is not cell content (and is never executed here anyway).
  for (const el of Array.from(doc.querySelectorAll('script,style,noscript,template'))) el.remove();
  const table = doc.querySelector('table');
  if (!table) return null;
  let found = false;
  const lines: string[] = [];
  for (const tr of Array.from(table.querySelectorAll('tr'))) {
    const cells: string[] = [];
    for (const td of Array.from(tr.querySelectorAll('td,th'))) {
      // <br> inside a cell is a line break in the sheet.
      for (const br of Array.from(td.querySelectorAll('br'))) br.replaceWith('\n');
      const text = (td.textContent ?? '').replaceAll(NBSP, ' ').trim();
      const urls = Array.from(td.querySelectorAll('a[href]'))
        .map((a) => cleanUrl(a.getAttribute('href') ?? ''))
        .filter((u): u is string => !!u && !text.includes(u));
      if (urls.length) found = true;
      const value = [text, ...new Set(urls)].filter(Boolean).join('\n');
      const span = Math.min(Number(td.getAttribute('colspan')) || 1, 50);
      cells.push(tsvCell(value), ...Array<string>(span - 1).fill(''));
    }
    lines.push(cells.join('\t'));
  }
  return found ? lines.join('\n') : null;
}
