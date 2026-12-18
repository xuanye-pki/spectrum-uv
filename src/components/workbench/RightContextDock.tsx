import { useMemo } from 'react';
import {
  Alert,
  Box,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { MethodRecord, SampleRow, ValidationIssue, WorkbenchSection } from '@/schemas/methodSchema';
import { useWorkbenchStore, type RightDockTab } from '@/store/useWorkbenchStore';
import { buildSpectrumChartOption } from '@/utils/spectrumEngine';
import { SpectrumChart } from '@/components/common/SpectrumChart';

interface RightContextDockProps {
  method: MethodRecord;
  activeSection: WorkbenchSection;
  issues: ValidationIssue[];
  readOnly: boolean;
}

export function RightContextDock({ method, activeSection, issues, readOnly }: RightContextDockProps) {
  const rightDockTab = useWorkbenchStore((s) => s.rightDockTab);
  const setRightDockTab = useWorkbenchStore((s) => s.setRightDockTab);
  const selectedSampleId = useWorkbenchStore((s) => s.selectedSampleId);
  const setActiveSection = useWorkbenchStore((s) => s.setActiveSection);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);

  const selectedSample = method.samples.find((s) => s.id === selectedSampleId) ?? method.samples[0] ?? null;

  const chartMode = activeSection === 'beerLawQuant' ? 'quant' : 'acquisition';
  const chartOption = useMemo(() => buildSpectrumChartOption(method, chartMode), [method, chartMode]);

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
    <Box sx={{ height: '100%', bgcolor: '#FFFFFF', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#F8F9FC', px: 0.5 }}>
        <Tabs
          value={rightDockTab}
          onChange={(_, v: RightDockTab) => setRightDockTab(v)}
          variant="scrollable"
          scrollButtons={false}
          sx={{ minHeight: 36, '& .MuiTab-root': { minHeight: 36, minWidth: 64, px: 1.25, py: 0.5, fontSize: 12 } }}
        >
          <Tab value="visual" label="Preview" />
          <Tab value="inspector" label="Inspector" />
          <Tab value="sop" label="SOP" />
          <Tab value="validation" label={`Issues (${issues.length})`} />
        </Tabs>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', p: 1.75 }}>
        {rightDockTab === 'visual' && (
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">
              {chartMode === 'quant' ? 'Quant Signal & Baseline Preview' : 'Scan Range & Lamp Changeover Preview'}
            </Typography>
            <Paper variant="outlined" sx={{ p: 1, borderColor: 'divider' }}>
              <SpectrumChart option={chartOption} height={200} />
            </Paper>

            <Paper
              variant="outlined"
              className="tabular-nums"
              sx={{ p: 1.5, bgcolor: '#F8F9FC', borderColor: 'divider' }}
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
          <Stack spacing={1.75}>
            <Typography variant="subtitle2">Selected Sample Row Inspector</Typography>
            {!selectedSample ? (
              <Typography variant="body2" color="text.secondary">
                Select any row in the Sample Info table to inspect and edit all fields here.
              </Typography>
            ) : (
              <>
                <Alert severity="info" sx={{ py: 0.25, fontSize: 12 }}>
                  Replaces the blocking 700px touch drawer: edit primary fields inline in AG Grid and manage custom fields or long comments here.
                </Alert>
                <TextField
                  label="Sample ID"
                  disabled={readOnly}
                  value={selectedSample.sampleId}
                  onChange={(e) => updateSelectedSample('sampleId', e.target.value)}
                  fullWidth
                />
                <TextField
                  select
                  label="Sample Type"
                  disabled={readOnly}
                  value={selectedSample.type}
                  onChange={(e) => updateSelectedSample('type', e.target.value as SampleRow['type'])}
                  fullWidth
                >
                  {['Blank', 'Standard', 'Sample', 'Control'].map((tp) => (
                    <MenuItem key={tp} value={tp}>
                      {tp}
                    </MenuItem>
                  ))}
                </TextField>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
                  <TextField
                    label="Concentration"
                    disabled={readOnly}
                    value={selectedSample.concentration}
                    onChange={(e) => updateSelectedSample('concentration', e.target.value)}
                    slotProps={{ htmlInput: { style: { textAlign: 'right' } } }}
                  />
                  <TextField
                    label="Factor"
                    type="number"
                    disabled={readOnly}
                    value={selectedSample.factor}
                    onChange={(e) => updateSelectedSample('factor', Number(e.target.value))}
                    slotProps={{ htmlInput: { step: 0.1, style: { textAlign: 'right' } } }}
                  />
                </Box>
                <TextField
                  label="Comments"
                  multiline
                  rows={4}
                  disabled={readOnly}
                  value={selectedSample.comments}
                  onChange={(e) => updateSelectedSample('comments', e.target.value)}
                  fullWidth
                />
              </>
            )}
          </Stack>
        )}

        {rightDockTab === 'sop' && (
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">{method.sopTitle}</Typography>
            <Paper variant="outlined" sx={{ p: 1.5, bgcolor: '#F8F9FC', borderColor: 'divider' }}>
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
            <Typography variant="caption" color="text.secondary">
              Review SOP instructions side-by-side while editing method parameters without switching to a full-screen dialog.
            </Typography>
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
                    p: 1.25,
                    cursor: 'pointer',
                    borderColor: 'error.light',
                    bgcolor: '#FEF2F2',
                    '&:hover': { bgcolor: '#FEE2E2' },
                  }}
                >
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start' }}>
                    <AlertCircle size={15} color="#DC2626" style={{ marginTop: 2, flexShrink: 0 }} />
                    <Box>
                      <Typography variant="body2" color="error.main" sx={{ fontWeight: 500 }}>
                        {iss.message}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Click to jump to field →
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
