import { afterEach, expect, test } from 'vitest';
import { createMethodSeed, useWorkbenchStore } from '../src/store/useWorkbenchStore';
import { colors } from '../src/theme/designTokens';

const initialSnapshot = useWorkbenchStore.getState();

afterEach(() => {
  useWorkbenchStore.setState(initialSnapshot);
});

test('a pending table draft blocks the entire tab close operation', () => {
  const store = useWorkbenchStore.getState;
  const { tableFormat } = store().methods.find((method) => method.id === 101)!;
  const draft = { ...tableFormat, columns: tableFormat.columns.slice(1) };
  store().setFormatDraft(101, draft);
  store().setActiveTab(102);

  expect(store().closeMethodTabs([102, 101])).toBe(false);
  expect(store().openTabs).toEqual(['explorer', 101, 102]);
  expect(store().activeTab).toBe(101);
  expect(store().formatDrafts[101]).toEqual(draft);

  store().setFormatDraft(101);
  expect(store().closeMethodTabs([102, 101])).toBe(true);
  expect(store().openTabs).toEqual(['explorer']);
  expect(store().activeTab).toBe('explorer');
});

test('explorer status filter and resetExplorerFilters update store state cleanly', () => {
  const store = useWorkbenchStore.getState;
  store().setExplorerSearch('DNA');
  store().setExplorerTypeFilter('ScanningQuant');
  store().setExplorerStatusFilter('Approved');

  expect(store()).toMatchObject({
    explorerSearch: 'DNA',
    explorerTypeFilter: 'ScanningQuant',
    explorerStatusFilter: 'Approved',
  });

  store().resetExplorerFilters();
  expect(store()).toMatchObject({
    explorerSearch: '',
    explorerTypeFilter: 'ALL',
    explorerStatusFilter: 'ALL',
  });
});

test('confirmSaveDialog respects saveCorrection flag on save and save-as', () => {
  const store = useWorkbenchStore.getState;
  const method = createMethodSeed({ id: 901, name: 'Corr_Test', isNew: true, dirty: true });
  method.correction.use100Baseline = true;
  method.correction.use0Baseline = true;
  useWorkbenchStore.setState({ activeTab: method.id, openTabs: ['explorer', method.id], methods: [method] });

  store().confirmSaveDialog({
    name: 'Corr_Test_NoBaseline',
    description: '',
    folderId: method.folderId,
    isSaveAs: true,
    saveCorrection: false,
    saveCalibration: true,
  });

  const savedCopy = store().methods.find((m) => m.name === 'Corr_Test_NoBaseline');
  expect(savedCopy).toBeDefined();
  expect(savedCopy?.correction.use100Baseline).toBe(false);
  expect(savedCopy?.correction.use0Baseline).toBe(false);
});

test('createClonedMethod and createImportedMethod place new methods in the requested folder', () => {
  const store = useWorkbenchStore.getState;
  store().createClonedMethod(101, 'Cloned_To_QC', 'f_qc_ipc');
  const cloned = store().methods.find((m) => m.name === 'Cloned_To_QC');
  expect(cloned?.folderId).toBe('f_qc_ipc');
  expect(cloned?.status).toBe('Draft');

  store().createImportedMethod('Batch_SOP.wlmx', 'f_stab_kin');
  const imported = store().methods.find((m) => m.name === 'Batch_SOP');
  expect(imported?.folderId).toBe('f_stab_kin');
});

test('deleteMethod blocks controlled methods and supports Undo for draft methods', () => {
  const store = useWorkbenchStore.getState;
  // Method 102 is Approved (read-only controlled)
  const blocked = store().deleteMethod(102);
  expect(blocked.ok).toBe(false);
  expect(store().methods.some((m) => m.id === 102)).toBe(true);

  // Method 101 is Draft
  const removed = store().deleteMethod(101);
  expect(removed.ok).toBe(true);
  expect(store().methods.some((m) => m.id === 101)).toBe(false);
  expect(store().openTabs.includes(101)).toBe(false);

  const undoAction = store().toast?.actions?.find((a) => a.label === 'Undo');
  expect(undoAction).toBeDefined();
  undoAction?.onClick();
  expect(store().methods.some((m) => m.id === 101)).toBe(true);
});

test('light mode textSecondary meets WCAG AA 4.5:1 contrast on chrome surface', () => {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  };
  const l1 = lum(colors.light.chrome);
  const l2 = lum(colors.light.textSecondary);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});
