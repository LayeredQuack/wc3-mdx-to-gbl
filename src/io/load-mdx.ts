/**
 * Load and sanitize an MDX model.
 *
 * war3-model returns MDX fixed-length string fields (sequence names, node
 * names, texture paths, ...) as the full buffer contents. Warcraft strings are
 * NUL-terminated, so everything after the first '\0' is garbage left over in
 * the file (e.g. "Attack 1\u0000\u0000L...ñl§"). Every string in the parsed
 * model is truncated at its first NUL before any conversion step reads it.
 */

import * as fs from 'fs';
import { parseMDX } from 'war3-model';

export function loadMdx(absPath: string): { model: any; sanitizedStrings: number } {
  const buf = fs.readFileSync(absPath);
  const model = parseMDX(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const sanitizedStrings = truncateStringsAtNul(model);
  return { model, sanitizedStrings };
}

/** Recursively truncates every string property at its first NUL. Returns the number changed. */
export function truncateStringsAtNul(root: unknown): number {
  let changed = 0;
  const seen = new Set<object>();
  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const value = stack.pop();
    if (value === null || typeof value !== 'object') continue;
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) continue;
    if (seen.has(value)) continue;
    seen.add(value);

    const container = value as Record<string, unknown>;
    for (const key of Object.keys(container)) {
      const child = container[key];
      if (typeof child === 'string') {
        const nul = child.indexOf('\u0000');
        if (nul >= 0) {
          container[key] = child.substring(0, nul);
          changed++;
        }
      } else if (child !== null && typeof child === 'object') {
        stack.push(child);
      }
    }
  }
  return changed;
}
