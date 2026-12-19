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
  PanelRightClose,
  Star,
} from 'lucide-react';
import {
  displayDuration,
  formatWavelengths,
  getFolderPath,
  METHOD_FOLDERS,
  METHOD_TYPES,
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
  onCollapse: () => void;
  onOpenMethod: (id: number) => void;
  onCloneMethod: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onMoveMethod?: (method: MethodRecord) => void;
}

const CALIBRATION_LABELS: Record<MethodRecord['quant']['calibrationType'], string> = {
  MultiStandard: 'Multi-Standard',
  SingleStandard: 'Single Standard',
  Factor: 'Factor',
  SlopeIntercept: 'Slope / Intercept',
};

const CORRECTION_TRIGGER_LABELS: Record<MethodRecord['correction']['collectionType'], string> = {
  AlwaysTaskStart: 'Always at start',
  AsRequiredTaskStart: 'As required',
  Import: 'Imported',
};

function formatLampSummary(method: MethodRecord): string {
  const { isUVLamp, isVisibleLamp, lampChangeOverWavelength } = method.dataCollection;
  if (isUVLamp && isVisibleLamp) return `UV + Vis (switch ${lampChangeOverWavelength} nm)`;
  if (isUVLamp) return 'UV (D2) only';
  if (isVisibleLamp) return 'Visible (W) only';
  return 'Disabled';
}

function formatBaselineSummary(method: MethodRecord): string {
  const { use100Baseline, use0Baseline, collectionType } = method.correction;
  const parts: string[] = [];
  if (use100Baseline) parts.push('100%T/0A');
  if (use0Baseline) parts.push('0%T');
  if (parts.length === 0) return 'None';
  return `${parts.join(' + ')} · ${CORRECTION_TRIGGER_LABELS[collectionType]}`;
}

function formatSampleBreakdown(method: MethodRecord): string {
  const total = method.samples.length;
  if (total === 0) return '0 rows';
  const counts = { Blank: 0, Standard: 0, Sample: 0, Control: 0 };
  for (const row of method.samples) {
    counts[row.type] += 1;
  }
  const segments: string[] = [];
  if (counts.Blank > 0) segments.push(`${counts.Blank}\u00A0Blank`);
  if (counts.Standard > 0) segments.push(`${counts.Standard}\u00A0Std`);
  if (counts.Sample > 0) segments.push(`${counts.Sample}\u00A0Sample`);
  if (counts.Control > 0) segments.push(`${counts.Control}\u00A0Ctrl`);
  return `${total} total (${segments.join(' · ')})`;
}

function formatAccessoriesSummary(method: MethodRecord): string {
  const acc = method.accessories;
  const enabled: string[] = [];
  if (acc.cellChanger) enabled.push(`${acc.cellCount}+1 Cell Changer`);
  if (acc.peltier) enabled.push(`Peltier (${acc.tempTarget.toFixed(1)} °C)`);
  if (acc.autoSampler) enabled.push('AutoSampler');
  if (acc.sipper) enabled.push('Sipper');
  if (acc.stirrer) enabled.push('Stirrer');
  return enabled.length > 0 ? enabled.join(', ') : 'None';
}

