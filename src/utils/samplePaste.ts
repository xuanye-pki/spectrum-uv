import { validOverride } from './accessories';
import {
  activeColumns,
  arrange,
  cellValue,
  editableSampleCell,
  finished,
  groups,
  isColumnProtected,
  newSamples,
  sampleChoices,
  updateCell,
} from './sampleTable';
import type { MethodRecord, SampleColumn, SampleRow } from '../schemas/methodSchema';

export interface SampleCellValidationSuccess {
  ok: true;
  value: string;
}

export interface SampleCellValidationError {
  ok: false;
  error: string;
}

export type SampleCellValidationResult = SampleCellValidationSuccess | SampleCellValidationError;

export function validateSampleCellValue(
  column: SampleColumn,
  rawValue: string,
  cellCount: number
): SampleCellValidationResult {
  const trimmed = rawValue.trim();

  if (column.override) {
    const normalized = !trimmed || trimmed.toLowerCase() === 'default' ? 'Default' : trimmed;
    if (!validOverride(column, normalized)) {
      return {
        ok: false,
        error: `Enter Default or a value from ${column.override.min} to ${column.override.max}`,
      };
    }
    return { ok: true, value: normalized };
  }

  const choices = sampleChoices(column, cellCount);
  if (choices) {
    if (!trimmed) {
      if (choices.includes('')) return { ok: true, value: '' };
      return { ok: false, error: `${column.name} requires one of: ${choices.join(', ')}` };
    }
    const matched = choices.find((choice) => choice.toLowerCase() === trimmed.toLowerCase());
    if (!matched) {
      const allowed = choices.filter(Boolean).join(', ');
      return { ok: false, error: `Invalid ${column.name} "${trimmed}" (expected: ${allowed})` };
    }
    return { ok: true, value: matched };
  }

  if (column.numeric) {
    if (column.key === 'factor' && !trimmed) {
      return { ok: false, error: 'Enter a valid number' };
    }
    if (trimmed && !Number.isFinite(Number(trimmed))) {
      return { ok: false, error: 'Enter a valid number' };
    }
    return { ok: true, value: trimmed };
  }

  return { ok: true, value: trimmed };
}

function detectDelimiter(text: string): '\t' | ',' | null {
  let inQuotes = false;
  let hasComma = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') i++;
        else inQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === '\t') {
      return '\t';
    } else if (ch === ',') {
      hasComma = true;
    }
  }
  return hasComma ? ',' : null;
}

export function parseClipboardTable(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.length) return [];

  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        cell += '\n';
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (delimiter !== null && ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  while (rows.length > 0 && rows[rows.length - 1].every((value) => value === '')) {
    rows.pop();
  }

  return rows;
}

function normalizeHeaderLabel(label: string): string {
  return label
    .trim()
    .replace(/\s*\*$/, '')
    .replace(/\s*\([^)]*\)$/, '')
    .trim()
    .toLowerCase();
}

function resolveHeaderColumns(
  headerRow: string[],
  visibleCols: SampleColumn[]
): Array<SampleColumn | null> | null {
  const byLabel = new Map<string, SampleColumn>();
  for (const col of visibleCols) {
    byLabel.set(normalizeHeaderLabel(col.name || col.kind), col);
    byLabel.set(col.key.toLowerCase(), col);
    if (col.unit) {
      byLabel.set(`${(col.name || col.kind).trim()} (${col.unit})`.toLowerCase(), col);
    }
  }

  const matched: Array<SampleColumn | null> = [];
  const usedKeys = new Set<string>();
  let matchCount = 0;
  let nonEmptyCount = 0;

  for (const cell of headerRow) {
    const trimmed = cell.trim();
    if (!trimmed) {
      matched.push(null);
      continue;
    }
    nonEmptyCount++;
    const col = byLabel.get(trimmed.toLowerCase()) ?? byLabel.get(normalizeHeaderLabel(trimmed));
    if (!col || usedKeys.has(col.key)) return null;
    usedKeys.add(col.key);
    matched.push(col);
    matchCount++;
  }

  if (nonEmptyCount === 0 || matchCount !== nonEmptyCount) return null;
  return matched;
}

export interface PlannedSampleEdit {
  rowIndex: number;
  rowId: string | null;
  newRowIndex: number | null;
  sampleLabel: string;
  columnKey: string;
  columnName: string;
  previousValue: string;
  nextValue: string;
  protected: boolean;
}

export interface SamplePasteError {
  row: number;
  column: string;
  value: string;
  reason: string;
}

export interface SamplePastePlan {
  hasData: boolean;
  headerMatched: boolean;
  newRowCount: number;
  edits: PlannedSampleEdit[];
  protectedEdits: PlannedSampleEdit[];
  errors: SamplePasteError[];
  skippedReadOnly: number;
  skippedOverflow: number;
  touchedRowCount: number;
}

export interface PlanSamplePasteOptions {
  startRowIndex?: number | null;
  startColKey?: string | null;
  readOnly: boolean;
}

