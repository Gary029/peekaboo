// Where the match data and the private extracts are.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const DATA_DIR = resolve(process.env.STL_DATA_DIR ?? '../stl-hackathon-2026-grid-starter');
/** Extracts contain licensed data, so by default they live beside the data, outside this repository. */
export const DERIVED_DIR = resolve(process.env.PEEKABOO_DERIVED_DIR ?? resolve(DATA_DIR, '../derived'));

export function readCsv(path: string): Record<string, string>[] {
  if (!existsSync(path)) throw new Error(`Not found: ${path}. Set STL_DATA_DIR to the match data folder.`);
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c; else if (text[i + 1] === '"') {
        cell += c;
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      rows.at(-1)!.push(cell);
      cell = '';
    } else if (c === '\n') {
      rows.at(-1)!.push(cell);
      cell = '';
      rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  if (cell) rows.at(-1)!.push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 0);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
