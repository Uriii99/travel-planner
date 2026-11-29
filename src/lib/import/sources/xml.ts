import { Parser } from 'saxen';

/** Element name without its namespace prefix ("w:t" → "t", "x:row" → "row"). */
export const local = (name: string) => name.slice(name.indexOf(':') + 1);

export type XmlHandlers = {
  open?: (name: string, attrs: () => Record<string, string>, selfClosing: boolean) => void;
  close?: (name: string) => void;
  text?: (text: string) => void;
};

/**
 * Streaming XML walk (SAX) — works inside a Web Worker, where DOMParser does not exist.
 * Entities are decoded; names are passed WITHOUT namespace prefix. saxen ignores DTD
 * entity declarations (an external `<!ENTITY … SYSTEM>` reference produces nothing), so
 * there is no XXE surface. Malformed XML throws.
 */
export function walkXml(xml: string, h: XmlHandlers): void {
  const parser = new Parser();
  let error: Error | null = null;
  // saxen emits closeTag for self-closing tags itself (<w:br/> → open + close).
  parser.on('openTag', (name, attrs, _decode, selfClosing) =>
    h.open?.(local(name), attrs, selfClosing),
  );
  parser.on('closeTag', (name) => h.close?.(local(name)));
  parser.on('text', (value, decode) => h.text?.(decode(value)));
  parser.on('cdata', (value) => h.text?.(value));
  parser.on('error', (err) => {
    error ??= err;
  });
  parser.parse(xml);
  if (error) throw error;
}

/** Attribute value regardless of prefix ("r:id" vs "id"). */
export function attr(attrs: Record<string, string>, name: string): string | undefined {
  if (name in attrs) return attrs[name];
  for (const k of Object.keys(attrs)) if (local(k) === name) return attrs[k];
  return undefined;
}
