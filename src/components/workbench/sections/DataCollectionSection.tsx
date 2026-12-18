import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  InputAdornment,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { AlertTriangle, Clock, Plus } from 'lucide-react';
import { SCAN_SPEED_INTERVALS, type MethodRecord, type OrdinateType } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

interface DataCollectionSectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

export function DataCollectionSection({ method, readOnly }: DataCollectionSectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);
  const [wlInput, setWlInput] = useState('');

  const dc = method.dataCollection;
  const isEnergy = dc.ordinateType === 'E1' || dc.ordinateType === 'E2';
  const isWavelength = method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant';
  const intervals = SCAN_SPEED_INTERVALS[dc.scanSpeed] ?? [1.0];
  const estPoints = isWavelength ? dc.wavelengths.length : Math.max(1, Math.floor((dc.end - dc.start) / (dc.interval || 1)) + 1);
  const estSeconds = isWavelength ? dc.wavelengths.length * 1.5 : Math.max(1, ((dc.end - dc.start) / (dc.scanSpeed || 480)) * 60);

  const handleAddWavelengths = () => {
    const nums = wlInput
      .split(/[,，\s]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 190 && n <= 1100);
    if (nums.length === 0) {
      notify('Enter valid wavelengths between 190 and 1100 nm (comma-separated supported)', 'warning');
      return;
    }
    mutateActiveMethod((m) => {
      m.dataCollection.wavelengths = Array.from(new Set([...m.dataCollection.wavelengths, ...nums])).sort((a, b) => a - b);
    });
    setWlInput('');
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 1080 }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
        <Box>
          <Typography variant="h2">Data Collection</Typography>
          <Typography variant="body2" color="text.secondary">
            Inline multi-section form replacing nested touch dialogs: edit scan range, ordinate, optics, lamps, and cycles in one view with live ECharts feedback.
          </Typography>
        </Box>
        <Paper
          variant="outlined"
          className="tabular-nums"
          sx={{ px: 1.5, py: 0.75, display: 'flex', alignItems: 'center', gap: 1.5, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}
        >
          <Clock size={14} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="body2">
            Est. Points: <strong>{estPoints}</strong>
          </Typography>
          <Divider orientation="vertical" flexItem />
          <Typography variant="body2">
            Est. Scan Time: <strong>{estSeconds.toFixed(1)} s</strong>
          </Typography>
        </Paper>
      </Stack>

      {isEnergy && (
        <Alert severity="warning" icon={<AlertTriangle size={16} />} sx={{ py: 0.5 }}>
          Linked rule: Energy ordinate mode (<strong>{dc.ordinateType}</strong>) automatically disables 100%T / 0%T baseline corrections and skips AutoZero.
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1fr 1fr' }, gap: 2 }}>
        {/* Card 1: Range / Wavelengths + Ordinate */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2">{isWavelength ? '1. Wavelength List & Ordinate' : '1. Scan Range & Ordinate'}</Typography>
            <Typography variant="caption" color="text.secondary">
              Range 190 – 1100 nm
            </Typography>
          </Stack>

          <Stack spacing={2}>
            {isWavelength ? (
              <Stack spacing={1.25}>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                  {dc.wavelengths.map((wl, i) => (
                    <Chip
                      key={wl}
                      label={`${wl} nm`}
                      onDelete={
                        readOnly
                          ? undefined
                          : () =>
                              mutateActiveMethod((m) => {
                                m.dataCollection.wavelengths.splice(i, 1);
                              })
                      }
                      className="tabular-nums"
                    />
                  ))}
                </Stack>
                <Stack direction="row" spacing={1}>
                  <TextField
                    disabled={readOnly}
                    placeholder="Add wavelength(s), e.g. 230, 340 and press Enter"
                    value={wlInput}
                    onChange={(e) => setWlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddWavelengths();
                      }
                    }}
                    fullWidth
                  />
                  <Button variant="outlined" startIcon={<Plus size={14} />} disabled={readOnly} onClick={handleAddWavelengths}>
                    Add
                  </Button>
                </Stack>
              </Stack>
            ) : (
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                <TextField
                  id="dc-start"
                  label="Start Wavelength"
                  type="number"
                  disabled={readOnly}
                  value={dc.start}
                  error={dc.start < 190 || dc.start > 1100}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.dataCollection.start = Number(e.target.value);
                    })
                  }
                  slotProps={{
                    htmlInput: { min: 190, max: 1100, style: { textAlign: 'right' } },
                    input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
                  }}
                />
                <TextField
                  id="dc-end"
                  label="End Wavelength"
                  type="number"
                  disabled={readOnly}
                  value={dc.end}
                  error={dc.end <= dc.start || dc.end > 1100}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.dataCollection.end = Number(e.target.value);
                    })
                  }
                  slotProps={{
                    htmlInput: { min: 190, max: 1100, style: { textAlign: 'right' } },
                    input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
                  }}
                />
              </Box>
            )}

            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                Ordinate Mode
              </Typography>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                disabled={readOnly}
                value={dc.ordinateType}
                onChange={(_, val: OrdinateType | null) => {
                  if (!val) return;
                  mutateActiveMethod((m) => {
                    m.dataCollection.ordinateType = val;
                    if (val === 'E1' || val === 'E2') {
                      m.correction.use100Baseline = false;
                      m.correction.use0Baseline = false;
                    }
                  });
                }}
              >
                <ToggleButton value="Absorbance">A</ToggleButton>
                <ToggleButton value="Transmittance">%T</ToggleButton>
                <ToggleButton value="Reflectance">%R</ToggleButton>
                <ToggleButton value="E1">E1</ToggleButton>
                <ToggleButton value="E2">E2</ToggleButton>
              </ToggleButtonGroup>
            </Box>
          </Stack>
        </Paper>

        {/* Card 2: Optics & Acquisition */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2">2. Optics & Acquisition</Typography>
            <Typography variant="caption" color="text.secondary">
              Speed constrains data interval
            </Typography>
          </Stack>

          <Stack spacing={2}>
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                Slit Width (nm)
              </Typography>
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                disabled={readOnly}
                value={dc.slitWidth}
                onChange={(_, val: number | null) => {
                  if (val === null) return;
                  mutateActiveMethod((m) => {
                    m.dataCollection.slitWidth = val;
                  });
                }}
              >
                {[0.5, 1.0, 2.0, 5.0, 20.0].map((slit) => (
                  <ToggleButton key={slit} value={slit} className="tabular-nums">
                    {slit.toFixed(1)}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                select
                label="Scan Speed"
                disabled={readOnly}
                value={dc.scanSpeed}
                onChange={(e) => {
                  const speed = Number(e.target.value);
                  mutateActiveMethod((m) => {
                    m.dataCollection.scanSpeed = speed;
                    const allowed = SCAN_SPEED_INTERVALS[speed] ?? [1.0];
                    if (!allowed.includes(m.dataCollection.interval)) {
                      m.dataCollection.interval = allowed[0];
                    }
                  });
                }}
              >
                {Object.keys(SCAN_SPEED_INTERVALS).map((sp) => (
                  <MenuItem key={sp} value={Number(sp)} className="tabular-nums">
                    {sp} nm/min
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                label="Data Interval"
                disabled={readOnly}
                value={dc.interval}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.interval = Number(e.target.value);
                  })
                }
              >
                {intervals.map((iv) => (
                  <MenuItem key={iv} value={iv} className="tabular-nums">
                    {iv.toFixed(2)} nm
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          </Stack>
        </Paper>

        {/* Card 3: Lamps */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2">3. Lamps</Typography>
            <Typography variant="caption" color="text.secondary">
              {dc.isUVLamp && dc.isVisibleLamp ? 'Auto UV + Visible' : dc.isUVLamp ? 'UV Only' : dc.isVisibleLamp ? 'Visible Only' : 'Off'}
            </Typography>
          </Stack>

          <Stack spacing={1.5}>
            <Stack direction="row" spacing={3}>
              <FormControlLabel
                control={
                  <Switch
                    disabled={readOnly}
                    checked={dc.isUVLamp}
                    onChange={(e) =>
                      mutateActiveMethod((m) => {
                        m.dataCollection.isUVLamp = e.target.checked;
                      })
                    }
                  />
                }
                label="UV Lamp (Deuterium)"
              />
              <FormControlLabel
                control={
                  <Switch
                    disabled={readOnly}
                    checked={dc.isVisibleLamp}
                    onChange={(e) =>
                      mutateActiveMethod((m) => {
                        m.dataCollection.isVisibleLamp = e.target.checked;
                      })
                    }
                  />
                }
                label="Visible Lamp (Tungsten)"
              />
            </Stack>

            <TextField
              id="dc-switch-wl"
              label="Lamp Changeover Wavelength"
              type="number"
              disabled={readOnly || !(dc.isUVLamp && dc.isVisibleLamp)}
              value={dc.lampChangeOverWavelength}
              error={dc.isUVLamp && dc.isVisibleLamp && (dc.lampChangeOverWavelength < 290 || dc.lampChangeOverWavelength > 370)}
              onChange={(e) =>
                mutateActiveMethod((m) => {
                  m.dataCollection.lampChangeOverWavelength = Number(e.target.value);
                })
              }
              sx={{ maxWidth: 260 }}
              slotProps={{
                htmlInput: { step: 0.1, style: { textAlign: 'right' } },
                input: { endAdornment: <InputAdornment position="end">nm</InputAdornment> },
              }}
            />
          </Stack>
        </Paper>

        {/* Card 4: Cycles */}
        <Paper variant="outlined" sx={{ p: 2, borderColor: 'divider' }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle2">4. Cycles</Typography>
            <Typography variant="caption" color="text.secondary">
              Continuous or timed repeat scans
            </Typography>
          </Stack>

          <Stack spacing={1.5}>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
              <TextField
                label="Cycle Count"
                type="number"
                disabled={readOnly}
                value={dc.cycleCount}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.cycleCount = Math.max(1, Number(e.target.value) || 1);
                  })
                }
                sx={{ width: 110 }}
                slotProps={{ htmlInput: { min: 1, max: 999, style: { textAlign: 'right' } } }}
              />
              <RadioGroup
                row
                value={dc.cycleASAP ? 'asap' : 'interval'}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.cycleASAP = e.target.value === 'asap';
                  })
                }
              >
                <FormControlLabel value="asap" disabled={readOnly} control={<Radio />} label="As fast as possible" />
                <FormControlLabel value="interval" disabled={readOnly} control={<Radio />} label="Timed Interval" />
              </RadioGroup>
            </Stack>

            {!dc.cycleASAP && (
              <Stack direction="row" spacing={1.5}>
                <TextField
                  label="Interval"
                  type="number"
                  disabled={readOnly}
                  value={dc.cycleInterval}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.dataCollection.cycleInterval = Math.max(1, Number(e.target.value) || 1);
                    })
                  }
                  sx={{ width: 120 }}
                  slotProps={{ htmlInput: { min: 1, style: { textAlign: 'right' } } }}
                />
                <TextField
                  select
                  label="Unit"
                  disabled={readOnly}
                  value={dc.cycleTimeUnit}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.dataCollection.cycleTimeUnit = e.target.value as 's' | 'min';
                    })
                  }
                  sx={{ width: 110 }}
                >
                  <MenuItem value="s">Seconds (s)</MenuItem>
                  <MenuItem value="min">Minutes (min)</MenuItem>
                </TextField>
              </Stack>
            )}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
