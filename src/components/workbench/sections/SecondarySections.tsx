import {
  Alert,
  Box,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import type { MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

interface SectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

export function AccessoriesSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);

  const items: Array<{ key: keyof Pick<MethodRecord['accessories'], 'cellChanger' | 'peltier' | 'autoSampler' | 'sipper' | 'stirrer'>; name: string; impact: string }> = [
    { key: 'cellChanger', name: 'Cell Changer', impact: 'Automatically adds the Cell position column to the Sample Info table' },
    { key: 'peltier', name: 'Peltier Temperature Controller', impact: 'Automatically enables Cell Changer (1/8-cell temperature control mode)' },
    { key: 'autoSampler', name: 'AutoSampler', impact: 'Adds tray position, probe depth, and rinse time columns to the sample table' },
    { key: 'sipper', name: 'Sipper', impact: 'Adds sample draw, delay, and flush time columns to the sample table' },
    { key: 'stirrer', name: 'Magnetic Stirrer', impact: 'Maintains sample homogeneity during measurement at the configured speed' },
  ];

  return (
    <Stack spacing={2} sx={{ maxWidth: 880 }}>
      <Box>
        <Typography variant="subtitle1">Accessories</Typography>
        <Typography variant="body2" color="text.secondary">
          Clearly displays hardware dependencies and sample table column impacts (toggling Cell Changer dynamically shows or hides the Cell column in Sample Info).
        </Typography>
      </Box>

      <Stack spacing={1.25}>
        {items.map((item) => (
          <Paper
            key={item.key}
            variant="outlined"
            sx={{ p: 1.75, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, borderColor: 'divider' }}
          >
            <Box>
              <Typography variant="subtitle2">{item.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {item.impact}
              </Typography>
            </Box>
            <Switch
              disabled={readOnly}
              checked={method.accessories[item.key]}
              onChange={(e) => {
                const checked = e.target.checked;
                mutateActiveMethod((m) => {
                  m.accessories[item.key] = checked;
                  if (item.key === 'peltier' && checked && !m.accessories.cellChanger) {
                    m.accessories.cellChanger = true;
                  }
                });
                if (item.key === 'peltier' && checked && !method.accessories.cellChanger) {
                  notify('Hardware linkage: Enabling Peltier automatically enabled Cell Changer', 'info');
                }
              }}
            />
          </Paper>
        ))}
      </Stack>
    </Stack>
  );
}

export function CorrectionsSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const c = method.correction;
  const isEnergy = method.dataCollection.ordinateType === 'E1' || method.dataCollection.ordinateType === 'E2';
  const disabled = readOnly || isEnergy;

  return (
    <Stack spacing={2} sx={{ maxWidth: 920 }}>
      <Box>
        <Typography variant="subtitle1">Baseline Corrections</Typography>
        <Typography variant="body2" color="text.secondary">
          Unified baseline determination and expiration policy without hidden secondary drawers.
        </Typography>
      </Box>

      {isEnergy && (
        <Alert severity="info">Ordinate mode is currently set to Energy ({method.dataCollection.ordinateType}); baseline corrections are disabled.</Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            Baseline Determination
          </Typography>
          <Stack spacing={1.5}>
            <TextField
              select
              label="Collection Mode"
              disabled={disabled}
              value={c.collectionType}
              onChange={(e) =>
                mutateActiveMethod((m) => {
                  m.correction.collectionType = e.target.value as MethodRecord['correction']['collectionType'];
                })
              }
            >
              <MenuItem value="AlwaysTaskStart">Always at Task Start</MenuItem>
              <MenuItem value="AsRequiredTaskStart">As Required at Task Start</MenuItem>
              <MenuItem value="Import">Import Existing Baseline</MenuItem>
            </TextField>
            <FormControlLabel
              control={
                <Checkbox
                  disabled={disabled}
                  checked={c.use100Baseline && !isEnergy}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.correction.use100Baseline = e.target.checked;
                    })
                  }
                />
              }
              label="100%T / 0A Baseline Correction"
            />
            <FormControlLabel
              control={
                <Checkbox
                  disabled={disabled}
                  checked={c.use0Baseline && !isEnergy}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.correction.use0Baseline = e.target.checked;
                    })
                  }
                />
              }
              label="0%T Dark Baseline Correction"
            />
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            Baseline Expiration
          </Typography>
          <Stack spacing={1.5}>
            <FormControlLabel
              control={
                <Checkbox
                  disabled={disabled}
                  checked={c.neverExpire}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.correction.neverExpire = e.target.checked;
                    })
                  }
                />
              }
              label="Never Expire"
            />
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <TextField
                label="Expires In"
                type="number"
                disabled={disabled || c.neverExpire}
                value={c.expireTime}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.correction.expireTime = Math.max(1, Number(e.target.value) || 1);
                  })
                }
                sx={{ width: 110 }}
                slotProps={{ htmlInput: { min: 1, style: { textAlign: 'right' } } }}
              />
              <TextField
                select
                label="Unit"
                disabled={disabled || c.neverExpire}
                value={c.expireUnit}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.correction.expireUnit = e.target.value as 'hours' | 'days';
                  })
                }
                sx={{ width: 110 }}
              >
                <MenuItem value="hours">Hours</MenuItem>
                <MenuItem value="days">Days</MenuItem>
              </TextField>
            </Stack>
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}

