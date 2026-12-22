import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Box, Button, Checkbox, FormControlLabel, Stack } from '@mui/material';
import { Check, RotateCcw, Undo2 } from 'lucide-react';
import type {
  InstrumentRecord,
  ManualControlSetting,
  OrdinateModeOption,
} from '@/contracts';
import { getInstrumentCapabilities } from '@/contracts';
import {
  FormCardGrid,
  FormField,
  FormInput,
  FormSectionCard,
  FormSelect,
  FormSwitchRow,
} from '@/components/form';

interface ManualControlSectionProps {
  instrument: InstrumentRecord;
  setting: ManualControlSetting;
  preAlignWavelength?: number;
  interlocked?: boolean;
  onApply: (setting: ManualControlSetting) => Promise<boolean>;
  onAutoZero: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const ORDINATE_OPTIONS: Array<{ value: OrdinateModeOption; label: string }> = [
  { value: 'A', label: 'A (Absorbance)' },
  { value: '%T', label: '%T (Transmittance)' },
  { value: 'E1', label: 'E1 (Sample Energy)' },
  { value: 'E2', label: 'E2 (Reference Energy)' },
  { value: '%R', label: '%R (Reflectance)' },
];

function validateWavelengthRange(raw: string, label: string): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, error: 'Required' };
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return { value: null, error: `${label} must be a valid number.` };
  if (num < 190 || num > 1100) return { value: null, error: '190–1100 nm' };
  return { value: num };
}

