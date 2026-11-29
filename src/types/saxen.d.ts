/** Minimal typings for `saxen` (the package ships none) — only the API we use. */
declare module 'saxen' {
  export class Parser {
    constructor(options?: { proxy?: boolean });
    on(
      event: 'openTag',
      cb: (
        name: string,
        attrs: () => Record<string, string>,
        decodeEntities: (s: string) => string,
        selfClosing: boolean,
      ) => void,
    ): this;
    on(event: 'closeTag', cb: (name: string, decodeEntities: (s: string) => string) => void): this;
    on(event: 'text', cb: (value: string, decodeEntities: (s: string) => string) => void): this;
    on(event: 'cdata', cb: (value: string) => void): this;
    on(event: 'error', cb: (err: Error) => void): this;
    parse(xml: string): this;
  }
}
