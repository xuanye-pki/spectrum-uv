import {
  Box,
  Checkbox,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { MethodRecord, QuantSettings } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

interface BeerLawQuantSectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

export function BeerLawQuantSection({ method, readOnly }: BeerLawQuantSectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const q = method.quant;

  const updateQ = <K extends keyof QuantSettings>(key: K, val: QuantSettings[K]) => {
    mutateActiveMethod((m) => {
      m.quant[key] = val;
    });
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 1080 }}>
      <Box>
        <Typography variant="subtitle1">Beer's Law Quant — Inline Four-Section Configuration</Typography>
        <Typography variant="body2" color="text.secondary">
          Analyte, Quant Parameters, Calibration, and Acceptance Limits expanded into a single scannable view, synced live with the ECharts signal & baseline overlay.
        </Typography>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1fr 1fr' }, gap: 2 }}>
        {/* 1. Analyte */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            1. Analyte & Concentration Units
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <TextField
              id="q-component"
              label="Component Name"
              disabled={readOnly}
              value={q.componentName}
              error={!q.componentName.trim()}
              onChange={(e) => updateQ('componentName', e.target.value)}
              fullWidth
            />
            <TextField
              select
              label="Unit"
              disabled={readOnly}
              value={q.unit}
              onChange={(e) => updateQ('unit', e.target.value)}
              fullWidth
            >
              {['ng/µL', 'mg/mL', 'µg/mL', 'mg/L', 'mol/L', 'ppm', '%'].map((u) => (
                <MenuItem key={u} value={u}>
                  {u}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </Paper>

        {/* 2. Signal & Baseline */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            2. Quant Parameters (Signal & Baseline)
          </Typography>
          <Stack spacing={1.5}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 1.25 }}>
              <TextField
                select
                label="Ordinate Mode"
                disabled={readOnly}
                value={q.ordinateMode}
                onChange={(e) => updateQ('ordinateMode', e.target.value as QuantSettings['ordinateMode'])}
              >
                <MenuItem value="Wavelength">Wavelength</MenuItem>
                <MenuItem value="PeakHeight">Peak Height</MenuItem>
                <MenuItem value="PeakArea">Peak Area</MenuItem>
              </TextField>
              <TextField
                id="q-sig-start"
                label="Start"
                type="number"
                disabled={readOnly}
                value={q.signalStart}
                onChange={(e) => updateQ('signalStart', Number(e.target.value))}
                slotProps={{
                  htmlInput: { style: { textAlign: 'right' } },
                  input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
                }}
              />
              <TextField
                label="End"
                type="number"
                disabled={readOnly || q.ordinateMode === 'Wavelength'}
                value={q.signalEnd}
                onChange={(e) => updateQ('signalEnd', Number(e.target.value))}
                slotProps={{
                  htmlInput: { style: { textAlign: 'right' } },
                  input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
                }}
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: 1.25 }}>
              <TextField
                select
                label="Baseline Mode"
                disabled={readOnly}
                value={q.baselineMode}
                onChange={(e) => updateQ('baselineMode', e.target.value as QuantSettings['baselineMode'])}
              >
                <MenuItem value="None">None</MenuItem>
                <MenuItem value="OnePoint">1-Point Baseline</MenuItem>
                <MenuItem value="TwoPoint">2-Point Baseline</MenuItem>
              </TextField>
              <TextField
                label="Base Point 1"
                type="number"
                disabled={readOnly || q.baselineMode === 'None'}
                value={q.basePoint1}
                onChange={(e) => updateQ('basePoint1', Number(e.target.value))}
                slotProps={{
                  htmlInput: { style: { textAlign: 'right' } },
                  input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
                }}
              />
              <TextField
                label="Base Point 2"
                type="number"
                disabled={readOnly || q.baselineMode !== 'TwoPoint'}
                value={q.basePoint2}
                onChange={(e) => updateQ('basePoint2', Number(e.target.value))}
                slotProps={{
                  htmlInput: { style: { textAlign: 'right' } },
                  input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
                }}
              />
            </Box>
          </Stack>
        </Paper>

        {/* 3. Calibration Model */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            3. Calibration Model & Recalibration
          </Typography>
          <Stack spacing={1.5}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                select
                label="Calibration Type"
                disabled={readOnly}
                value={q.calibrationType}
                onChange={(e) => updateQ('calibrationType', e.target.value as QuantSettings['calibrationType'])}
              >
                <MenuItem value="MultiStandard">Multi-Standard</MenuItem>
                <MenuItem value="SingleStandard">Single Standard</MenuItem>
                <MenuItem value="Factor">Factor</MenuItem>
                <MenuItem value="SlopeIntercept">Slope & Intercept</MenuItem>
              </TextField>

              <TextField
                select
                label="Curve Fit"
                disabled={readOnly || q.calibrationType !== 'MultiStandard'}
                value={q.curveType}
                onChange={(e) => updateQ('curveType', e.target.value as QuantSettings['curveType'])}
              >
                <MenuItem value="Linear">Linear</MenuItem>
                <MenuItem value="Quadratic">Quadratic</MenuItem>
                <MenuItem value="Cubic">Cubic</MenuItem>
              </TextField>
            </Box>

            <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <FormControlLabel
                control={
                  <Checkbox
                    disabled={readOnly}
                    checked={q.forceZero}
                    onChange={(e) => updateQ('forceZero', e.target.checked)}
                  />
                }
                label="Force Zero"
              />
              <FormControlLabel
                control={
                  <Checkbox
                    disabled={readOnly}
                    checked={q.forceRecalibration}
                    onChange={(e) => updateQ('forceRecalibration', e.target.checked)}
                  />
                }
                label="Force Recalibration (days)"
              />
              <TextField
                type="number"
                disabled={readOnly || !q.forceRecalibration}
                value={q.recalDays}
                onChange={(e) => updateQ('recalDays', Math.max(1, Number(e.target.value) || 1))}
                sx={{ width: 82 }}
                slotProps={{ htmlInput: { min: 1, max: 365, style: { textAlign: 'right' } } }}
              />
            </Stack>
          </Stack>
        </Paper>

        {/* 4. Acceptance Limits */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            4. Acceptance Criteria (Limits)
          </Typography>
          <Stack spacing={1.25}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <FormControlLabel
                control={<Checkbox disabled={readOnly} checked={q.checkR2} onChange={(e) => updateQ('checkR2', e.target.checked)} />}
                label="Determination Coefficient (R² ≥)"
              />
              <TextField
                id="q-r2-limit"
                type="number"
                disabled={readOnly || !q.checkR2}
                value={q.r2Limit}
                error={q.checkR2 && (q.r2Limit <= 0 || q.r2Limit > 1)}
                onChange={(e) => updateQ('r2Limit', Number(e.target.value))}
                sx={{ width: 110 }}
                slotProps={{ htmlInput: { step: 0.001, style: { textAlign: 'right' } } }}
              />
            </Stack>

            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <FormControlLabel
                control={<Checkbox disabled={readOnly} checked={q.checkStdTol} onChange={(e) => updateQ('checkStdTol', e.target.checked)} />}
                label="Standard Tolerance (±%)"
              />
              <TextField
                type="number"
                disabled={readOnly || !q.checkStdTol}
                value={q.stdTolLimit}
                onChange={(e) => updateQ('stdTolLimit', Number(e.target.value))}
                sx={{ width: 110 }}
                slotProps={{ htmlInput: { step: 0.5, style: { textAlign: 'right' } } }}
              />
            </Stack>

            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <FormControlLabel
                control={<Checkbox disabled={readOnly} checked={q.checkCtlTol} onChange={(e) => updateQ('checkCtlTol', e.target.checked)} />}
                label="Control Sample Tolerance (±%)"
              />
              <TextField
                type="number"
                disabled={readOnly || !q.checkCtlTol}
                value={q.ctlTolLimit}
                onChange={(e) => updateQ('ctlTolLimit', Number(e.target.value))}
                sx={{ width: 110 }}
                slotProps={{ htmlInput: { step: 0.5, style: { textAlign: 'right' } } }}
              />
            </Stack>

            <FormControlLabel
              control={<Checkbox disabled={readOnly} checked={q.allowExtrapolation} onChange={(e) => updateQ('allowExtrapolation', e.target.checked)} />}
              label="Allow Extrapolation Beyond Calibration Range"
            />
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