export function ManualControlSection({
  instrument,
  setting,
  preAlignWavelength,
  interlocked = false,
  onApply,
  onAutoZero,
  onDirtyChange,
}: ManualControlSectionProps) {
  const idPrefix = useId();
  const [draft, setDraft] = useState<ManualControlSetting>(setting);
  const [wavelengthText, setWavelengthText] = useState<string>(String(setting.wavelengthNm));
  const [lampChangeText, setLampChangeText] = useState<string>(String(setting.lampChangeNm));
  const [applying, setApplying] = useState(false);
  const savedWavelengthRef = useRef(
    setting.wavelengthNm >= 190
      ? String(setting.wavelengthNm)
      : preAlignWavelength && preAlignWavelength >= 190
        ? String(preAlignWavelength)
        : '260'
  );
  const prevSettingRef = useRef<ManualControlSetting>(setting);

  useEffect(() => {
    if (preAlignWavelength && preAlignWavelength >= 190) {
      savedWavelengthRef.current = String(preAlignWavelength);
    }
  }, [preAlignWavelength]);

  useEffect(() => {
    // React 19 <Activity> re-runs effects when revealing a hidden workspace.
    // Only reset local edits when the backing instrument setting actually changes.
    if (prevSettingRef.current === setting) return;
    prevSettingRef.current = setting;
    setDraft(setting);
    setWavelengthText(String(setting.wavelengthNm));
    setLampChangeText(String(setting.lampChangeNm));
    if (!setting.alignmentMode && setting.wavelengthNm >= 190) {
      savedWavelengthRef.current = String(setting.wavelengthNm);
    }
  }, [setting]);

  const caps = useMemo(() => getInstrumentCapabilities(instrument.subType), [instrument.subType]);
  const isEnergyMode = draft.ordinateMode === 'E1' || draft.ordinateMode === 'E2';

  const wavelengthCheck = draft.alignmentMode
    ? { value: 0, error: undefined }
    : validateWavelengthRange(wavelengthText, 'Wavelength');
  const lampChangeCheck = validateWavelengthRange(lampChangeText, 'Lamp Changeover');
  const hasErrors = Boolean(wavelengthCheck.error || lampChangeCheck.error);

  const isDirty = useMemo(() => {
    if (draft.ordinateMode !== setting.ordinateMode) return true;
    if (draft.slitWidthNm !== setting.slitWidthNm) return true;
    if (draft.responseTimeSec !== setting.responseTimeSec) return true;
    if (draft.alignmentMode !== setting.alignmentMode) return true;
    if (draft.uvLampOn !== setting.uvLampOn) return true;
    if (draft.visibleLampOn !== setting.visibleLampOn) return true;
    if (draft.baseline100T !== setting.baseline100T) return true;
    if (draft.baseline0T !== setting.baseline0T) return true;
    if (!draft.alignmentMode && wavelengthText.trim() !== String(setting.wavelengthNm)) return true;
    if (lampChangeText.trim() !== String(setting.lampChangeNm)) return true;
    return false;
  }, [draft, setting, wavelengthText, lampChangeText]);

  const disabledAll = applying || interlocked;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const handleAlignmentChange = (checked: boolean) => {
    if (checked) {
      if (wavelengthText.trim() && Number(wavelengthText) > 0) {
        savedWavelengthRef.current = wavelengthText.trim();
      }
      setDraft((prev) => ({ ...prev, alignmentMode: true, wavelengthNm: 0 }));
      setWavelengthText('0');
    } else {
      const restored = savedWavelengthRef.current || '260';
      setDraft((prev) => ({
        ...prev,
        alignmentMode: false,
        wavelengthNm: Number(restored) || 260,
      }));
      setWavelengthText(restored);
    }
  };

  const handleReset = () => {
    setDraft(setting);
    setWavelengthText(String(setting.wavelengthNm));
    setLampChangeText(String(setting.lampChangeNm));
  };

  const handleApply = async () => {
    if (wavelengthCheck.error) {
      document.getElementById(`${idPrefix}-wavelength`)?.focus();
      return;
    }
    if (lampChangeCheck.error) {
      document.getElementById(`${idPrefix}-lamp-change`)?.focus();
      return;
    }
    setApplying(true);
    try {
      await onApply({
        ...draft,
        wavelengthNm: wavelengthCheck.value ?? 0,
        lampChangeNm: lampChangeCheck.value ?? setting.lampChangeNm,
      });
    } finally {
      setApplying(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 1 }}
      >
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          {isDirty && (
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                px: 0.75,
                height: 20,
                borderRadius: 'var(--wb-radius)',
                bgcolor: 'var(--wb-warning-bg)',
                color: 'var(--wb-warning)',
                fontSize: 12,
                fontWeight: 500,
              }}
            >
              <Box component="i" className="wb-dot warning" aria-hidden="true" />
              Modified
            </Box>
          )}
        </Stack>

        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<Undo2 size={14} />}
            disabled={!isDirty || disabledAll}
            onClick={handleReset}
          >
            Reset
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<RotateCcw size={14} />}
            disabled={isEnergyMode || disabledAll}
            onClick={() => void onAutoZero()}
          >
            AutoZero
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<Check size={14} />}
            disabled={!isDirty || hasErrors || disabledAll}
            onClick={() => void handleApply()}
          >
            {applying ? 'Applying…' : 'Apply'}
          </Button>
        </Stack>
      </Stack>

      <FormCardGrid>
        <FormSectionCard step={1} title="Optical Settings" meta={instrument.subType}>
          <Box sx={{ containerType: 'inline-size', width: '100%' }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr)',
                gap: 1.5,
                '@container (min-width: 360px)': {
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                },
              }}
            >
              <FormField
                label="Wavelength"
                htmlFor={`${idPrefix}-wavelength`}
                required={!draft.alignmentMode}
                error={wavelengthCheck.error}
                hint={draft.alignmentMode ? 'Locked at 0 nm in Alignment Mode' : '190–1100 nm'}
              >
                <FormInput
                  id={`${idPrefix}-wavelength`}
                  type="number"
                  unit="nm"
                  min={190}
                  max={1100}
                  step={0.1}
                  error={Boolean(wavelengthCheck.error)}
                  disabled={draft.alignmentMode || disabledAll}
                  value={wavelengthText}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setWavelengthText(nextRaw);
                    if (nextRaw.trim() && Number(nextRaw) > 0) {
                      savedWavelengthRef.current = nextRaw.trim();
                    }
                  }}
                />
              </FormField>

              <FormField label="Ordinate Mode" htmlFor={`${idPrefix}-ordinate`}>
                <FormSelect<OrdinateModeOption>
                  id={`${idPrefix}-ordinate`}
                  value={draft.ordinateMode}
                  disabled={disabledAll}
                  options={ORDINATE_OPTIONS}
                  onChange={(val) => setDraft((prev) => ({ ...prev, ordinateMode: val }))}
                />
              </FormField>

              <FormField label="Slit Width" htmlFor={`${idPrefix}-slit`}>
                <FormSelect<number>
                  id={`${idPrefix}-slit`}
                  value={draft.slitWidthNm}
                  disabled={disabledAll}
                  options={caps.slitOptions.map((opt) => ({ value: opt.value, label: opt.label }))}
                  onChange={(val) => setDraft((prev) => ({ ...prev, slitWidthNm: val }))}
                />
              </FormField>

              <FormField label="Response Time" htmlFor={`${idPrefix}-response`}>
                <FormSelect<number>
                  id={`${idPrefix}-response`}
                  value={draft.responseTimeSec}
                  disabled={disabledAll}
                  options={caps.responseTimeOptions.map((sec) => ({ value: sec, label: `${sec} s` }))}
                  onChange={(val) => setDraft((prev) => ({ ...prev, responseTimeSec: val }))}
                />
              </FormField>
            </Box>
          </Box>
        </FormSectionCard>

        <FormSectionCard step={2} title="Lamps & Alignment">
          <FormSwitchRow
            label="Alignment Mode (0 nm)"
            checked={draft.alignmentMode}
            disabled={disabledAll}
            tooltip="Moves the monochromator to zero-order white light (0 nm) for cuvette or fiber alignment."
            onChange={handleAlignmentChange}
          />

          <Stack direction="row" spacing={2}>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.uvLampOn}
                  disabled={disabledAll}
                  onChange={(e) => setDraft((prev) => ({ ...prev, uvLampOn: e.target.checked }))}
                />
              }
              label="UV Lamp (D2) On"
            />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.visibleLampOn}
                  disabled={disabledAll}
                  onChange={(e) => setDraft((prev) => ({ ...prev, visibleLampOn: e.target.checked }))}
                />
              }
              label="Visible Lamp (W) On"
            />
          </Stack>

          <FormField
            label="Lamp Changeover"
            htmlFor={`${idPrefix}-lamp-change`}
            required
            error={lampChangeCheck.error}
            hint="190–1100 nm"
          >
            <FormInput
              id={`${idPrefix}-lamp-change`}
              type="number"
              unit="nm"
              min={190}
              max={1100}
              step={1}
              error={Boolean(lampChangeCheck.error)}
              disabled={disabledAll}
              value={lampChangeText}
              onChange={(e) => setLampChangeText(e.target.value)}
            />
          </FormField>
        </FormSectionCard>

        <FormSectionCard
          step={3}
          title="Baseline Corrections"
          meta={isEnergyMode ? 'Disabled in E1/E2' : undefined}
        >
          <Stack spacing={0.5}>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.baseline100T}
                  disabled={isEnergyMode || disabledAll}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      baseline100T: e.target.checked,
                      baseline0T: e.target.checked ? prev.baseline0T : false,
                    }))
                  }
                />
              }
              label="100%T / 0A Baseline Correction"
            />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.baseline0T}
                  disabled={isEnergyMode || disabledAll}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      baseline0T: e.target.checked,
                      baseline100T: e.target.checked ? true : prev.baseline100T,
                    }))
                  }
                />
              }
              label="0%T / Blocked Beam Correction"
            />
          </Stack>
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
