import { useMemo, useState } from 'react';
import { Box, Button, Divider, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Folder,
  FolderCheck,
  FolderInput,
  Star,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  displayDuration,
  formatWavelengths,
  getFolderPath,
  METHOD_FOLDERS,
  validateMethodRecord,
  type MethodFolder,
  type MethodRecord,
} from '@/schemas/methodSchema';
import { formatDateTimeTooltip, formatDateTimeWithTz } from '@/utils/dateTime';
import { MethodStatusBadge } from '@/components/common/StatusBadge';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

interface MethodInspectorPanelProps {
  method: MethodRecord | null;
  folders?: MethodFolder[];
  recentlyMovedLabel?: string | null;
  onOpenMethod: (id: number) => void;
  onCloneMethod: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onMoveMethod?: (method: MethodRecord) => void;
}

function formatLampSummary(method: MethodRecord, t: TFunction<'methods'>): string {
  const { isUVLamp, isVisibleLamp, lampChangeOverWavelength } = method.dataCollection;
  if (isUVLamp && isVisibleLamp) {
    return t('inspector.lamps.uvAndVis', { wavelength: lampChangeOverWavelength });
  }
  if (isUVLamp) return t('inspector.lamps.uvOnly');
  if (isVisibleLamp) return t('inspector.lamps.visOnly');
  return t('inspector.disabled');
}

function formatBaselineSummary(method: MethodRecord, t: TFunction<'methods'>): string {
  const { use100Baseline, use0Baseline, collectionType } = method.correction;
  const parts: string[] = [];
  if (use100Baseline) parts.push('100%T/0A');
  if (use0Baseline) parts.push('0%T');
  if (parts.length === 0) return t('inspector.none');
  return `${parts.join(' + ')} · ${t(`inspector.correctionTriggers.${collectionType}`)}`;
}

function formatSampleBreakdown(method: MethodRecord, t: TFunction<'methods'>): string {
  const total = method.samples.length;
  if (total === 0) return t('inspector.samples.empty');
  const counts = { Blank: 0, Standard: 0, Sample: 0, Control: 0 };
  for (const row of method.samples) {
    counts[row.type] += 1;
  }
  const segments: string[] = [];
  if (counts.Blank > 0) segments.push(t('inspector.samples.blank', { count: counts.Blank }));
  if (counts.Standard > 0) segments.push(t('inspector.samples.std', { count: counts.Standard }));
  if (counts.Sample > 0) segments.push(t('inspector.samples.sample', { count: counts.Sample }));
  if (counts.Control > 0) segments.push(t('inspector.samples.ctrl', { count: counts.Control }));
  return t('inspector.samples.total', { total, breakdown: segments.join(' · ') });
}

function formatAccessoriesSummary(method: MethodRecord, t: TFunction<'methods'>): string {
  const acc = method.accessories;
  const enabled: string[] = [];
  if (acc.cellChanger) enabled.push(t('inspector.accessories.cellChanger', { count: acc.cellCount }));
  if (acc.peltier) enabled.push(t('inspector.accessories.peltier', { temp: acc.tempTarget.toFixed(1) }));
  if (acc.autoSampler) enabled.push(t('inspector.accessories.autoSampler'));
  if (acc.sipper) enabled.push(t('inspector.accessories.sipper'));
  if (acc.stirrer) enabled.push(t('inspector.accessories.stirrer'));
  return enabled.length > 0 ? enabled.join(', ') : t('inspector.none');
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Stack
      direction="row"
      sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{ minWidth: 0, fontWeight: 500, textAlign: 'right', overflowWrap: 'anywhere' }}
      >
        {value}
      </Typography>
    </Stack>
  );
}

