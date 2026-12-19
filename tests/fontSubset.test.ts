import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pruneNotoSansScCss } from '../vite.config';

describe('pruneNotoSansScCss', () => {
  const sourceCss = readFileSync(
    path.resolve(import.meta.dirname, '../node_modules/@fontsource-variable/noto-sans-sc/index.css'),
    'utf8',
  );
  const prunedCss = pruneNotoSansScCss(sourceCss);

  it('keeps the English latin slice intact and drops non-ZH/EN named language slices', () => {
    expect(prunedCss).toContain('noto-sans-sc-latin-wght-normal.woff2');
    expect(prunedCss).not.toContain('noto-sans-sc-cyrillic-wght-normal.woff2');
    expect(prunedCss).not.toContain('noto-sans-sc-vietnamese-wght-normal.woff2');
    expect(prunedCss).not.toContain('noto-sans-sc-latin-ext-wght-normal.woff2');
  });

  it('drops purely non-CJK numbered slices such as emoji and symbol blocks', () => {
    expect(prunedCss).not.toContain('noto-sans-sc-4-wght-normal.woff2');
    expect(prunedCss).not.toContain('noto-sans-sc-87-wght-normal.woff2');
    expect(prunedCss).not.toContain('noto-sans-sc-90-wght-normal.woff2');
    expect(prunedCss).not.toContain('noto-sans-sc-99-wght-normal.woff2');
  });

  it('retains Chinese Hanzi slices and strips non-ZH scripts so other languages fall back to system fonts', () => {
    expect(prunedCss).toContain('noto-sans-sc-119-wght-normal.woff2');
    expect(prunedCss).toContain('U+4E00');
    expect(prunedCss).toContain('U+4E2D');
    // Japanese Hiragana/Katakana (U+3040-U+30FF) and Korean Hangul (U+AC00-U+D7AF) are stripped.
    expect(prunedCss).not.toMatch(/U\+30[4-9A-F][0-9A-F]\b/i);
    expect(prunedCss).not.toMatch(/U\+AC[0-9A-F]{2}\b/i);
    // Arabic (U+0600-U+06FF) and Devanagari (U+0900-U+097F) are stripped.
    expect(prunedCss).not.toMatch(/U\+0?6[0-9A-F]{2}\b/i);
    expect(prunedCss).not.toMatch(/U\+0?9[0-7][0-9A-F]\b/i);
  });
});
