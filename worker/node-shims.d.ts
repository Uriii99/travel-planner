// Minimal typings for the Node builtins the test utilities use (vitest runs in Node).
// Kept small on purpose instead of pulling in all of @types/node, which clashes with
// the workerd types used by the worker itself.
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: string): string;
  export function readdirSync(path: string): string[];
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
}
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): {
      get(...params: unknown[]): unknown;
      all(...params: unknown[]): unknown[];
      run(...params: unknown[]): { changes: number | bigint };
    };
  }
}
interface ImportMeta {
  dirname: string;
}
