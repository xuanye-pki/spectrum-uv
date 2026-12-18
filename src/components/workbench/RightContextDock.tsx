import { useMemo } from 'react';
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
import type { MethodRecord, SampleRow, ValidationIssue, WorkbenchSection } from '@/schemas/methodSchema';
import { useWorkbenchStore, type RightDockTab } from '@/store/useWorkbenchStore';
import { buildSpectrumChartOption } from '@/utils/spectrumEngine';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { FormInput, FormSelect } from '@/components/form';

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
  const setActiveSection = useWorkbenchStore((s) => s.setActiveSection);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);

  const selectedSample = method.samples.find((s) => s.id === selectedSampleId) ?? method.samples[0] ?? null;

  const chartMode = activeSection === 'beerLawQuant' ? 'quant' : 'acquisition';
  const chartOption = useMemo(
    () => buildSpectrumChartOption(method, chartMode, themeMode),
    [method, chartMode, themeMode]
  );

  const updateSelectedSample = <K extends keyof SampleRow>(field: K, value: SampleRow[K]) => {
    if (!selectedSample) return;
    mutateActiveMethod((m) => {
      const row = m.samples.find((s) => s.id === selectedSample.id);
      if (row) row[field] = value;
    });
  };

  const handleJumpIssue = (issue: ValidationIssue) => {
    setActiveSection(issue.section);
    setTimeout(() => {
      const target = document.getElementById(issue.fieldId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus?.();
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
        {rightDockTab === 'visual' && (
          <Stack spacing={1.5}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <Typography variant="h3">
                {chartMode === 'quant' ? 'Quant Signal & Baseline' : 'Scan Range & Lamp Switch'}
              </Typography>
              <span className="wb-pill">Synthetic preview</span>
            </Stack>
            <Paper variant="outlined" sx={{ p: 1, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
              <SpectrumChart option={chartOption} height={210} />
            </Paper>

            <Paper
              variant="outlined"
              className="tabular-nums"
              sx={{ p: 'var(--wb-inset)', bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}
            >
              <Stack spacing={0.75}>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Wavelength Range</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {method.dataCollection.start} – {method.dataCollection.end} nm
                  </Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Ordinate</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{method.dataCollection.ordinateType}</Typography>
                </Stack>
                <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">Slit / Interval</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {method.dataCollection.slitWidth} nm / {method.dataCollection.interval} nm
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
              <>
                <FormInput
                  label="Sample ID"
                  required
                  disabled={readOnly}
                  value={selectedSample.sampleId}
                  error={!selectedSample.sampleId.trim() ? 'Required' : false}
                  onChange={(e) => updateSelectedSample('sampleId', e.target.value)}
                />
                <FormSelect<SampleRow['type']>
                  label="Sample Type"
                  disabled={readOnly}
                  value={selectedSample.type}
                  options={[
                    { value: 'Blank', label: 'Blank' },
                    { value: 'Standard', label: 'Standard' },
                    { value: 'Sample', label: 'Sample' },
                    { value: 'Control', label: 'Control' },
                  ]}
                  onChange={(val) => updateSelectedSample('type', val)}
                />
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
                  <FormInput
                    label="Concentration"
                    numeric
                    disabled={readOnly}
                    value={selectedSample.concentration}
                    error={
                      (selectedSample.type === 'Standard' || selectedSample.type === 'Control') &&
                      (!selectedSample.concentration.trim() || Number.isNaN(Number(selectedSample.concentration)))
                        ? 'Required'
                        : false
                    }
                    onChange={(e) => updateSelectedSample('concentration', e.target.value)}
                  />
                  <FormInput
                    label="Factor"
                    type="number"
                    step={0.1}
                    disabled={readOnly}
                    value={selectedSample.factor}
                    onChange={(e) => updateSelectedSample('factor', Number(e.target.value))}
                  />
                </Box>
                <FormInput
                  label="Comments"
                  multiline
                  rows={4}
                  disabled={readOnly}
                  value={selectedSample.comments}
                  onChange={(e) => updateSelectedSample('comments', e.target.value)}
                />
              </>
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
                  onClick={() => handleJumpIssue(iss)}
                  sx={{
                    p: 'var(--wb-inset)',
                    cursor: 'pointer',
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