export function MethodInspectorPanel({
  method,
  folders = METHOD_FOLDERS,
  recentlyMovedLabel = null,
  onOpenMethod,
  onCloneMethod,
  onToggleFavorite,
  onMoveMethod,
}: MethodInspectorPanelProps) {
  const { t } = useTranslation('methods');
  const { t: tCommon } = useTranslation('common');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const recentlyMoved = Boolean(recentlyMovedLabel);

  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const issues = useMemo(
    () => validateMethodRecord(method, referenceSpectra),
    [method, referenceSpectra]
  );
  const folderPath = useMemo(() => (method ? getFolderPath(method.folderId, folders) : ''), [method, folders]);
  const methodTypeLabel = method ? tCommon(`methodType.${method.methodType}`) : '';

  const handleCopyName = () => {
    if (!method) return;
    void navigator.clipboard?.writeText(method.name).catch(() => undefined);
    setCopiedId(method.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === method.id ? null : cur));
    }, 1500);
  };

  const isQuant = method?.methodType === 'ScanningQuant' || method?.methodType === 'WavelengthQuant';
  const isDiscreteWavelength =
    method?.methodType === 'WavelengthProgram' || method?.methodType === 'WavelengthQuant';
  const isTimeDrive = method?.methodType === 'TimeDrive';
  const isThermal = method?.methodType === 'ThermalDenaturation';

  const activeProcessSteps = method
    ? [...method.preProcessChain, ...method.postProcessChain].filter((s) => s.enabled)
    : [];

  return (
    <Box
      sx={{
        height: '100%',
        bgcolor: 'var(--wb-surface)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Panel Header */}
      <Box
        sx={{
          minHeight: 'var(--wb-library-header, var(--wb-toolbar))',
          px: 'var(--wb-inset)',
          display: 'flex',
          alignItems: 'center',
          borderBottom: '1px solid var(--wb-rule-header)',
          flexShrink: 0,
        }}
      >
        <Typography variant="h3" component="h2" noWrap>
          {t('inspector.heading')}
        </Typography>
      </Box>

      {/* Scrollable Summary Content */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          p: 'var(--wb-inset)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--wb-field-gap, 14px)',
          overflowY: 'auto',
        }}
      >
        {method ? (
          <>
            {/* 1. Identity & Provenance */}
            <Stack spacing={1}>
              <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Typography
                  variant="h3"
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                    wordBreak: 'break-word',
                    lineHeight: 1.35,
                  }}
                >
                  {method.name}
                </Typography>
                <Stack direction="row" spacing={0.25} sx={{ flexShrink: 0 }}>
                  <Tooltip title={copiedId === method.id ? t('inspector.copied') : t('inspector.copyMethodName')}>
                    <IconButton
                      size="small"
                      aria-label={t('inspector.copyMethodName')}
                      onClick={handleCopyName}
                      sx={{ width: 24, height: 24, color: copiedId === method.id ? 'var(--wb-good)' : 'var(--wb-muted)' }}
                    >
                      {copiedId === method.id ? <Check size={13} /> : <Copy size={13} />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={method.isFavorited ? t('inspector.removeFavorite') : t('inspector.addFavorite')}>
                    <IconButton
                      size="small"
                      aria-label={method.isFavorited ? t('inspector.removeFavorite') : t('inspector.addFavorite')}
                      onClick={() => onToggleFavorite(method.id)}
                      sx={{ width: 24, height: 24, color: method.isFavorited ? 'var(--wb-warning)' : 'var(--wb-muted)' }}
                    >
                      <Star size={14} fill={method.isFavorited ? 'currentColor' : 'none'} />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>

              <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <MethodStatusBadge status={method.status} />
                <Typography variant="caption" color="text.secondary" className="tabular-nums wb-mono">
                  v{method.version} · #{method.id}
                </Typography>
                {method.dirty && (
                  <Box
                    component="span"
                    sx={{
                      px: 0.75,
                      py: '1px',
                      borderRadius: 'var(--wb-radius)',
                      fontSize: 11,
                      fontWeight: 500,
                      color: 'var(--wb-warning)',
                      bgcolor: 'var(--wb-warning-bg)',
                    }}
                  >
                    {t('inspector.unsaved')}
                  </Box>
                )}
                {issues.length === 0 ? (
                  <Box
                    component="span"
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      px: 0.75,
                      py: '1px',
                      borderRadius: 'var(--wb-radius)',
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--wb-good)',
                      bgcolor: 'var(--wb-good-bg)',
                    }}
                  >
                    <CheckCircle2 size={11} aria-hidden="true" />
                    {t('inspector.ready')}
                  </Box>
                ) : (
                  <Box
                    component="span"
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      px: 0.75,
                      py: '1px',
                      borderRadius: 'var(--wb-radius)',
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--wb-danger)',
                      bgcolor: 'var(--wb-danger-bg)',
                    }}
                  >
                    <AlertCircle size={11} aria-hidden="true" />
                    {t('inspector.issues', { count: issues.length })}
                  </Box>
                )}
              </Stack>

              {method.description && (
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere', lineHeight: 1.45 }}>
                  {method.description}
                </Typography>
              )}

              <Box
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.75,
                }}
              >
                <Stack
                  direction="row"
                  spacing={0.75}
                  sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    px: recentlyMoved ? 0.75 : 0,
                    py: recentlyMoved ? 0.375 : 0,
                    mx: recentlyMoved ? -0.75 : 0,
                    borderRadius: 'var(--wb-radius)',
                    bgcolor: recentlyMoved ? 'var(--wb-good-bg)' : 'transparent',
                    outline: recentlyMoved ? '1px solid var(--wb-good)' : 'none',
                    transition: 'background-color 150ms ease-out',
                  }}
                >
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
                    {recentlyMoved ? (
                      <FolderCheck size={13} style={{ color: 'var(--wb-good)', marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
                    ) : (
                      <Folder size={13} style={{ color: 'var(--wb-muted)', marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
                    )}
                    <Typography
                      variant="caption"
                      sx={{
                        overflowWrap: 'anywhere',
                        lineHeight: 1.4,
                        color: recentlyMoved ? 'var(--wb-good)' : 'text.secondary',
                        fontWeight: recentlyMoved ? 600 : 400,
                      }}
                    >
                      {folderPath}
                    </Typography>
                  </Stack>
                  {recentlyMoved ? (
                    <Box
                      component="span"
                      className="wb-drop-badge-pop"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 0.25,
                        px: 0.5,
                        height: 18,
                        borderRadius: 'var(--wb-radius)',
                        bgcolor: 'var(--wb-good)',
                        color: 'var(--wb-surface)',
                        fontSize: 11,
                        fontWeight: 600,
                        lineHeight: 1,
                        flexShrink: 0,
                      }}
                    >
                      <Check size={10} strokeWidth={2.5} aria-hidden="true" />
                      {recentlyMovedLabel}
                    </Box>
                  ) : (
                    onMoveMethod && (
                      <Tooltip title={t('inspector.moveToFolderTooltip')}>
                        <IconButton
                          size="small"
                          aria-label={t('inspector.moveToFolderAria')}
                          onClick={() => onMoveMethod(method)}
                          sx={{ width: 22, height: 22, color: 'var(--wb-muted)', flexShrink: 0 }}
                        >
                          <FolderInput size={13} />
                        </IconButton>
                      </Tooltip>
                    )
                  )}
                </Stack>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start' }}>
                  <Clock size={13} style={{ color: 'var(--wb-muted)', marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
                  <Box sx={{ minWidth: 0 }}>
                    <Tooltip title={formatDateTimeTooltip(method.updatedAt)} placement="left" describeChild>
                      <Typography
                        component="time"
                        dateTime={method.updatedAt}
                        variant="caption"
                        className="tabular-nums"
                        sx={{ display: 'block', color: 'var(--wb-text)', fontWeight: 500, lineHeight: 1.4 }}
                      >
                        {formatDateTimeWithTz(method.updatedAt)}
                      </Typography>
                    </Tooltip>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.35 }}>
                      {t('inspector.modifiedBy', { user: method.updatedBy })}
                    </Typography>
                  </Box>
                </Stack>
              </Box>
            </Stack>

            {/* 2. Acquisition Overview (Adaptive by Method Type) */}
            <Box>
              <Typography
                component="h3"
                variant="body2"
                sx={{ fontWeight: 600, pb: 0.5, mb: 0.75, borderBottom: '1px solid var(--wb-rule-subtle)' }}
              >
                {t('inspector.acquisitionOverview')}
              </Typography>
              <Box
                className="tabular-nums"
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--wb-label-gap)',
                }}
              >
                <SummaryRow label={t('inspector.labels.methodType')} value={methodTypeLabel} />
                <SummaryRow label={t('inspector.labels.instrument')} value={method.instrumentSubType} />

                {isDiscreteWavelength ? (
                  <>
                    <SummaryRow
                      label={t('inspector.labels.wavelengths')}
                      value={formatWavelengths(method.dataCollection.wavelengths)}
                    />
                    <SummaryRow label={t('inspector.labels.slitWidth')} value={`${method.dataCollection.slitWidth} nm`} />
                    <SummaryRow label={t('inspector.labels.ordinate')} value={method.dataCollection.ordinateType} />
                    <SummaryRow
                      label={t('inspector.labels.cycles')}
                      value={t('inspector.cycles', { count: method.dataCollection.cycleCount })}
                    />
                  </>
                ) : isTimeDrive ? (
                  <>
                    <SummaryRow
                      label={t('inspector.labels.wavelength')}
                      value={formatWavelengths(method.dataCollection.wavelengths)}
                    />
                    <SummaryRow
                      label={t('inspector.labels.schedule')}
                      value={`${displayDuration(method.timeDrive)} ${method.timeDrive.unit} / ${method.timeDrive.interval} s`}
                    />
                    <SummaryRow label={t('inspector.labels.slitWidth')} value={`${method.dataCollection.slitWidth} nm`} />
                    <SummaryRow label={t('inspector.labels.ordinate')} value={method.dataCollection.ordinateType} />
                  </>
                ) : isThermal ? (
                  <>
                    <SummaryRow
                      label={t('inspector.labels.wavelengths')}
                      value={formatWavelengths(method.dataCollection.wavelengths)}
                    />
                    <SummaryRow label={t('inspector.labels.finalTemp')} value={`${method.ramps.at(-1)?.end} °C`} />
                    <SummaryRow label={t('inspector.labels.slitWidth')} value={`${method.dataCollection.slitWidth} nm`} />
                    <SummaryRow label={t('inspector.labels.ordinate')} value={method.dataCollection.ordinateType} />
                  </>
                ) : (
                  <>
                    <SummaryRow
                      label={t('inspector.labels.scanRange')}
                      value={`${method.dataCollection.start}–${method.dataCollection.end} nm`}
                    />
                    <SummaryRow
                      label={t('inspector.labels.slitInterval')}
                      value={`${method.dataCollection.slitWidth} nm / ${method.dataCollection.interval} nm`}
                    />
                    <SummaryRow label={t('inspector.labels.scanSpeed')} value={`${method.dataCollection.scanSpeed} nm/min`} />
                    <SummaryRow label={t('inspector.labels.ordinate')} value={method.dataCollection.ordinateType} />
                  </>
                )}
                <SummaryRow label={t('inspector.labels.lamps')} value={formatLampSummary(method, t)} />
                <SummaryRow label={t('inspector.labels.baseline')} value={formatBaselineSummary(method, t)} />
              </Box>
            </Box>

            {/* 3. Analysis & Workflow Summary */}
            <Box>
              <Typography
                component="h3"
                variant="body2"
                sx={{ fontWeight: 600, pb: 0.5, mb: 0.75, borderBottom: '1px solid var(--wb-rule-subtle)' }}
              >
                {t('inspector.analysisAndWorkflow')}
              </Typography>
              <Box
                className="tabular-nums"
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--wb-label-gap)',
                }}
              >
                {isQuant && (
                  <>
                    <SummaryRow
                      label={t('inspector.labels.analyte')}
                      value={`${method.quant.componentName} (${method.quant.unit})`}
                    />
                    <SummaryRow
                      label={t('inspector.labels.calibration')}
                      value={`${t(`inspector.calibrationTypes.${method.quant.calibrationType}`)} · ${method.quant.curveType}`}
                    />
                    {method.quant.checkR2 && (
                      <SummaryRow
                        label={t('inspector.labels.qcGate')}
                        value={
                          <Box component="span" sx={{ fontFamily: 'system-ui, "Segoe UI", sans-serif' }}>
                            R² ≥ {method.quant.r2Limit}
                          </Box>
                        }
                      />
                    )}
                    <Divider sx={{ borderColor: 'var(--wb-rule-subtle)' }} />
                  </>
                )}

                <SummaryRow label={t('inspector.labels.samples')} value={formatSampleBreakdown(method, t)} />
                <SummaryRow label={t('inspector.labels.accessories')} value={formatAccessoriesSummary(method, t)} />

                <SummaryRow
                  label={t('inspector.labels.processingActive', { count: activeProcessSteps.length })}
                  value={activeProcessSteps.length ? activeProcessSteps.map((step) => step.name).join(' · ') : t('inspector.none')}
                />
              </Box>
            </Box>
          </>
        ) : (
          <Stack
            spacing={0.5}
            sx={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              px: 2,
              color: 'var(--wb-muted)',
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--wb-text)' }}>
              {t('inspector.noMethodSelected')}
            </Typography>
          </Stack>
        )}
      </Box>

      {/* Sticky Footer Actions */}
      {method && (
        <Box
          sx={{
            p: 'var(--wb-inset)',
            borderTop: '1px solid var(--wb-rule)',
            bgcolor: 'var(--wb-subtle)',
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 1,
            flexShrink: 0,
          }}
        >
          <Button
            variant="outlined"
            onClick={() => onOpenMethod(method.id)}
            sx={{
              fontWeight: 600,
              '&:not(.Mui-disabled)': {
                color: 'var(--wb-accent)',
                borderColor: 'var(--wb-selection-border)',
                bgcolor: 'var(--wb-selection)',
                '&:hover': {
                  borderColor: 'var(--wb-accent)',
                  bgcolor: 'var(--wb-selection)',
                },
              },
            }}
          >
            {t('inspector.openMethod')}
          </Button>
          <Button variant="outlined" onClick={() => onCloneMethod(method.id)}>
            {t('inspector.clone')}
          </Button>
        </Box>
      )}
    </Box>
  );
}
