import { useId, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { Cpu, Network, X } from 'lucide-react';
import type {
  AutoSamplerModelId,
  CellChangerModelCode,
  InstrumentAccessoryDescriptor,
  InstrumentConnectionType,
  InstrumentDeviceSource,
  InstrumentRecord,
  RegisterInstrumentInput,
  TemperatureControllerKind,
  TestConnectionResult,
  UpdateInstrumentInput,
} from '@/contracts';
import { CELL_CHANGER_MODEL_LABELS, getInstrumentCapabilities } from '@/contracts';
import type { InstrumentSubType } from '@/schemas/methodSchema';
import { FormField, FormInput, FormSegmented, FormSelect } from '@/components/form';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { AccessoryTag } from '../InstrumentBadges';

interface InstrumentRegistrationDialogProps {
  open: boolean;
  instrument: InstrumentRecord | null;
  onClose: () => void;
}

const INSTRUMENT_MODELS: Array<{ value: InstrumentSubType; label: string }> = [
  { value: 'Lambda 365+', label: 'Lambda 365+' },
  { value: 'Lambda 365', label: 'Lambda 365' },
  { value: 'Lambda 35 Peak', label: 'Lambda 35 Peak' },
];

const PELTIER_KINDS: Array<{ value: TemperatureControllerKind; label: string }> = [
  { value: 'PTCK', label: 'PTCK Peltier' },
  { value: 'Routine', label: 'Routine Peltier' },
];

const CELL_CHANGER_OPTIONS: Array<{ value: CellChangerModelCode; label: string }> = [
  { value: 1, label: CELL_CHANGER_MODEL_LABELS[1] },
  { value: 5, label: CELL_CHANGER_MODEL_LABELS[5] },
  { value: 6, label: CELL_CHANGER_MODEL_LABELS[6] },
  { value: 8, label: CELL_CHANGER_MODEL_LABELS[8] },
];

function buildSimulatorAccessories(opts: {
  subType: InstrumentSubType;
  peltier: boolean;
  peltierKind: TemperatureControllerKind;
  cellChanger: boolean;
  cellChangerType: CellChangerModelCode;
  autoSampler: boolean;
  autoSamplerModel: AutoSamplerModelId;
  sipper: boolean;
  stirrer: boolean;
}): InstrumentAccessoryDescriptor[] {
  const list: InstrumentAccessoryDescriptor[] = [];
  if (opts.peltier) {
    list.push({
      type: 'Peltier',
      name: opts.peltierKind === 'PTCK' ? 'PTCK Peltier Controller' : 'Routine Peltier',
      connected: true,
      peltierKind: opts.peltierKind,
    });
  }
  if (opts.cellChanger) {
    list.push({
      type: 'CellChanger',
      name: CELL_CHANGER_MODEL_LABELS[opts.cellChangerType],
      connected: true,
      cellChangerType: opts.cellChangerType,
    });
  }
  if (opts.autoSampler) {
    const caps = getInstrumentCapabilities(opts.subType);
    const model: AutoSamplerModelId =
      !caps.supportsAutoSamplerS10 && opts.autoSamplerModel === 'S10' ? 'S25' : opts.autoSamplerModel;
    list.push({
      type: 'AutoSampler',
      name: `${model} Autosampler`,
      connected: true,
      autoSamplerModel: model,
    });
  }
  if (opts.sipper) {
    list.push({ type: 'Sipper', name: 'Peristaltic Sipper', connected: true });
  }
  if (opts.stirrer) {
    list.push({ type: 'Stirrer', name: 'Magnetic Stirrer', connected: true });
  }
  return list;
}

export function InstrumentRegistrationDialog({
  open,
  instrument,
  onClose,
}: InstrumentRegistrationDialogProps) {
  const { t } = useTranslation(['instrument', 'common']);
  const titleId = useId();
  const idPrefix = useId();
  const testInstrumentConnection = useWorkbenchStore((s) => s.testInstrumentConnection);
  const registerInstrument = useWorkbenchStore((s) => s.registerInstrument);
  const updateInstrument = useWorkbenchStore((s) => s.updateInstrument);
  const connectedInstrumentId = useWorkbenchStore((s) => s.connectedInstrumentId);

  const isEditing = instrument !== null;
  const isCurrentConnected = instrument !== null && instrument.id === connectedInstrumentId;

  const [subType, setSubType] = useState<InstrumentSubType>(instrument?.subType ?? 'Lambda 365+');
  const [deviceSource, setDeviceSource] = useState<InstrumentDeviceSource>(
    instrument?.deviceSource ?? 'physical'
  );
  const [connectionType, setConnectionType] = useState<InstrumentConnectionType>(
    instrument?.connectionType ?? 'tcp'
  );
  const [host, setHost] = useState(instrument?.host ?? '192.168.10.25');
  const [port, setPort] = useState(String(instrument?.port ?? 5000));
  const [comPort, setComPort] = useState(instrument?.comPort ?? 'COM4');
  const [displayName, setDisplayName] = useState(instrument?.displayName ?? '');
  const [location, setLocation] = useState(instrument?.location ?? '');
  const [notes, setNotes] = useState(instrument?.notes ?? '');

  // Simulator accessory toggles
  const initialPeltier = instrument?.accessories.find((a) => a.type === 'Peltier');
  const initialCell = instrument?.accessories.find((a) => a.type === 'CellChanger');
  const initialAuto = instrument?.accessories.find((a) => a.type === 'AutoSampler');

  const [simPeltier, setSimPeltier] = useState(Boolean(initialPeltier) || !instrument);
  const [simPeltierKind, setSimPeltierKind] = useState<TemperatureControllerKind>(
    initialPeltier?.peltierKind ?? 'PTCK'
  );
  const [simCellChanger, setSimCellChanger] = useState(Boolean(initialCell) || !instrument);
  const [simCellChangerType, setSimCellChangerType] = useState<CellChangerModelCode>(
    initialCell?.cellChangerType ?? 6
  );
  const [simAutoSampler, setSimAutoSampler] = useState(Boolean(initialAuto));
  const [simAutoSamplerModel, setSimAutoSamplerModel] = useState<AutoSamplerModelId>(
    initialAuto?.autoSamplerModel ?? 'S25'
  );
  const [simSipper, setSimSipper] = useState(
    instrument ? instrument.accessories.some((a) => a.type === 'Sipper') : true
  );
  const [simStirrer, setSimStirrer] = useState(
    instrument ? instrument.accessories.some((a) => a.type === 'Stirrer') : false
  );

  const [verification, setVerification] = useState<TestConnectionResult | null>(null);
  const [parametersChanged, setParametersChanged] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const capabilities = useMemo(() => getInstrumentCapabilities(subType), [subType]);
  const autoSamplerOptions = useMemo<Array<{ value: AutoSamplerModelId; label: string }>>(
    () =>
      capabilities.supportsAutoSamplerS10
        ? [
            { value: 'S10', label: 'S10 Autosampler' },
            { value: 'S23', label: 'S23 Autosampler' },
            { value: 'S25', label: 'S25 Autosampler' },
          ]
        : [
            { value: 'S23', label: 'S23 Autosampler' },
            { value: 'S25', label: 'S25 Autosampler' },
          ],
    [capabilities.supportsAutoSamplerS10]
  );

  const simulatorAccessories = useMemo(
    () =>
      buildSimulatorAccessories({
        subType,
        peltier: simPeltier,
        peltierKind: simPeltierKind,
        cellChanger: simCellChanger,
        cellChangerType: simCellChangerType,
        autoSampler: simAutoSampler,
        autoSamplerModel: simAutoSamplerModel,
        sipper: simSipper,
        stirrer: simStirrer,
      }),
    [
      subType,
      simPeltier,
      simPeltierKind,
      simCellChanger,
      simCellChangerType,
      simAutoSampler,
      simAutoSamplerModel,
      simSipper,
      simStirrer,
    ]
  );

  const detectedAccessories =
    deviceSource === 'simulator'
      ? simulatorAccessories
      : verification?.detectedAccessories ?? instrument?.accessories ?? [];

  const invalidateVerification = () => {
    if (verification || instrument?.verifiedAt) {
      setParametersChanged(true);
    }
    setVerification(null);
    setError(null);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setError(null);
    setVerification(null);
    try {
      const res = await testInstrumentConnection({
        instrumentId: instrument?.id,
        subType,
        connectionType,
        host: connectionType === 'tcp' ? host : undefined,
        port: connectionType === 'tcp' ? Number(port) : undefined,
        comPort: connectionType === 'com' ? comPort : undefined,
        deviceSource,
        configuredAccessories: deviceSource === 'simulator' ? simulatorAccessories : undefined,
      });
      if (!res.ok) {
        setError(res.error ?? t('instrument:dialogs.registration.errors.testFailed'));
      } else {
        setVerification(res);
        setParametersChanged(false);
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError(t('instrument:dialogs.registration.errors.nameRequired'));
      return;
    }
    if (connectionType === 'tcp') {
      const parsedPort = Number(port);
      if (!host.trim() || !Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        setError(t('instrument:dialogs.registration.errors.invalidTcp'));
        return;
      }
    } else if (!comPort.trim()) {
      setError(t('instrument:dialogs.registration.errors.invalidCom'));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const serialNumber = verification?.serialNumber ?? instrument?.serialNumber ?? '';
      const verifiedAt = verification?.verifiedAt ?? (parametersChanged ? null : instrument?.verifiedAt ?? null);
      if (isEditing && instrument) {
        const payload: UpdateInstrumentInput = {
          displayName: displayName.trim(),
          connectionType: isCurrentConnected ? instrument.connectionType : connectionType,
          host: isCurrentConnected ? instrument.host : connectionType === 'tcp' ? host.trim() : undefined,
          port: isCurrentConnected ? instrument.port : connectionType === 'tcp' ? Number(port) : undefined,
          comPort: isCurrentConnected ? instrument.comPort : connectionType === 'com' ? comPort.trim() : undefined,
          deviceSource: isCurrentConnected ? instrument.deviceSource : deviceSource,
          serialNumber,
          location: location.trim(),
          notes: notes.trim(),
          verifiedAt,
          accessories: detectedAccessories,
        };
        const res = await updateInstrument(instrument.id, payload);
        if (res.ok) onClose();
        else setError(res.error ?? t('instrument:dialogs.registration.errors.saveFailed'));
      } else {
        const payload: RegisterInstrumentInput = {
          displayName: displayName.trim(),
          subType,
          connectionType,
          host: connectionType === 'tcp' ? host.trim() : undefined,
          port: connectionType === 'tcp' ? Number(port) : undefined,
          comPort: connectionType === 'com' ? comPort.trim() : undefined,
          deviceSource,
          serialNumber,
          location: location.trim(),
          notes: notes.trim(),
          verifiedAt,
          accessories: detectedAccessories,
        };
        const res = await registerInstrument(payload);
        if (res.ok) onClose();
        else setError(res.error ?? t('instrument:dialogs.registration.errors.addFailed'));
      }
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || testing;

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby={titleId}
    >
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle
          id={titleId}
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            py: 1.5,
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Cpu size={16} aria-hidden="true" />
            <span>{isEditing ? t('instrument:actions.editInstrument') : t('instrument:actions.addInstrument')}</span>
          </Stack>
          <IconButton size="small" aria-label={t('instrument:dialogs.registration.closeAria')} disabled={busy} onClick={onClose}>
            <X size={16} />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
            <FormField label={t('instrument:dialogs.registration.instrumentModel')} htmlFor={`${idPrefix}-model`} required>
              <FormSelect<InstrumentSubType>
                id={`${idPrefix}-model`}
                value={subType}
                disabled={busy || isEditing}
                options={INSTRUMENT_MODELS}
                onChange={(val) => {
                  setSubType(val);
                  if (val === 'Lambda 35 Peak' && simAutoSamplerModel === 'S10') {
                    setSimAutoSamplerModel('S25');
                  }
                  invalidateVerification();
                }}
              />
            </FormField>

            <FormSegmented<InstrumentDeviceSource>
              label={t('instrument:dialogs.registration.deviceSource')}
              value={deviceSource}
              disabled={busy || isCurrentConnected}
              options={[
                { value: 'physical', label: t('instrument:common.physical') },
                { value: 'simulator', label: t('instrument:common.simulator') },
              ]}
              onChange={(val) => {
                setDeviceSource(val);
                invalidateVerification();
              }}
            />
          </Box>

          <FormField label={t('instrument:dialogs.registration.instrumentName')} htmlFor={`${idPrefix}-name`} required>
            <FormInput
              id={`${idPrefix}-name`}
              value={displayName}
              disabled={busy}
              placeholder={t('instrument:dialogs.registration.namePlaceholder')}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </FormField>

          <Box sx={{ display: 'grid', gridTemplateColumns: '140px minmax(0, 1fr)', gap: 1.5, alignItems: 'end' }}>
            <FormSegmented<InstrumentConnectionType>
              label={t('instrument:dialogs.registration.connection')}
              value={connectionType}
              disabled={busy || isCurrentConnected}
              options={[
                { value: 'tcp', label: t('instrument:dialogs.registration.tcp') },
                { value: 'com', label: t('instrument:dialogs.registration.com') },
              ]}
              onChange={(val) => {
                setConnectionType(val);
                invalidateVerification();
              }}
            />

            {connectionType === 'tcp' ? (
              <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 96px', gap: 1 }}>
                <FormField label={t('instrument:dialogs.registration.host')} htmlFor={`${idPrefix}-host`} required>
                  <FormInput
                    id={`${idPrefix}-host`}
                    value={host}
                    disabled={busy || isCurrentConnected}
                    placeholder={t('instrument:dialogs.registration.hostPlaceholder')}
                    onChange={(e) => {
                      setHost(e.target.value);
                      invalidateVerification();
                    }}
                  />
                </FormField>
                <FormField label={t('instrument:dialogs.registration.port')} htmlFor={`${idPrefix}-port`} required>
                  <FormInput
                    id={`${idPrefix}-port`}
                    type="number"
                    value={port}
                    min={1}
                    max={65535}
                    disabled={busy || isCurrentConnected}
                    onChange={(e) => {
                      setPort(e.target.value);
                      invalidateVerification();
                    }}
                  />
                </FormField>
              </Box>
            ) : (
              <FormField label={t('instrument:dialogs.registration.comPort')} htmlFor={`${idPrefix}-com`} required>
                <FormInput
                  id={`${idPrefix}-com`}
                  value={comPort}
                  disabled={busy || isCurrentConnected}
                  placeholder={t('instrument:dialogs.registration.comPlaceholder')}
                  onChange={(e) => {
                    setComPort(e.target.value);
                    invalidateVerification();
                  }}
                />
              </FormField>
            )}
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
            <FormField label={t('instrument:dialogs.registration.serialNumber')} htmlFor={`${idPrefix}-serial`}>
              <FormInput
                id={`${idPrefix}-serial`}
                value={verification?.serialNumber ?? instrument?.serialNumber ?? ''}
                disabled
                onChange={() => {}}
              />
            </FormField>
            <FormField label={t('instrument:dialogs.registration.location')} htmlFor={`${idPrefix}-location`}>
              <FormInput
                id={`${idPrefix}-location`}
                value={location}
                disabled={busy}
                placeholder={t('instrument:dialogs.registration.locationPlaceholder')}
                onChange={(e) => setLocation(e.target.value)}
              />
            </FormField>
          </Box>

          <FormField label={t('instrument:dialogs.registration.notes')} htmlFor={`${idPrefix}-notes`}>
            <FormInput
              id={`${idPrefix}-notes`}
              value={notes}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FormField>

          <Divider />

          <Stack spacing={1}>
            <Typography variant="subtitle2" sx={{ fontSize: 12, fontWeight: 600 }}>
              {deviceSource === 'simulator'
                ? t('instrument:dialogs.registration.simulatedAccessories')
                : t('instrument:dialogs.registration.detectedAccessories')}
            </Typography>

            {deviceSource === 'simulator' ? (
              <Stack spacing={1}>
                <Box sx={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr)', gap: 1, alignItems: 'center' }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={simPeltier}
                        disabled={busy}
                        onChange={(e) => setSimPeltier(e.target.checked)}
                      />
                    }
                    label={t('instrument:nav.peltier')}
                  />
                  <FormSelect<TemperatureControllerKind>
                    ariaLabel={t('instrument:dialogs.registration.peltierTypeAria')}
                    value={simPeltierKind}
                    disabled={busy || !simPeltier}
                    options={PELTIER_KINDS.map((opt) => ({
                      value: opt.value,
                      label: t(`instrument:dialogs.registration.peltierKinds.${opt.value}`),
                    }))}
                    onChange={setSimPeltierKind}
                  />
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr)', gap: 1, alignItems: 'center' }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={simCellChanger}
                        disabled={busy}
                        onChange={(e) => setSimCellChanger(e.target.checked)}
                      />
                    }
                    label={t('instrument:nav.cellChanger')}
                  />
                  <FormSelect<CellChangerModelCode>
                    ariaLabel={t('instrument:dialogs.registration.cellChangerTypeAria')}
                    value={simCellChangerType}
                    disabled={busy || !simCellChanger}
                    options={CELL_CHANGER_OPTIONS}
                    onChange={setSimCellChangerType}
                  />
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr)', gap: 1, alignItems: 'center' }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={simAutoSampler}
                        disabled={busy}
                        onChange={(e) => setSimAutoSampler(e.target.checked)}
                      />
                    }
                    label={t('instrument:nav.autoSampler')}
                  />
                  <FormSelect<AutoSamplerModelId>
                    ariaLabel={t('instrument:dialogs.registration.autosamplerModelAria')}
                    value={
                      !capabilities.supportsAutoSamplerS10 && simAutoSamplerModel === 'S10'
                        ? 'S25'
                        : simAutoSamplerModel
                    }
                    disabled={busy || !simAutoSampler}
                    options={autoSamplerOptions}
                    onChange={setSimAutoSamplerModel}
                  />
                </Box>

                <Stack direction="row" spacing={2}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={simSipper}
                        disabled={busy}
                        onChange={(e) => setSimSipper(e.target.checked)}
                      />
                    }
                    label={t('instrument:nav.sipper')}
                  />
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={simStirrer}
                        disabled={busy}
                        onChange={(e) => setSimStirrer(e.target.checked)}
                      />
                    }
                    label={t('instrument:nav.stirrer')}
                  />
                </Stack>
              </Stack>
            ) : detectedAccessories.length > 0 ? (
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
                {detectedAccessories.map((acc) => (
                  <AccessoryTag key={acc.type} type={acc.type} label={acc.name} />
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {t('instrument:dialogs.registration.probeHint')}
              </Typography>
            )}
          </Stack>

          <Alert
            severity={
              error
                ? 'error'
                : verification?.ok
                  ? 'success'
                  : parametersChanged
                    ? 'warning'
                    : 'info'
            }
          >
            {testing
              ? t('instrument:dialogs.registration.testingConnection')
              : error
                ? error
                : verification?.ok
                  ? t('instrument:dialogs.registration.verifiedStatus', {
                      serial: verification.serialNumber,
                      count: detectedAccessories.length,
                    })
                  : parametersChanged
                    ? t('instrument:dialogs.registration.paramsChanged')
                    : instrument?.verifiedAt
                      ? t('instrument:dialogs.registration.connectionVerified')
                      : t('instrument:dialogs.registration.unverifiedHint')}
          </Alert>
        </DialogContent>

        <DialogActions sx={{ px: 2, py: 1.25, justifyContent: 'space-between' }}>
          <Button
            type="button"
            variant="outlined"
            startIcon={<Network size={14} />}
            disabled={busy}
            onClick={handleTestConnection}
          >
            {t('instrument:dialogs.registration.testConnection')}
          </Button>
          <Stack direction="row" spacing={1}>
            <Button type="button" variant="outlined" color="inherit" disabled={busy} onClick={onClose}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" variant="contained" disabled={busy}>
              {isEditing ? t('instrument:dialogs.registration.saveInstrument') : t('instrument:actions.addInstrument')}
            </Button>
          </Stack>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
