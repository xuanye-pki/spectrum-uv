import { Box, Button, Checkbox, Divider, FormControlLabel, Stack, Typography } from '@mui/material';
import { quantInputs, QuantSettingsSchema, type QuantInput, type MethodRecord, type QuantSettings } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  FormCardGrid,
  FormCheckInputRow,
  FormInput,
  FormSectionCard,
  FormSelect,
} from '@/components/form';

const pair = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  gap: 1.25,
  '@container (min-width: 294px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
};

const signalRow = {
  ...pair,
  '& > :first-child': { gridColumn: '1 / -1' },
  '@container (min-width: 410px)': {
    gridTemplateColumns: 'minmax(150px, 1.4fr) repeat(2, minmax(0, 1fr))',
    '& > :first-child': { gridColumn: 'auto' },
  },
};

interface BeerLawQuantSectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

const CONCENTRATION_UNITS = ['ng/µL', 'mg/mL', 'µg/mL', 'mg/L', 'mol/L', 'ppm', '%'].map((u) => ({
  value: u,
  label: u,
}));

export function BeerLawQuantSection({ method, readOnly }: BeerLawQuantSectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const q = method.quant;
  const setSection = useWorkbenchStore(s => s.setActiveSection);

  const updateQ = <K extends keyof QuantSettings>(key: K, val: QuantSettings[K]) => {
    mutateActiveMethod((m) => {
      m.quant[key] = val;
      const drafts = m.quantDrafts;
      if (!drafts) return;
      if (m.quant.ordinateMode === 'Wavelength') delete drafts.signalEnd;
      if (m.quant.baselineMode === 'None') delete drafts.basePoint1;
      if (m.quant.baselineMode !== 'TwoPoint') delete drafts.basePoint2;
      if (!m.quant.forceRecalibration) delete drafts.recalDays;
      if (!m.quant.checkR2) delete drafts.r2Limit;
      if (!m.quant.checkStdTol) delete drafts.stdTolLimit;
      if (!m.quant.checkCtlTol) delete drafts.ctlTolLimit;
    });
  };

  function numeric(key: QuantInput) {
    const raw = method.quantDrafts?.[key];
    const [id, , range] = quantInputs[key];
    return {
      id,
      value: raw ?? q[key],
      error: raw !== undefined ? range : undefined,
      onValueChange: (text: string) => mutateActiveMethod(m => {
        const value = Number(text);
        if (text.trim() && QuantSettingsSchema.shape[key].safeParse(value).success) {
          m.quant[key] = value;
          delete m.quantDrafts?.[key];
        } else {
          m.quantDrafts ??= {};
          m.quantDrafts[key] = text;
        }
      }),
    };
  }

  function wavelength(key: QuantInput) {
    const { onValueChange, ...input } = numeric(key);
    return { ...input, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onValueChange(event.target.value) };
  }

  return (
    <Stack spacing={2} sx={{ maxWidth: 1080 }}>
      <Typography variant="h2">Beer&apos;s Law Quant</Typography>

      <FormCardGrid sx={{ alignItems: 'start' }}>
        {/* 1. Analyte */}
        <FormSectionCard title="1. Analyte & Concentration Units" contentSx={{ containerType: 'inline-size' }}>
          <Box sx={pair}>
            <FormInput
              id="q-component"
              label="Component Name"
              required
              disabled={readOnly}
              value={q.componentName}
              error={!q.componentName.trim() ? 'Required' : false}
              onChange={(e) => updateQ('componentName', e.target.value)}
            />
            <FormSelect
              label="Concentration Unit"
              disabled={readOnly}
              value={q.unit}
              options={CONCENTRATION_UNITS}
              onChange={(u) => updateQ('unit', u)}
            />
          </Box>
        </FormSectionCard>

        {/* 2. Signal & Baseline */}
        <FormSectionCard title="2. Signal & Baseline" contentSx={{ containerType: 'inline-size' }}>
          <Box sx={q.ordinateMode === 'Wavelength' ? pair : signalRow}>
            <FormSelect
              label="Ordinate Mode"
              disabled={readOnly}
              value={q.ordinateMode}
              options={[
                { value: 'Wavelength', label: 'Wavelength' },
                { value: 'PeakHeight', label: 'Peak Height' },
                { value: 'PeakArea', label: 'Peak Area' },
              ]}
              onChange={(val) => updateQ('ordinateMode', val)}
            />
            <FormInput
              label={q.ordinateMode === 'Wavelength' ? 'Wavelength' : 'Signal Start'}
              type="number"
              unit="nm"
              disabled={readOnly}
              {...wavelength('signalStart')}
            />
            {q.ordinateMode !== 'Wavelength' && <FormInput
              label="Signal End"
              type="number"
              unit="nm"
              disabled={readOnly}
              {...wavelength('signalEnd')}
            />}
          </Box>

          <Box sx={q.baselineMode === 'None' ? {} : q.baselineMode === 'OnePoint' ? pair : signalRow}>
            <FormSelect
              label="Baseline Mode"
              disabled={readOnly}
              value={q.baselineMode}
              options={[
                { value: 'None', label: 'None' },
                { value: 'OnePoint', label: '1-Point Baseline' },
                { value: 'TwoPoint', label: '2-Point Baseline' },
              ]}
              onChange={(val) => updateQ('baselineMode', val)}
            />
            {q.baselineMode !== 'None' && <FormInput
              label="Base Point 1"
              type="number"
              unit="nm"
              disabled={readOnly}
              {...wavelength('basePoint1')}
            />}
            {q.baselineMode === 'TwoPoint' && <FormInput
              label="Base Point 2"
              type="number"
              unit="nm"
              disabled={readOnly}
              {...wavelength('basePoint2')}
            />}
          </Box>
        </FormSectionCard>

        {/* 3. Calibration Model */}
        <FormSectionCard title="3. Calibration Model" contentSx={{ containerType: 'inline-size' }} meta={
          <Button size="small" onClick={() => setSection('calibration')}>Open Calibration</Button>
        }>
          <Box sx={q.calibrationType === 'MultiStandard' ? pair : {}}>
            <FormSelect
              label="Calibration Type"
              disabled={readOnly}
              value={q.calibrationType}
              options={[
                { value: 'MultiStandard', label: 'Multi-Standard' },
                { value: 'SingleStandard', label: 'Single Standard' },
                { value: 'Factor', label: 'Factor' },
                { value: 'SlopeIntercept', label: 'Slope & Intercept' },
              ]}
              onChange={(val) => updateQ('calibrationType', val)}
            />

            {q.calibrationType === 'MultiStandard' && <FormSelect
              label="Curve Fit"
              disabled={readOnly}
              value={q.curveType}
              options={[
                { value: 'Linear', label: 'Linear' },
                { value: 'Quadratic', label: 'Quadratic' },
                { value: 'Cubic', label: 'Cubic' },
              ]}
              onChange={(val) => updateQ('curveType', val)}
            />}
          </Box>

          <Divider />

          <Stack spacing={0.75}>
            <FormControlLabel
              control={
                <Checkbox
                  disabled={readOnly || q.calibrationType !== 'MultiStandard'}
                  checked={q.calibrationType === 'MultiStandard' ? q.forceZero : q.calibrationType !== 'SlopeIntercept'}
                  onChange={(e) => updateQ('forceZero', e.target.checked)}
                />
              }
              label="Force Zero"
            />
            <FormCheckInputRow
              label="Force Recalibration"
              disabled={readOnly}
              checked={q.forceRecalibration}
              onCheckedChange={(checked) => updateQ('forceRecalibration', checked)}
              {...numeric('recalDays')}
              unit="days"
              min={1}
              max={365}
              inputWidth={112}
            />
          </Stack>
        </FormSectionCard>

        {/* 4. Acceptance Limits */}
        <FormSectionCard title="4. Acceptance Criteria">
          <Stack spacing={0.75} divider={<Divider flexItem />}>
            <FormCheckInputRow
              label="Determination Coefficient (R²)"
              disabled={readOnly}
              checked={q.checkR2}
              onCheckedChange={(checked) => updateQ('checkR2', checked)}
              {...numeric('r2Limit')}
              prefix="≥"
              step={0.001}
              inputWidth={118}
            />

            <FormCheckInputRow
              label="Standard Tolerance"
              disabled={readOnly}
              checked={q.checkStdTol}
              onCheckedChange={(checked) => updateQ('checkStdTol', checked)}
              {...numeric('stdTolLimit')}
              prefix="±"
              unit="%"
              step={0.5}
              inputWidth={118}
            />

            <FormCheckInputRow
              label="Control Sample Tolerance"
              disabled={readOnly}
              checked={q.checkCtlTol}
              onCheckedChange={(checked) => updateQ('checkCtlTol', checked)}
              {...numeric('ctlTolLimit')}
              prefix="±"
              unit="%"
              step={0.5}
              inputWidth={118}
            />

            <Box sx={{ pt: 0.25 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    disabled={readOnly}
                    checked={q.allowExtrapolation}
                    onChange={(e) => updateQ('allowExtrapolation', e.target.checked)}
                  />
                }
                label="Allow Extrapolation Beyond Calibration Range"
              />
            </Box>
          </Stack>
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
