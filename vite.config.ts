import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

type CodeRange = readonly [start: number, end: number];

// Allowed Unicode blocks for bundled Chinese slices (English uses the dedicated latin slice).
const ZH_UNICODE_RANGES: readonly CodeRange[] = [
  [0x3000, 0x303f], // CJK Symbols and Punctuation
  [0x3400, 0x4dbf], // CJK Unified Ideographs Extension A
  [0x4e00, 0x9fff], // CJK Unified Ideographs
  [0xf900, 0xfaff], // CJK Compatibility Ideographs
  [0xff01, 0xff60], // Fullwidth Chinese Punctuation & Forms
];

const NOTO_SC_VARIABLE_CSS = /@fontsource-variable[\\/]noto-sans-sc[\\/](?:index|wght)\.css(?:$|\?)/;

function parseUnicodeRangeToken(token: string): CodeRange | null {
  const cleaned = token.trim().replace(/^U\+/i, '');
  const rangeMatch = /^([0-9a-f]+)-([0-9a-f]+)$/i.exec(cleaned);
  if (rangeMatch) {
    return [Number.parseInt(rangeMatch[1], 16), Number.parseInt(rangeMatch[2], 16)];
  }
  const singleMatch = /^([0-9a-f]+)$/i.exec(cleaned);
  if (singleMatch) {
    const value = Number.parseInt(singleMatch[1], 16);
    return [value, value];
  }
  return null;
}

function formatCodeRange([start, end]: CodeRange): string {
  const a = start.toString(16).toUpperCase();
  return start === end ? `U+${a}` : `U+${a}-${end.toString(16).toUpperCase()}`;
}

function intersectWithZhRanges(unicodeRangeValue: string): string[] {
  const kept: string[] = [];
  for (const token of unicodeRangeValue.split(',')) {
    const parsed = parseUnicodeRangeToken(token);
    if (!parsed) continue;
    for (const [lo, hi] of ZH_UNICODE_RANGES) {
      const start = Math.max(parsed[0], lo);
      const end = Math.min(parsed[1], hi);
      if (start <= end) {
        kept.push(formatCodeRange([start, end]));
      }
    }
  }
  return kept;
}

/** Keep only English (latin) and Chinese (CJK/punctuation) font-faces so other scripts fall back to system fonts. */
export function pruneNotoSansScCss(css: string): string {
  const facePattern = /(?:\/\*[^*]*\*\/\s*)?@font-face\s*\{[\s\S]*?\}/g;
  const keptBlocks: string[] = [];

  for (const match of css.matchAll(facePattern)) {
    const block = match[0];
    if (/noto-sans-sc-latin-wght-normal\.woff2/.test(block)) {
      keptBlocks.push(block);
      continue;
    }
    if (/noto-sans-sc-(?:cyrillic|vietnamese|latin-ext)-wght-normal\.woff2/.test(block)) {
      continue;
    }

    const rangeMatch = /unicode-range:\s*([^;]+);/.exec(block);
    if (!rangeMatch) continue;

    const zhRanges = intersectWithZhRanges(rangeMatch[1]);
    if (zhRanges.length === 0) continue;

    keptBlocks.push(block.replace(rangeMatch[0], `unicode-range: ${zhRanges.join(',')};`));
  }

  return `${keptBlocks.join('\n\n')}\n`;
}

function notoSansScZhEnOnlyPlugin(): Plugin {
  return {
    name: 'noto-sans-sc-zh-en-only',
    enforce: 'pre',
    transform(code, id) {
      if (!NOTO_SC_VARIABLE_CSS.test(id)) return null;
      return { code: pruneNotoSansScCss(code), map: null };
    },
  };
}

export default defineConfig({
  plugins: [react(), notoSansScZhEnOnlyPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
});
