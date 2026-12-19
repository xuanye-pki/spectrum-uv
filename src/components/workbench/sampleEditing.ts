import type { MethodRecord, SampleColumn, SampleRow } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  cellValue,
  editableSampleCell,
  isColumnProtected,
  sampleChoices,
  updateCell,
} from '@/utils/sampleTable';
import {
  applySampleTablePaste,
  validateSampleCellValue,
  type SamplePastePlan,
} from '@/utils/samplePaste';

export { editableSampleCell, sampleChoices };

export function commitSampleCell(method: MethodRecord, row: SampleRow, column: SampleColumn, rawValue: string) {
  const store = useWorkbenchStore.getState();
  const key = column.key;
  if (store.activeTab !== method.id) return;

  const validation = validateSampleCellValue(column, rawValue, method.accessories.cellCount);
  if (!validation.ok) {
    store.notify(validation.error, 'error');
    return;
  }

  const nextValue = validation.value;
  const previousValue = cellValue(row, key, method.tableFormat);
  if (nextValue === previousValue) return;

  const commit = () => store.mutateActiveMethod((draft) => updateCell(draft, row.id, key, nextValue));
  if (!isColumnProtected(column)) {
    commit();
    return;
  }

  const rowLabel = row.sampleId.trim() || 'Selected row';
  const prevDisplay = previousValue || '—';
  const nextDisplay = nextValue || '—';

  store.requestESign({
    actionLabel: 'Edit protected data',
    description: `Change ${column.name} for ${rowLabel} from "${prevDisplay}" to "${nextDisplay}"?`,
    onConfirm: (reason, signer) => {
      if (useWorkbenchStore.getState().activeTab !== method.id) return;
      commit();
      store.addAuditLog(
        'EDIT_SAMPLE',
        method.name,
        `${rowLabel} / ${column.name}: "${prevDisplay}" -> "${nextDisplay}" (${reason || 'Electronic signature verified'})`,
        signer
      );
    },
  });
}

export function commitSamplePaste(
  method: MethodRecord,
  plan: SamplePastePlan,
  onCommitted?: (lastRowId: string | null) => void
) {
  const store = useWorkbenchStore.getState();
  if (store.activeTab !== method.id) return;

  if (!plan.hasData) {
    store.notify('Clipboard has no tabular data to paste.', 'info');
    return;
  }

  if (plan.edits.length === 0 && plan.newRowCount === 0) {
    if (plan.errors.length > 0) {
      const first = plan.errors[0];
      store.notify(
        `Paste rejected (${plan.errors.length} invalid cell${plan.errors.length === 1 ? '' : 's'}): Row ${first.row} ${first.column} — ${first.reason}`,
        'error'
      );
      return;
    }
    if (plan.skippedReadOnly > 0 || plan.skippedOverflow > 0) {
      store.notify('No editable cells updated (target cells are read-only or locked).', 'warning');
      return;
    }
    store.notify('Clipboard values match the existing cells.', 'info');
    return;
  }

  const executeCommit = (audit?: { reason: string; signer: string }) => {
    let lastRowId: string | null = null;
    store.mutateActiveMethod((draft) => {
      const res = applySampleTablePaste(draft, plan);
      lastRowId = res.lastRowId;
    });
    if (lastRowId) {
      store.setSelectedSampleId(lastRowId);
    }
    onCommitted?.(lastRowId);

    if (audit && plan.protectedEdits.length > 0) {
      const cols = [...new Set(plan.protectedEdits.map((edit) => edit.columnName))];
      const summary = plan.protectedEdits
        .slice(0, 3)
        .map((edit) => `${edit.sampleLabel}/${edit.columnName}: "${edit.previousValue || '—'}" -> "${edit.nextValue || '—'}"`)
        .join('; ');
      const suffix = plan.protectedEdits.length > 3 ? ` (+${plan.protectedEdits.length - 3} more)` : '';
      store.addAuditLog(
        'EDIT_SAMPLE',
        method.name,
        `Paste ${cols.join(', ')}: ${summary}${suffix} (${audit.reason || 'Electronic signature verified'})`,
        audit.signer
      );
    }

    const rowWord = plan.touchedRowCount === 1 ? 'row' : 'rows';
    const cellCount = plan.edits.length;
    const cellWord = cellCount === 1 ? 'cell' : 'cells';
    const baseMsg = `Pasted ${cellCount} ${cellWord} across ${plan.touchedRowCount} ${rowWord}`;
    if (plan.errors.length > 0) {
      const first = plan.errors[0];
      store.notify(
        `${baseMsg}; skipped ${plan.errors.length} invalid (Row ${first.row} ${first.column}: ${first.reason})`,
        'warning'
      );
    } else if (plan.skippedReadOnly > 0 || plan.skippedOverflow > 0) {
      const skipped = plan.skippedReadOnly + plan.skippedOverflow;
      store.notify(`${baseMsg}; skipped ${skipped} read-only`, 'info');
    } else {
      store.notify(baseMsg, 'success');
    }
  };

  if (plan.protectedEdits.length === 0) {
    executeCommit();
    return;
  }

  const protectedColumns = [...new Set(plan.protectedEdits.map((edit) => edit.columnName))];
  const count = plan.protectedEdits.length;
  store.requestESign({
    actionLabel: 'Edit protected data',
    description: `Paste updates ${count} protected cell${count === 1 ? '' : 's'} in ${protectedColumns.join(', ')}. Verify signature to commit all pasted rows.`,
    onConfirm: (reason, signer) => {
      if (useWorkbenchStore.getState().activeTab !== method.id) return;
      executeCommit({ reason, signer });
    },
  });
}