export function OutputOptionsSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const o = method.options;

  return (
    <Stack spacing={2} sx={{ maxWidth: 920 }}>
      <Box>
        <Typography variant="subtitle1">Output & Display Options</Typography>
        <Typography variant="body2" color="text.secondary">
          Consolidates Report Output and Numeric Precision / Interpolation options into a single inline screen.
        </Typography>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            Report & Archiving (Output)
          </Typography>
          <Stack spacing={1.5}>
            <TextField
              select
              label="Report Template"
              disabled={readOnly}
              value={o.reportTemplate}
              onChange={(e) =>
                mutateActiveMethod((m) => {
                  m.options.reportTemplate = e.target.value;
                })
              }
            >
              <MenuItem value="Standard_Quant_Report_v2">Standard_Quant_Report (rev. 2)</MenuItem>
              <MenuItem value="USP_UV_Compliance_Report">USP_UV_Compliance_Report</MenuItem>
              <MenuItem value="Compact_Summary_A4">Compact_Summary_A4</MenuItem>
            </TextField>

            <TextField
              select
              label="Print / Export Frequency"
              disabled={readOnly}
              value={o.printFreq}
              onChange={(e) =>
                mutateActiveMethod((m) => {
                  m.options.printFreq = e.target.value as MethodRecord['options']['printFreq'];
                })
              }
            >
              <MenuItem value="OnDemand">On Demand</MenuItem>
              <MenuItem value="AfterEachSample">After Each Sample</MenuItem>
              <MenuItem value="WhenTaskCompleted">When Task Completed</MenuItem>
            </TextField>

            <FormControlLabel
              control={
                <Checkbox
                  disabled={readOnly}
                  checked={o.saveToDb}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.options.saveToDb = e.target.checked;
                    })
                  }
                />
              }
              label="Print to Database"
            />
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Typography variant="subtitle2" sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            Numeric Precision & Interpolation (Options)
          </Typography>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <RadioGroup
                row
                value={o.precisionMode}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.options.precisionMode = e.target.value as 'Decimal' | 'SigFigs';
                  })
                }
              >
                <FormControlLabel value="Decimal" disabled={readOnly} control={<Radio />} label="Decimal Places" />
                <FormControlLabel value="SigFigs" disabled={readOnly} control={<Radio />} label="Significant Figures" />
              </RadioGroup>
              <TextField
                type="number"
                disabled={readOnly}
                value={o.precisionMode === 'Decimal' ? o.decimalPlaces : o.sigFigs}
                onChange={(e) => {
                  const v = Math.max(0, Math.min(9, Number(e.target.value) || 0));
                  mutateActiveMethod((m) => {
                    if (m.options.precisionMode === 'Decimal') m.options.decimalPlaces = v;
                    else m.options.sigFigs = Math.max(1, v);
                  });
                }}
                sx={{ width: 76 }}
                slotProps={{ htmlInput: { min: 0, max: 9, style: { textAlign: 'right' } } }}
              />
            </Stack>

            <FormControlLabel
              control={
                <Checkbox
                  disabled={readOnly}
                  checked={o.linearInterpolation}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.options.linearInterpolation = e.target.checked;
                    })
                  }
                />
              }
              label="Linear Interpolation Between Points"
            />
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
