import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createAppI18n,
  DEFAULT_LOCALE,
  getActiveLocale,
  i18n,
  resolveLocale,
  setAppLocale,
  SUPPORTED_LOCALES,
} from '@/i18n';
import { enUS } from '@/i18n/locales/en-US';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { formatDateTimeWithTz } from '@/utils/dateTime';
import { MENU_GROUPS } from '@/workbench/navigation/systemMenu';

function collectLeafStrings(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (node && typeof node === 'object') {
    return Object.values(node).flatMap(collectLeafStrings);
  }
  return [];
}

describe('i18n infrastructure', () => {
  it('normalizes supported and fallback locale tags', () => {
    expect(SUPPORTED_LOCALES).toContain('en-US');
    expect(resolveLocale('en-US')).toBe('en-US');
    expect(resolveLocale('en_us')).toBe('en-US');
    expect(resolveLocale('en')).toBe('en-US');
    expect(resolveLocale('en-GB')).toBe('en-US');
    expect(resolveLocale('fr-FR')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale('')).toBe(DEFAULT_LOCALE);
    expect(resolveLocale(undefined)).toBe(DEFAULT_LOCALE);
  });

  it('initializes synchronously and resolves typed namespaces and interpolations', () => {
    const instance = createAppI18n('en-US');
    expect(instance.isInitialized).toBe(true);
    expect(instance.language).toBe('en-US');
    expect(instance.t('actions.verifyAndSign')).toBe('Verify & Sign');
    expect(instance.t('eSignDialog.title', { actionLabel: 'Approve' })).toBe(
      'ES Electronic Signature · Approve'
    );
    expect(instance.t('shell:statusBar.methodVersion', { name: 'DNA Purity', version: 3 })).toBe(
      'DNA Purity (v3)'
    );
    expect(instance.t('shell:tabs.closeNamedAriaLabel', { title: 'Tasks' })).toBe('Close Tasks');
  });

  it('maps every system menu group and item key to a non-empty English translation', () => {
    for (const group of MENU_GROUPS) {
      const groupTitle = i18n.t(group.titleKey, { ns: 'shell' });
      expect(groupTitle.length).toBeGreaterThan(0);
      expect(groupTitle).not.toBe(group.titleKey);
      for (const item of group.items) {
        const label = i18n.t(item.labelKey, { ns: 'shell' });
        const title = i18n.t(item.titleKey, { ns: 'shell' });
        expect(label.length).toBeGreaterThan(0);
        expect(label).not.toBe(item.labelKey);
        expect(title.length).toBeGreaterThan(0);
        expect(title).not.toBe(item.titleKey);
      }
    }
  });

  it('keeps en-US resource strings free of Chinese characters and non-empty', () => {
    const strings = collectLeafStrings(enUS);
    expect(strings.length).toBeGreaterThan(40);
    for (const text of strings) {
      expect(text.trim().length).toBeGreaterThan(0);
      expect(text).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('syncs active locale between Zustand store, i18next, and date formatting', async () => {
    await setAppLocale('en-US');
    useWorkbenchStore.getState().setLocale('en-US');
    expect(useWorkbenchStore.getState().locale).toBe('en-US');
    expect(getActiveLocale()).toBe('en-US');
    expect(formatDateTimeWithTz('2026-12-22T08:00:00.000Z', undefined, 'UTC')).toContain('2026');
  });

  it('round-trips multi-namespace JSON <-> CSV and rejects placeholder mismatches', () => {
    const scriptPath = path.resolve(process.cwd(), 'scripts/i18n-csv.mjs');
    const localesSrc = path.resolve(process.cwd(), 'src/i18n/locales');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spectrum-uv-i18n-'));

    try {
      const csvPath = path.join(tmpDir, 'translations.csv');
      const targetLocalesDir = path.join(tmpDir, 'locales');

      // 1. Export real en-US namespaces to CSV
      execFileSync(process.execPath, [scriptPath, 'export', '--locales-dir', localesSrc, '--file', csvPath]);
      const csvContent = fs.readFileSync(csvPath, 'utf8');
      expect(csvContent.startsWith('\uFEFFnamespace,key,en-US')).toBe(true);
      expect(csvContent).toContain('shell,statusBar.methodVersion,{{name}} (v{{version}})');
      expect(csvContent).toContain(
        'common,eSignDialog.reasonPlaceholder,"e.g., Validated per SOP and locked for routine testing"'
      );

      // 2. Import CSV back into a fresh locales directory and verify exact equality across all namespaces
      execFileSync(process.execPath, [scriptPath, 'import', '--locales-dir', targetLocalesDir, '--file', csvPath]);
      for (const [ns, expected] of Object.entries(enUS)) {
        const imported = JSON.parse(fs.readFileSync(path.join(targetLocalesDir, `en-US/${ns}.json`), 'utf8'));
        expect(imported).toEqual(expected);
      }

      // 3. Reject a second locale with mismatched {{placeholder}} variables
      const badCsvPath = path.join(tmpDir, 'bad.csv');
      fs.writeFileSync(
        badCsvPath,
        'namespace,key,en-US,de-DE\r\nshell,statusBar.methodVersion,"{{name}} (v{{version}})","{{name}} (v{{ver}})"\r\n',
        'utf8'
      );
      expect(() =>
        execFileSync(process.execPath, [scriptPath, 'import', '--locales-dir', targetLocalesDir, '--file', badCsvPath], {
          stdio: 'pipe',
        })
      ).toThrow();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