function SummaryMetric({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{ fontWeight: 600, overflowWrap: 'anywhere', lineHeight: 1.35, mt: 0.25 }}
      >
        {value}
      </Typography>
    </Box>
  );
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, pt: '1px' }}>
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{ fontWeight: 500, textAlign: 'right', overflowWrap: 'break-word', fontSize: 12.5 }}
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
  onCollapse,
  onOpenMethod,
  onCloneMethod,
  onToggleFavorite,
  onMoveMethod,
}: MethodInspectorPanelProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const recentlyMoved = Boolean(recentlyMovedLabel);

  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const issues = useMemo(
    () => validateMethodRecord(method, referenceSpectra),
    [method, referenceSpectra]
  );
  const folderPath = useMemo(() => (method ? getFolderPath(method.folderId, folders) : ''), [method, folders]);
  const methodTypeLabel = useMemo(
    () => (method ? METHOD_TYPES.find((t) => t.key === method.methodType)?.label ?? method.methodType : ''),
    [method]
  );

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
          minHeight: 'var(--wb-panel-header)',
          px: 'var(--wb-inset)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          borderBottom: '1px solid var(--wb-rule)',
          flexShrink: 0,
        }}
      >
        <Typography variant="h3" component="h2" noWrap>
          Method Inspector
        </Typography>
        <Tooltip title="Hide method inspector">
          <IconButton
            size="small"
            aria-label="Hide method inspector"
            onClick={onCollapse}
            sx={{ width: 24, height: 24, color: 'var(--wb-muted)' }}
          >
            <PanelRightClose size={15} />
          </IconButton>
        </Tooltip>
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
                  <Tooltip title={copiedId === method.id ? 'Copied' : 'Copy method name'}>
                    <IconButton
                      size="small"
                      aria-label="Copy method name"
                      onClick={handleCopyName}
                      sx={{ width: 24, height: 24, color: copiedId === method.id ? 'var(--wb-good)' : 'var(--wb-muted)' }}
                    >
                      {copiedId === method.id ? <Check size={13} /> : <Copy size={13} />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title={method.isFavorited ? 'Remove from favorites' : 'Add to favorites'}>
                    <IconButton
                      size="small"
                      aria-label={method.isFavorited ? 'Remove from favorites' : 'Add to favorites'}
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
                    Unsaved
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
                    Ready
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
                    {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
                  </Box>
                )}
              </Stack>

              {method.description && (
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere', lineHeight: 1.45 }}>
                  {method.description}
                </Typography>
              )}

              {/* Provenance Box: Folder Path + Full Timestamp with TZ */}
              <Box
                sx={{
                  p: 1,
                  borderRadius: 'var(--wb-radius-panel)',
                  bgcolor: 'var(--wb-subtle)',
                  border: '1px solid var(--wb-rule)',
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
                      <Tooltip title="Move to folder">
                        <IconButton
                          size="small"
                          aria-label="Move method to folder"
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
                      Modified by {method.updatedBy}
                    </Typography>
                  </Box>
                </Stack>
              </Box>
            </Stack>

            {/* 2. Acquisition Overview (Adaptive by Method Type) */}
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 600, display: 'block', mb: 0.5, letterSpacing: '0.02em' }}
              >
                Acquisition Overview
              </Typography>
              <Box
                className="tabular-nums"
                sx={{
                  p: 'var(--wb-inset)',
                  borderRadius: 'var(--wb-radius-panel)',
                  bgcolor: 'var(--wb-subtle)',
                  border: '1px solid var(--wb-rule)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--wb-form-gap, 8px)',
                }}
              >
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--wb-form-gap, 8px)' }}>
                  <SummaryMetric label="Method Type" value={methodTypeLabel} />
                  <SummaryMetric label="Instrument" value={method.instrumentSubType} />

                  {isDiscreteWavelength ? (
                    <>
                      <SummaryMetric
                        label="Wavelengths"
                        value={formatWavelengths(method.dataCollection.wavelengths)}
                      />
                      <SummaryMetric label="Slit Width" value={`${method.dataCollection.slitWidth} nm`} />
                      <SummaryMetric label="Ordinate" value={method.dataCollection.ordinateType} />
                      <SummaryMetric
                        label="Cycles"
                        value={`${method.dataCollection.cycleCount} ${method.dataCollection.cycleCount === 1 ? 'cycle' : 'cycles'}`}
                      />
                    </>
                  ) : isTimeDrive ? (
                    <>
                      <SummaryMetric
                        label="Wavelength"
                        value={formatWavelengths(method.dataCollection.wavelengths)}
                      />
                      <SummaryMetric
                        label="Schedule"
                        value={`${displayDuration(method.timeDrive)} ${method.timeDrive.unit} / ${method.timeDrive.interval} s`}
                      />
                      <SummaryMetric label="Slit Width" value={`${method.dataCollection.slitWidth} nm`} />
                      <SummaryMetric label="Ordinate" value={method.dataCollection.ordinateType} />
                    </>
                  ) : isThermal ? (
                    <>
                      <SummaryMetric
                        label="Wavelengths"
                        value={formatWavelengths(method.dataCollection.wavelengths)}
                      />
                      <SummaryMetric label="Final Temp" value={`${method.ramps.at(-1)?.end} °C`} />
                      <SummaryMetric label="Slit Width" value={`${method.dataCollection.slitWidth} nm`} />
                      <SummaryMetric label="Ordinate" value={method.dataCollection.ordinateType} />
                    </>
                  ) : (
                    <>
                      <SummaryMetric
                        label="Scan Range"
                        value={`${method.dataCollection.start}–${method.dataCollection.end} nm`}
                      />
                      <SummaryMetric
                        label="Slit / Interval"
                        value={`${method.dataCollection.slitWidth} nm / ${method.dataCollection.interval} nm`}
                      />
                      <SummaryMetric label="Scan Speed" value={`${method.dataCollection.scanSpeed} nm/min`} />
                      <SummaryMetric label="Ordinate" value={method.dataCollection.ordinateType} />
                    </>
                  )}
                </Box>

                <Divider />

                <Stack spacing={0.5}>
                  <SummaryRow label="Lamps" value={formatLampSummary(method)} />
                  <SummaryRow label="Baseline" value={formatBaselineSummary(method)} />
                </Stack>
              </Box>
            </Box>

            {/* 3. Analysis & Workflow Summary */}
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 600, display: 'block', mb: 0.5, letterSpacing: '0.02em' }}
              >
                Analysis & Workflow
              </Typography>
              <Box
                className="tabular-nums"
                sx={{
                  p: 'var(--wb-inset)',
                  borderRadius: 'var(--wb-radius-panel)',
                  bgcolor: 'var(--wb-subtle)',
                  border: '1px solid var(--wb-rule)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 'var(--wb-form-gap, 8px)',
                }}
              >
                {isQuant && (
                  <>
                    <SummaryRow
                      label="Analyte"
                      value={`${method.quant.componentName} (${method.quant.unit})`}
                    />
                    <SummaryRow
                      label="Calibration"
                      value={`${CALIBRATION_LABELS[method.quant.calibrationType]} · ${method.quant.curveType}`}
                    />
                    {method.quant.checkR2 && (
                      <SummaryRow
                        label="QC Gate"
                        value={
                          <Box component="span" sx={{ fontFamily: 'system-ui, "Segoe UI", sans-serif' }}>
                            R² ≥ {method.quant.r2Limit}
                          </Box>
                        }
                      />
                    )}
                    <Divider />
                  </>
                )}

                <SummaryRow label="Samples" value={formatSampleBreakdown(method)} />
                <SummaryRow label="Accessories" value={formatAccessoriesSummary(method)} />

                {/* Processing Steps */}
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    Processing ({activeProcessSteps.length} active)
                  </Typography>
                  {activeProcessSteps.length > 0 ? (
                    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      {activeProcessSteps.map((step) => (
                        <span key={step.id} className="wb-pill">
                          {step.name}
                        </span>
                      ))}
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: 12.5 }}>
                      None
                    </Typography>
                  )}
                </Box>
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
              No method selected
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Select a method from the list to inspect its parameters.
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
            Open Method
          </Button>
          <Button variant="outlined" onClick={() => onCloneMethod(method.id)}>
            Clone
          </Button>
        </Box>
      )}
    </Box>
  );
}
