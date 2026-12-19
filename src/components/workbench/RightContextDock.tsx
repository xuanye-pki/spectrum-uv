import { activeColumns, cellValue, finished, isColumnProtected, requiredCell } from '@/utils/sampleTable';
import { commitSampleCell, editableSampleCell, sampleChoices } from './sampleEditing';
import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatWavelengths, hasInvalidAcquisitionRange } from '@/schemas/methodSchema';
import type { MethodRecord, SampleColumn, SampleRow, ValidationIssue, WorkbenchSection } from '@/schemas/methodSchema';
import { useWorkbenchStore, type RightDockTab } from '@/store/useWorkbenchStore';
import { buildSpectrumChartOption } from '@/utils/spectrumEngine';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { FormInput, FormSelect } from '@/components/form';
import { MethodSectionPreview } from './MethodSectionPreview';
import { ProcessingPreviewPane } from '@/components/workbench/processing/ProcessingPreviewPane';

interface RightContextDockProps {
  method: MethodRecord;
  activeSection: WorkbenchSection;
  issues: ValidationIssue[];
  readOnly: boolean;
}

export function RightContextDock({ method, activeSection, issues, readOnly }: RightContextDockProps) {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const rightDockTab = useWorkbenchStore((s) => s.rightDockTab);
  const setRightDockTab = useWorkbenchStore((s) => s.setRightDockTab);
  const selectedSampleId = useWorkbenchStore((s) => s.selectedSampleId);
  const selectedProcessId = useWorkbenchStore((s) => s.selectedProcessId);
  const setActiveSection = useWorkbenchStore((s) => s.setActiveSection);
  const selectedSample = method.samples.find((s) => s.id === selectedSampleId) ?? method.samples[0] ?? null;

  const isProcessingSection = activeSection === 'processing' || activeSection === 'postProcessing';
  const processingChain = activeSection === 'postProcessing' ? 'postProcessChain' : 'preProcessChain';

  const timed = method.methodType === 'TimeDrive';
  const thermal = method.methodType === 'ThermalDenaturation';
  const discrete = thermal || method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant';
  const showSpectrum = activeSection === 'dataCollection' || activeSection === 'beerLawQuant';
  const chartMode = activeSection === 'beerLawQuant' ? 'quant' : 'acquisition';
  const invalidQuantRange = chartMode === 'quant' && issues.some(issue =>
    issue.fieldId.startsWith('q-sig-') || issue.fieldId.startsWith('q-base-'));
  const invalidRange = invalidQuantRange || hasInvalidAcquisitionRange(issues);
  const chartOption = useMemo(
    () => !showSpectrum || invalidRange ? null : buildSpectrumChartOption(method, chartMode, themeMode),
    [method, chartMode, themeMode, invalidRange, showSpectrum]
  );

  const measured = method.samples.some(finished);
  const handleJumpIssue = (issue: ValidationIssue) => {
    setActiveSection(issue.section);
    if (issue.fieldId.startsWith('proc-')) {
      const targetSteps = issue.section === 'postProcessing' ? method.postProcessChain : method.preProcessChain;
      const matched = targetSteps.find((s) => issue.fieldId.startsWith(`proc-${s.id}-`));
      if (matched) {
        const store = useWorkbenchStore.getState();
        store.setSelectedProcessId(matched.id);
        if (issue.equationSubTab) {
          store.requestEquationSubTab(matched.id, issue.equationSubTab);
        }
      }
    }
    if (issue.sampleCell) {
      useWorkbenchStore.setState({
        selectedSampleId: issue.sampleCell.rowId,
        sampleFocus: { methodId: method.id, ...issue.sampleCell },
      });
      return;
    }
    setTimeout(() => {
      const target =
        document.getElementById(issue.fieldId) ??
        document.getElementById(`studio-${issue.fieldId}`);
      if (target) {
        if (issue.section === 'accessories') target.click();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus?.();
        if (
          issue.selectionStart !== undefined &&
          (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement)
        ) {
          const start = Math.max(0, Math.min(target.value.length, issue.selectionStart));
          const end = Math.max(
            start,
            Math.min(target.value.length, start + Math.max(1, issue.selectionLength ?? 1))
          );
          target.setSelectionRange(start, end);
        }
        target.classList.add('pulse-error');
        setTimeout(() => target.classList.remove('pulse-error'), 1700);
      }
    }, 60);
  };

  return (
    <Box sx={{ height: '100%', bgcolor: 'var(--wb-surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Box sx={{ borderBottom: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)', px: 0.25 }}>
        <Tabs
          value={rightDockTab}
          onChange={(_, v: RightDockTab) => setRightDockTab(v)}
          variant="fullWidth"
          sx={{ '& .MuiTab-root': { minWidth: 0, px: 0.75, py: 0.5, fontSize: 12 } }}
        >
          <Tab value="visual" label="Preview" />
          <Tab value="inspector" label="Inspector" />
          <Tab value="sop" label="SOP" />
          <Tab value="validation" label={`Issues (${issues.length})`} />
        </Tabs>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 'var(--wb-inset)' }}>
        {rightDockTab === 'visual' && isProcessingSection && (
          <ProcessingPreviewPane
            docked
            method={method}
            chain={processingChain}
            selectedStepId={selectedProcessId}
          />
        )}

        {rightDockTab === 'visual' && !isProcessingSection && !showSpectrum && (
          <MethodSectionPreview method={method} section={activeSection} issues={issues} />
        )}

        {rightDockTab === 'visual' && showSpectrum && (
          <Stack spacing={1.5}>
            {!timed && !thermal && (chartOption ? <>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <Typography variant="h3">
                {discrete && chartMode === 'acquisition' ? 'Selected Wavelengths' : chartMode === 'quant' ? 'Quant Signal & Baseline' : 'Scan Range & Lamp Switch'}
              </Typography>
              {(!discrete || chartMode === 'quant') && <span className="wb-pill">Synthetic preview</span>}
            </Stack>
            <Paper variant="outlined" sx={{ p: 1, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
              <SpectrumChart option={chartOption} height={discrete && chartMode === 'acquisition' ? 185 : 210} />
            </Paper>
            </> : <Alert severity="warning">Preview paused. Check {invalidQuantRange ? 'quantitation wavelengths' : 'acquisition parameters'}.</Alert>)}

            <Paper
              variant="outlined"
              className="tabular-nums"
              sx={{ p: 'var(--wb-inset)', bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}
            >
              <Stack spacing={0.75}>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">{timed ? 'Wavelength' : discrete ? 'Wavelengths' : 'Wavelength Range'}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {timed || discrete ? formatWavelengths(method.dataCollection.wavelengths)
                      : `${method.dataCollection.start} – ${method.dataCollection.end} nm`}
                  </Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Ordinate</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{method.dataCollection.ordinateType}</Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">{discrete ? 'Slit Width' : 'Slit / Interval'}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {method.dataCollection.slitWidth} nm{!discrete && (timed ? ` / ${method.timeDrive.interval} s` : ` / ${method.dataCollection.interval} nm`)}
                  </Typography>
                </Stack>
                {method.methodType.includes('Quant') && (
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Analyte</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {method.quant.componentName} ({method.quant.unit})
                    </Typography>
                  </Stack>
                )}
              </Stack>
            </Paper>
          </Stack>
        )}

        {rightDockTab === 'inspector' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
            <Typography variant="h3">Selected Sample Inspector</Typography>
            {!selectedSample ? (
              <Typography variant="body2" color="text.secondary">
                No sample selected
              </Typography>
            ) : (
              activeColumns(method.tableFormat, method.accessories.cellChanger)
                .filter(column => !column.hidden && column.key !== 'status')
                .map(column => <SampleField key={method.id + '/' + selectedSample.id + '/' + column.key}
                  method={method} row={selectedSample} column={column}
                  disabled={!editableSampleCell(method, selectedSample, column, readOnly, measured)} />)
            )}
          </Box>
        )}

        {rightDockTab === 'sop' && (
          <Stack spacing={1.5}>
            <Typography variant="h3">{method.sopTitle}</Typography>
            <Paper variant="outlined" sx={{ p: 'var(--wb-inset)', bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
              <Stack spacing={1.25}>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>1. Warm-up & Baseline</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Warm up the deuterium lamp for at least 20 minutes. Run a 100%T / 0A baseline correction using TE Buffer from 200 to 400 nm.
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>2. Acquisition Parameters</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Set slit width to 1.0 nm, scan speed ≤ 480 nm/min, data interval 1.0 nm, and lamp changeover at 319.2 nm.
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>3. Acceptance Criteria</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Calibration R² ≥ 0.995; purity ratio A260/A280 should fall within 1.80 – 2.00.
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          </Stack>
        )}

        {rightDockTab === 'validation' && (
          <Stack spacing={1.25}>
            <Typography variant="subtitle2">Live Validation Checklist ({issues.length})</Typography>
            {issues.length === 0 ? (
              <Alert icon={<CheckCircle2 size={16} />} severity="success">
                All acquisition, quantification, and sample table rules passed.
              </Alert>
            ) : (
              issues.map((iss, idx) => (
                <Paper
                  key={`${iss.fieldId}_${idx}`}
                  variant="outlined"
                  component="button"
                  type="button"
                  onClick={() => handleJumpIssue(iss)}
                  sx={{
                    p: 'var(--wb-inset)',
                    cursor: 'pointer', textAlign: 'left',
                    borderColor: 'var(--wb-danger)',
                    bgcolor: 'var(--wb-danger-bg)',
                    '&:hover': { borderColor: 'var(--wb-danger)' },
                  }}
                >
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start' }}>
                    <AlertCircle size={15} style={{ color: 'var(--wb-danger)', marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
                    <Box>
                      <Typography variant="body2" sx={{ color: 'var(--wb-danger)', fontWeight: 500 }}>
                        {iss.message}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Jump to field
                      </Typography>
                    </Box>
                  </Stack>
                </Paper>
              ))
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}

function SampleField({ method, row, column, disabled }: {
  method: MethodRecord; row: SampleRow; column: SampleColumn; disabled: boolean;
}) {
  const [draft, setDraft] = useState<string>();
  const value = cellValue(row, column.key, method.tableFormat);
  const choices = sampleChoices(column, method.accessories.cellCount);
  const required = requiredCell(column, row);
  const label = column.key === 'type' ? 'Sample Type' : column.name;
  const commit = (next: string) => commitSampleCell(method, row, column, next);
  if (choices) {
    const valid = !value || choices.includes(value);
    return <FormSelect label={label} disabled={disabled} required={required} value={valid ? value : ''}
      error={!valid ? 'Invalid selection' : required && !value ? 'Required' : false}
      options={choices.map(option => ({ value: option, label: option || '—' }))} onChange={commit} />;
  }
  const multiline = column.key === 'comments';
  const protectedHint = isColumnProtected(column) ? 'ES Data Protection: electronic signature required to edit.' : undefined;
  const fieldTooltip = column.override
    ? 'Default = ' + column.override.value + ' ' + column.unit + (protectedHint ? ' · ' + protectedHint : '')
    : protectedHint;
  return <FormInput label={label} unit={column.unit}
    tooltip={fieldTooltip} numeric={column.numeric}
    multiline={multiline} rows={multiline ? 4 : undefined} disabled={disabled} required={required}
    error={required && !(draft ?? value).trim() ? 'Required' : false}
    value={draft ?? value} onChange={event => setDraft(event.target.value)}
    onKeyDown={event => {
      if (event.key === 'Escape') setDraft(undefined);
      if (!multiline && event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur();
    }}
    onBlur={() => {
      if (!disabled && draft !== undefined) commit(draft);
      setDraft(undefined);
    }} />;
}
