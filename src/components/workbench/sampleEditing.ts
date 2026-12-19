import { validOverride } from '@/utils/accessories';
import type { MethodRecord, SampleColumn, SampleRow } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { cellValue, computed, finished, updateCell } from '@/utils/sampleTable';

export function sampleChoices(column: SampleColumn, cellCount: number) {
  if (column.key === 'type') return ['Blank', 'Standard', 'Sample', 'Control'];
  if (column.kind === 'System' && column.choices) return column.choices;
  if (column.key === 'cell') return Array.from({ length: cellCount }, (_, i) => String(i + 1));
  if (column.choices) return column.required ? column.choices : ['', ...column.choices];
}

export function editableSampleCell(method: MethodRecord, row: SampleRow, column: SampleColumn, readOnly: boolean, measured: boolean) {
  const key = column.key;
  if (readOnly || finished(row) || computed(key, method.tableFormat) || key === 'status' || column.kind === 'Equation') return false;
  if (key === 'asReturnCell' && method.accessories.settings.autoSampler.flush) return false;
  if (key === 'type') return !measured && !row.generated;
  return key !== 'sampleId' || !measured;
}

export function commitSampleCell(method: MethodRecord, row: SampleRow, column: SampleColumn, value: string) {
  const store = useWorkbenchStore.getState();
  const key = column.key;
  if (store.activeTab !== method.id || value === cellValue(row, key, method.tableFormat)) return;
  if (column.override) {
    value = value.trim() || 'Default';
    if (!validOverride(column, value)) {
      store.notify('Enter Default or a value from ' + column.override.min + ' to ' + column.override.max, 'error');
      return;
    }
  }
  if (column.numeric && ((value && !Number.isFinite(Number(value))) || (key === 'factor' && !value.trim()))) {
    store.notify('Enter a valid number', 'error');
    return;
  }
  const commit = () => store.mutateActiveMethod(draft => updateCell(draft, row.id, key, value));
  if (!column.protected) return commit();
  store.requestESign({
    actionLabel: 'Edit protected data',
    description: 'Change ' + column.name + ' for ' + row.sampleId + '?',
    onConfirm: reason => {
      if (useWorkbenchStore.getState().activeTab !== method.id) return;
      commit();
      store.addAuditLog('EDIT_SAMPLE', method.name, row.sampleId + ' / ' + column.name + ': ' + reason);
    },
  });
}