export function planSampleTablePaste(
  method: MethodRecord,
  rawText: string,
  options: PlanSamplePasteOptions
): SamplePastePlan {
  const matrix = parseClipboardTable(rawText);
  if (matrix.length === 0) {
    return {
      hasData: false,
      headerMatched: false,
      newRowCount: 0,
      edits: [],
      protectedEdits: [],
      errors: [],
      skippedReadOnly: 0,
      skippedOverflow: 0,
      touchedRowCount: 0,
    };
  }

  const format = method.tableFormat;
  const visibleCols = activeColumns(format, method.accessories.cellChanger).filter((c) => !c.hidden);
  const measured = method.samples.some(finished);

  const headerCols = matrix.length >= 2 ? resolveHeaderColumns(matrix[0], visibleCols) : null;
  const headerMatched = headerCols !== null;
  const dataRows = headerMatched ? matrix.slice(1) : matrix;

  const focusedColIndex = options.startColKey
    ? visibleCols.findIndex((c) => c.key === options.startColKey)
    : -1;
  const startColIndex = focusedColIndex >= 0 ? focusedColIndex : 0;

  const hasAnchorRow = options.startRowIndex !== undefined && options.startRowIndex !== null && options.startRowIndex >= 0;
  const anchorRowIndex = hasAnchorRow ? options.startRowIndex! : method.samples.length;

  const canAppend = !options.readOnly && !measured;
  const existingCount = method.samples.length;
  const neededNewRows = Math.max(0, anchorRowIndex + dataRows.length - existingCount);
  const previewNewRows = canAppend && neededNewRows > 0
    ? newSamples(method.samples, format, method.accessories.cellCount, neededNewRows)
    : [];

  const edits: PlannedSampleEdit[] = [];
  const errors: SamplePasteError[] = [];
  const touchedRows = new Set<number>();
  let skippedReadOnly = 0;
  let skippedOverflow = 0;
  let nextNewRowIndex = 0;

  for (let r = 0; r < dataRows.length; r++) {
    const pastedRow = dataRows[r];
    if (pastedRow.every((cell) => cell.trim() === '')) continue;

    const targetRowIndex = anchorRowIndex + r;
    const isNewRow = targetRowIndex >= existingCount;
    const newRowIndex = isNewRow ? nextNewRowIndex : null;

    if (isNewRow && !canAppend) {
      skippedOverflow++;
      continue;
    }

    const existingRow: SampleRow | undefined = isNewRow
      ? previewNewRows[nextNewRowIndex]
      : method.samples[targetRowIndex];
    if (!existingRow) continue;

    let rowHasAppliedEdit = false;

    for (let c = 0; c < pastedRow.length; c++) {
      const column = headerMatched
        ? (headerCols[c] ?? null)
        : (visibleCols[startColIndex + c] ?? null);
      if (!column) continue;

      if (!editableSampleCell(method, existingRow, column, options.readOnly, measured)) {
        skippedReadOnly++;
        continue;
      }

      const rawCell = pastedRow[c];
      const validation = validateSampleCellValue(column, rawCell, method.accessories.cellCount);
      if (!validation.ok) {
        errors.push({
          row: targetRowIndex + 1,
          column: column.name || column.kind,
          value: rawCell,
          reason: validation.error,
        });
        continue;
      }

      const previousValue = cellValue(existingRow, column.key, format);
      if (!isNewRow && validation.value === previousValue) continue;
      if (isNewRow && validation.value === previousValue && column.key !== 'sampleId') {
        rowHasAppliedEdit = true;
        continue;
      }

      const sampleLabel = existingRow.sampleId.trim() || `Row ${targetRowIndex + 1}`;
      edits.push({
        rowIndex: targetRowIndex,
        rowId: isNewRow ? null : existingRow.id,
        newRowIndex,
        sampleLabel,
        columnKey: column.key,
        columnName: column.name || column.kind,
        previousValue: isNewRow ? '' : previousValue,
        nextValue: validation.value,
        protected: isColumnProtected(column),
      });
      rowHasAppliedEdit = true;
    }

    if (rowHasAppliedEdit) {
      touchedRows.add(targetRowIndex);
      if (isNewRow) nextNewRowIndex++;
    }
  }

  const newRowCount = nextNewRowIndex;
  const protectedEdits = edits.filter((edit) => edit.protected);

  return {
    hasData: true,
    headerMatched,
    newRowCount,
    edits,
    protectedEdits,
    errors,
    skippedReadOnly,
    skippedOverflow,
    touchedRowCount: touchedRows.size,
  };
}

export function applySampleTablePaste(
  draft: MethodRecord,
  plan: SamplePastePlan
): { lastRowId: string | null } {
  const createdIds: string[] = [];

  if (plan.newRowCount > 0 && !draft.samples.some(finished)) {
    const blocks = groups(draft.samples);
    const created = newSamples(
      blocks.flat(),
      draft.tableFormat,
      draft.accessories.cellCount,
      plan.newRowCount
    );
    for (const row of created) {
      blocks.push([row]);
      createdIds.push(row.id);
    }
    const manualRows = blocks.flatMap((block, groupOrder) =>
      block.map((row) => ({ ...row, groupOrder }))
    );
    draft.samples = arrange(
      [...manualRows, ...draft.samples.filter((r) => r.generated)],
      draft.tableFormat
    );
  }

  // Apply type changes before other fields so row rearrangement runs with clean row IDs.
  const orderedEdits = [
    ...plan.edits.filter((edit) => edit.columnKey === 'type'),
    ...plan.edits.filter((edit) => edit.columnKey !== 'type'),
  ];

  let lastRowId: string | null = createdIds[createdIds.length - 1] ?? null;

  for (const edit of orderedEdits) {
    const targetRowId = edit.rowId ?? (edit.newRowIndex !== null ? createdIds[edit.newRowIndex] : null);
    if (!targetRowId) continue;
    updateCell(draft, targetRowId, edit.columnKey, edit.nextValue);
    lastRowId = targetRowId;
  }

  return { lastRowId };
}
