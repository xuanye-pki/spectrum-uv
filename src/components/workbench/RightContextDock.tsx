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
import { useTranslation } from 'react-i18next';
import { formatWavelengths, hasInvalidAcquisitionRange, hasInvalidQuantWavelength } from '@/schemas/methodSchema';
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
  const { t } = useTranslation('methods');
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
  const invalidQuantRange = chartMode === 'quant' && hasInvalidQuantWavelength(issues);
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
      <Box sx={{ borderBottom: '1px solid var(--wb-rule-header)', bgcolor: 'var(--wb-subtle)', px: 0.25 }}>
        <Tabs
          value={rightDockTab}
          onChange={(_, v: RightDockTab) => setRightDockTab(v)}
          variant="fullWidth"
          sx={{ '& .MuiTab-root': { minWidth: 0, px: 0.75, py: 0.5, fontSize: 12 } }}
        >
          <Tab value="visual" label={t('rightDock.tabs.preview')} />
          <Tab value="inspector" label={t('rightDock.tabs.inspector')} />
          <Tab value="sop" label={t('rightDock.tabs.sop')} />
          <Tab value="validation" label={t('rightDock.tabs.issues', { count: issues.length })} />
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
              <Typography variant="h3" sx={{ textWrap: 'balance' }}>
                {discrete && chartMode === 'acquisition'
                  ? t('rightDock.spectrum.selectedWavelengths')
                  : chartMode === 'quant'
                    ? t('rightDock.spectrum.quantSignalBaseline')
                    : t('rightDock.spectrum.scanRangeLampSwitch')}
              </Typography>
              {(!discrete || chartMode === 'quant') && (
                <Box component="span" className="wb-pill" sx={{ borderColor: 'transparent' }}>
                  {t('rightDock.spectrum.syntheticPreview')}
                </Box>
              )}
            </Stack>
            <Paper variant="outlined" sx={{ p: 1, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
              <SpectrumChart option={chartOption} height={discrete && chartMode === 'acquisition' ? 185 : 'clamp(280px, 34dvh, 320px)'} />
            </Paper>
            </> : (
              <Alert severity="warning">
                {invalidQuantRange
                  ? t('rightDock.spectrum.previewPausedQuant')
                  : t('rightDock.spectrum.previewPausedAcq')}
              </Alert>
            ))}

            <Box className="tabular-nums" sx={{ pt: 1.5, borderTop: '1px solid var(--wb-rule)' }}>
              <Stack spacing={0.75}>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    {timed
                      ? t('rightDock.spectrum.wavelength')
                      : discrete
                        ? t('rightDock.spectrum.wavelengths')
                        : t('rightDock.spectrum.wavelengthRange')}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {timed || discrete ? formatWavelengths(method.dataCollection.wavelengths)
                      : `${method.dataCollection.start} – ${method.dataCollection.end} nm`}
                  </Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">{t('rightDock.spectrum.ordinate')}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{method.dataCollection.ordinateType}</Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    {discrete ? t('rightDock.spectrum.slitWidth') : t('rightDock.spectrum.slitInterval')}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {method.dataCollection.slitWidth} nm{!discrete && (timed ? ` / ${method.timeDrive.interval} s` : ` / ${method.dataCollection.interval} nm`)}
                  </Typography>
                </Stack>
                {method.methodType.includes('Quant') && (
                  <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">{t('rightDock.spectrum.analyte')}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {method.quant.componentName} ({method.quant.unit})
                    </Typography>
                  </Stack>
                )}
              </Stack>
            </Box>
          </Stack>
        )}

        {rightDockTab === 'inspector' && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
            <Typography variant="h3">{t('rightDock.sampleInspector.heading')}</Typography>
            {!selectedSample ? (
              <Typography variant="body2" color="text.secondary">
                {t('rightDock.sampleInspector.noneSelected')}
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
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('rightDock.sop.step1Title')}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t('rightDock.sop.step1Body')}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('rightDock.sop.step2Title')}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t('rightDock.sop.step2Body')}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{t('rightDock.sop.step3Title')}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {t('rightDock.sop.step3Body')}
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          </Stack>
        )}

        {rightDockTab === 'validation' && (
          <Stack spacing={1.25}>
            <Typography variant="subtitle2">{t('rightDock.validation.heading', { count: issues.length })}</Typography>
            {issues.length === 0 ? (
              <Alert icon={<CheckCircle2 size={16} />} severity="success">
                {t('rightDock.validation.allPassed')}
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
                        {t('rightDock.validation.jumpToField')}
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
  const { t } = useTranslation('methods');
  const [draft, setDraft] = useState<string>();
  const value = cellValue(row, column.key, method.tableFormat);
  const choices = sampleChoices(column, method.accessories.cellCount);
  const required = requiredCell(column, row);
  const label = column.key === 'type' ? t('rightDock.sampleInspector.sampleType') : column.name;
  const commit = (next: string) => commitSampleCell(method, row, column, next);
  if (choices) {
    const valid = !value || choices.includes(value);
    return <FormSelect label={label} disabled={disabled} required={required} value={valid ? value : ''}
      error={!valid ? t('rightDock.sampleInspector.invalidSelection') : required && !value ? t('rightDock.sampleInspector.required') : false}
      options={choices.map(option => ({ value: option, label: option || '—' }))} onChange={commit} />;
  }
  const multiline = column.key === 'comments';
  const protectedHint = isColumnProtected(column) ? t('rightDock.sampleInspector.esDataProtectionHint') : undefined;
  const fieldTooltip = column.override
    ? t('rightDock.sampleInspector.defaultValue', { value: column.override.value, unit: column.unit ?? '' }).trim() + (protectedHint ? ' · ' + protectedHint : '')
    : protectedHint;
  return <FormInput label={label} unit={column.unit}
    tooltip={fieldTooltip} numeric={column.numeric}
    multiline={multiline} rows={multiline ? 4 : undefined} disabled={disabled} required={required}
    error={required && !(draft ?? value).trim() ? t('rightDock.sampleInspector.required') : false}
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
