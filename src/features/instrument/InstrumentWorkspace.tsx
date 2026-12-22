import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { Panel } from 'react-resizable-panels';
import {
  ChevronDown,
  Cpu,
  Droplets,
  Fan,
  Grid2X2,
  LayoutGrid,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Thermometer,
} from 'lucide-react';
import { EnumTaskStatus, getInstrumentCapabilities, type InstrumentRecord } from '@/contracts';
import type { InstrumentControlSection } from '@/store/types';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { useWorkspacePanels } from '@/components/common/useWorkspacePanels';
import { PanelToggle, ResizeGroup, ResizeHandle } from '@/components/common/ResizeHandle';
import {
  WorkbenchContextMenu,
  type ContextMenuAnchor,
} from '@/components/common/WorkbenchContextMenu';
import { spacing } from '@/theme/designTokens';
import { InstrumentFleetView } from './InstrumentFleetView';
import { InstrumentOverviewSection } from './InstrumentOverviewSection';
import { ManualControlSection } from './ManualControlSection';
import { InstrumentRightDock } from './InstrumentRightDock';
import { InstrumentRegistrationDialog } from './dialogs/InstrumentRegistrationDialog';
import { SelfCheckDialog } from './dialogs/SelfCheckDialog';
import { LampAfterSelfCheckDialog } from './dialogs/LampAfterSelfCheckDialog';
import { InstrumentIpvDialog } from './dialogs/InstrumentIpvDialog';
import { PeltierControlSection } from './accessories/PeltierControlSection';
import { CellChangerControlSection } from './accessories/CellChangerControlSection';
import { AutosamplerControlSection } from './accessories/AutosamplerControlSection';
import { SipperControlSection } from './accessories/SipperControlSection';
import { StirrerControlSection } from './accessories/StirrerControlSection';

export default function InstrumentWorkspace() {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const instruments = useWorkbenchStore((s) => s.instruments);
  const instrumentsLoaded = useWorkbenchStore((s) => s.instrumentsLoaded);
  const selectedInstrumentId = useWorkbenchStore((s) => s.selectedInstrumentId);
  const connectedInstrumentId = useWorkbenchStore((s) => s.connectedInstrumentId);
  const connectionSessionId = useWorkbenchStore((s) => s.connectionSessionId);
  const defaultInstrumentId = useWorkbenchStore((s) => s.defaultInstrumentId);
  const instrumentSection = useWorkbenchStore((s) => s.instrumentSection);
  const manualDirty = useWorkbenchStore((s) => s.instrumentManualDirty);
  const controlStateInstrumentId = useWorkbenchStore((s) => s.controlStateInstrumentId);
  const controlStateLoading = useWorkbenchStore((s) => s.controlStateLoading);
  const controlSectionErrors = useWorkbenchStore((s) => s.controlSectionErrors);
  const manualControl = useWorkbenchStore((s) => s.manualControl);
  const peltierControl = useWorkbenchStore((s) => s.peltierControl);
  const cellChangerControl = useWorkbenchStore((s) => s.cellChangerControl);
  const cellChangerCalibrationTrace = useWorkbenchStore((s) => s.cellChangerCalibrationTrace);
  const autosamplerControl = useWorkbenchStore((s) => s.autosamplerControl);
  const sipperControl = useWorkbenchStore((s) => s.sipperControl);
  const stirrerSpeed = useWorkbenchStore((s) => s.stirrerSpeed);
  const ipvSetups = useWorkbenchStore((s) => s.ipvSetups);
  const instrumentBusy = useWorkbenchStore((s) => s.instrumentBusy);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);
  const instrumentLoadError = useWorkbenchStore((s) => s.instrumentLoadError);
  const instrumentPartialErrors = useWorkbenchStore((s) => s.instrumentPartialErrors);
  const tasks = useWorkbenchStore((s) => s.tasks);
  const instrumentTelemetry = useWorkbenchStore((s) => s.instrumentTelemetry);
  const peltierTelemetry = useWorkbenchStore((s) => s.peltierTelemetry);
  const accessoryTelemetry = useWorkbenchStore((s) => s.accessoryTelemetry);

  const loadInstruments = useWorkbenchStore((s) => s.loadInstruments);
  const retryControlState = useWorkbenchStore((s) => s.retryControlState);
  const selectInstrument = useWorkbenchStore((s) => s.selectInstrument);
  const setInstrumentSection = useWorkbenchStore((s) => s.setInstrumentSection);
  const setManualDirty = useWorkbenchStore((s) => s.setInstrumentManualDirty);
  const setSelfCheckRunning = useWorkbenchStore((s) => s.setSelfCheckRunning);
  const finalizeSelfCheckResult = useWorkbenchStore((s) => s.finalizeSelfCheckResult);
  const setDefaultInstrument = useWorkbenchStore((s) => s.setDefaultInstrument);
  const connectInstrument = useWorkbenchStore((s) => s.connectInstrument);
  const disconnectInstrument = useWorkbenchStore((s) => s.disconnectInstrument);
  const archiveInstrument = useWorkbenchStore((s) => s.archiveInstrument);
  const updateLampAfterSelfCheck = useWorkbenchStore((s) => s.updateLampAfterSelfCheck);
  const applyManualControl = useWorkbenchStore((s) => s.applyManualControl);
  const runAutoZero = useWorkbenchStore((s) => s.runAutoZero);
  const applyPeltierSetting = useWorkbenchStore((s) => s.applyPeltierSetting);
  const togglePeltierPower = useWorkbenchStore((s) => s.togglePeltierPower);
  const applyPeltierProbeOffset = useWorkbenchStore((s) => s.applyPeltierProbeOffset);
  const runPeltierAutoTune = useWorkbenchStore((s) => s.runPeltierAutoTune);
  const moveCellChanger = useWorkbenchStore((s) => s.moveCellChanger);
  const runCellChangerCalibration = useWorkbenchStore((s) => s.runCellChangerCalibration);
  const saveCellChangerCalibration = useWorkbenchStore((s) => s.saveCellChangerCalibration);
  const fillSipper = useWorkbenchStore((s) => s.fillSipper);
  const flushSipper = useWorkbenchStore((s) => s.flushSipper);
  const applyStirrerSpeed = useWorkbenchStore((s) => s.applyStirrerSpeed);
  const updateAutosamplerSetting = useWorkbenchStore((s) => s.updateAutosamplerSetting);
  const gotoAutosamplerPosition = useWorkbenchStore((s) => s.gotoAutosamplerPosition);
  const setAutosamplerProbeDepth = useWorkbenchStore((s) => s.setAutosamplerProbeDepth);
  const setDefaultIpvSetup = useWorkbenchStore((s) => s.setDefaultIpvSetup);
  const performIpv = useWorkbenchStore((s) => s.performIpv);
  const saveIpvResult = useWorkbenchStore((s) => s.saveIpvResult);
  const discardPendingIpvResult = useWorkbenchStore((s) => s.discardPendingIpvResult);
  const pendingIpvResultByInstrument = useWorkbenchStore((s) => s.pendingIpvResultByInstrument);
  const preAlignWavelengthByInstrument = useWorkbenchStore((s) => s.preAlignWavelengthByInstrument);
  const requestESign = useWorkbenchStore((s) => s.requestESign);

  const [rightDockOpen, setRightDockOpen] = useState(true);
  const panels = useWorkspacePanels('instrument', rightDockOpen);

  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [editingInstrument, setEditingInstrument] = useState<InstrumentRecord | null>(null);
  const [selfCheckOpen, setSelfCheckOpen] = useState(false);
  const [lampTarget, setLampTarget] = useState<InstrumentRecord | null>(null);
  const [ipvTargetId, setIpvTargetId] = useState<string | null>(null);
  const [switchTarget, setSwitchTarget] = useState<InstrumentRecord | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<InstrumentRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<InstrumentRecord | null>(null);
  const [pendingNav, setPendingNav] = useState<(() => void) | null>(null);
  const [accessoryMenuAnchor, setAccessoryMenuAnchor] = useState<HTMLElement | null>(null);
  const [compactTabs, setCompactTabs] = useState(false);
  const mainPaneRef = useRef<HTMLDivElement | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    anchor: ContextMenuAnchor;
    instrument: InstrumentRecord;
  } | null>(null);

  useEffect(() => {
    const el = mainPaneRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setCompactTabs(width > 0 && width < 720);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!instrumentsLoaded) {
      void loadInstruments();
    }
  }, [instrumentsLoaded, loadInstruments]);

  const connectedInstrument = useMemo(
    () => instruments.find((i) => i.id === connectedInstrumentId) ?? null,
    [instruments, connectedInstrumentId]
  );
  const resolvePendingIpvState = (instrumentId: string | undefined) => {
    if (!instrumentId) return null;
    const pending = pendingIpvResultByInstrument[instrumentId];
    if (!pending) return null;
    if (pending.saving) return 'saving' as const;
    if (connectedInstrumentId !== instrumentId || pending.sessionId !== connectionSessionId) {
      return 'expired' as const;
    }
    return 'pending' as const;
  };
  const ipvTarget = useMemo(
    () => (ipvTargetId ? instruments.find((i) => i.id === ipvTargetId) ?? null : null),
    [instruments, ipvTargetId]
  );

  const selectedInstrument = useMemo(
    () =>
      instruments.find((i) => i.id === selectedInstrumentId) ??
      connectedInstrument ??
      instruments[0] ??
      null,
    [instruments, selectedInstrumentId, connectedInstrument]
  );

  const isSelectedConnected = Boolean(
    selectedInstrument && selectedInstrument.id === connectedInstrumentId
  );

  const isAcquiring =
    instrumentTelemetry.instrumentStatus === 'Acquiring' ||
    tasks.some((t) => t.dto.status === EnumTaskStatus.InProgress);
  const isInterlocked = isAcquiring || selfCheckRunning;
  const isControlInterlocked = isInterlocked || instrumentStateUnknown;

  const guardUnsaved = (action: () => void) => {
    if (instrumentSection === 'manual' && manualDirty) {
      setPendingNav(() => action);
      return;
    }
    action();
  };

  useEffect(() => {
    if (!manualDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [manualDirty]);

  const handleRequestConnect = (inst: InstrumentRecord) => {
    guardUnsaved(() => {
      if (connectedInstrument && connectedInstrument.id !== inst.id) {
        setSwitchTarget(inst);
        return;
      }
      void connectInstrument(inst.id);
    });
  };

  const controlNavItems = useMemo(() => {
    if (!selectedInstrument) return [];
    const items: Array<{
      key: InstrumentControlSection;
      label: string;
      icon: React.ReactNode;
      group: 'core' | 'accessory';
      requiresConnection: boolean;
    }> = [
      { key: 'overview', label: 'Overview', icon: <Cpu size={14} />, group: 'core', requiresConnection: false },
      { key: 'manual', label: 'Manual Control', icon: <SlidersHorizontal size={14} />, group: 'core', requiresConnection: true },
    ];
    for (const acc of selectedInstrument.accessories) {
      if (!acc.connected) continue;
      if (acc.type === 'Peltier') {
        items.push({ key: 'peltier', label: 'Peltier', icon: <Thermometer size={14} />, group: 'accessory', requiresConnection: true });
      } else if (acc.type === 'CellChanger') {
        items.push({ key: 'cellChanger', label: 'Cell Changer', icon: <Layers size={14} />, group: 'accessory', requiresConnection: true });
      } else if (acc.type === 'AutoSampler') {
        items.push({ key: 'autoSampler', label: 'Autosampler', icon: <Grid2X2 size={14} />, group: 'accessory', requiresConnection: true });
      } else if (acc.type === 'Sipper') {
        items.push({ key: 'sipper', label: 'Sipper', icon: <Droplets size={14} />, group: 'accessory', requiresConnection: true });
      } else if (acc.type === 'Stirrer') {
        items.push({ key: 'stirrer', label: 'Stirrer', icon: <Fan size={14} />, group: 'accessory', requiresConnection: true });
      }
    }
    return items;
  }, [selectedInstrument]);

  useEffect(() => {
    if (instrumentSection === 'fleet') return;
    if (!selectedInstrument) {
      setInstrumentSection('fleet');
      return;
    }
    const targetItem = controlNavItems.find((item) => item.key === instrumentSection);
    if (!targetItem || (targetItem.requiresConnection && !isSelectedConnected)) {
      setInstrumentSection('overview');
    }
  }, [selectedInstrument, isSelectedConnected, controlNavItems, instrumentSection, setInstrumentSection]);

  const openAddDialog = () => {
    setEditingInstrument(null);
    setRegistrationOpen(true);
  };

  const openEditDialog = (inst: InstrumentRecord) => {
    setEditingInstrument(inst);
    setRegistrationOpen(true);
  };

  const handleRequestSaveCalibration = (steps: number[]) => {
    if (!connectedInstrument) return;
    const targetId = connectedInstrument.id;
    const targetSession = connectionSessionId;
    const targetName = connectedInstrument.displayName;
    const stepsSnapshot = [...steps];
    requestESign({
      actionLabel: 'Save Cell Changer Calibration',
      signatureName: 'MulticellCalibrationSave',
      description: `Apply ${stepsSnapshot.length} calibrated cell positions to ${targetName}.`,
      auditCode: 'INS_MULTICELL_CAL_SAVE',
      targetId,
      targetName,
      onConfirm: (reason, signer, signedTicket) => {
        void saveCellChangerCalibration(
          stepsSnapshot,
          signer,
          reason,
          signedTicket,
          targetId,
          targetSession
        );
      },
    });
  };

  const controlStateReady = Boolean(
    selectedInstrument && controlStateInstrumentId === selectedInstrument.id
  );

  // Deduplicate errors: if the active control panel already renders its own
  // section error + Retry button, omit that same message from the top banner.
  const activeSectionError =
    instrumentSection !== 'fleet' && instrumentSection !== 'overview'
      ? controlSectionErrors[instrumentSection]
      : undefined;
  const topPartialErrors = instrumentPartialErrors.filter((msg) => msg !== activeSectionError);

  const isEnergyMode = manualControl?.ordinateMode === 'E1' || manualControl?.ordinateMode === 'E2';
  const coreNavItems = controlNavItems.filter((item) => item.group === 'core');
  const accessoryNavItems = controlNavItems.filter((item) => item.group === 'accessory');
  const activeAccessoryItem = accessoryNavItems.find((item) => item.key === instrumentSection) ?? null;

  return (
    <Box
      component="main"
      sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      {/* Workspace Command Bar */}
      <Box
        sx={{
          minHeight: 'var(--wb-toolbar)',
          px: 'var(--wb-inset)',
          py: 0.5,
          flexShrink: 0,
          bgcolor: 'var(--wb-surface)',
          borderBottom: '1px solid var(--wb-rule-header)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.25,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <PanelToggle side="left" name="instrument navigation" open={panels.leftOpen} onToggle={panels.toggleLeft} />
          <Typography variant="h2" noWrap sx={{ fontSize: 16 }}>
            Instrument Control
          </Typography>
          <span className="wb-pill tabular-nums">
            {instruments.length} registered · {connectedInstrument ? 1 : 0} connected
          </span>
          {connectedInstrument && (
            <>
              <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />
              <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center' }}>
                <Box
                  component="i"
                  className={`wb-dot ${isAcquiring ? 'info' : selfCheckRunning || instrumentStateUnknown ? 'warning' : 'good'}`}
                  aria-hidden="true"
                />
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                  {connectedInstrument.displayName}
                </Typography>
                {isControlInterlocked && (
                  <span className="wb-pill">
                    {selfCheckRunning ? 'Self-Check' : isAcquiring ? 'Acquiring' : 'State Unverified'}
                  </span>
                )}
              </Stack>
            </>
          )}
        </Stack>

        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto' }}>
          <Button
            size="small"
            variant={connectedInstrument ? 'outlined' : 'contained'}
            startIcon={<Plus size={14} />}
            disabled={instrumentBusy}
            onClick={openAddDialog}
          >
            Add Instrument
          </Button>
          {isSelectedConnected && instrumentSection !== 'fleet' && (
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={<RotateCcw size={14} />}
                disabled={instrumentBusy || isControlInterlocked || isEnergyMode}
                onClick={() => void runAutoZero()}
              >
                AutoZero
              </Button>
              <Button
                size="small"
                variant="outlined"
                startIcon={<ShieldAlert size={14} />}
                disabled={instrumentBusy || isControlInterlocked}
                onClick={() => setSelfCheckOpen(true)}
              >
                Run Self-Check
              </Button>
            </>
          )}
          <PanelToggle
            side="right"
            name="instrument inspector"
            open={rightDockOpen}
            onToggle={() => setRightDockOpen((prev) => !prev)}
          />
        </Stack>
      </Box>

      {/* 3-Pane Resizable Body */}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <ResizeGroup {...panels.groupProps}>
          {panels.leftOpen && (
            <>
              <Panel
                id="instrument-left"
                panelRef={panels.left}
                defaultSize={spacing.shell.navigationWidth}
                minSize={200}
                maxSize={360}
              >
                <Box
                  sx={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    bgcolor: 'var(--wb-surface)',
                    overflowY: 'auto',
                  }}
                >
                  {/* Fleet section */}
                  <Box sx={{ p: 1 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ px: 1, pb: 0.5, display: 'block', fontWeight: 600, letterSpacing: '0.02em' }}
                    >
                      INSTRUMENTS
                    </Typography>
                    <List dense disablePadding>
                      <ListItemButton
                        selected={instrumentSection === 'fleet'}
                        onClick={() =>
                          guardUnsaved(() => {
                            setManualDirty(false);
                            setInstrumentSection('fleet');
                          })
                        }
                        sx={{
                          borderRadius: 'var(--wb-radius)',
                          mb: 0.25,
                          borderLeft: instrumentSection === 'fleet' ? '2px solid var(--wb-accent)' : '2px solid transparent',
                        }}
                      >
                        <ListItemIcon sx={{ minWidth: 26, color: 'inherit' }}>
                          <LayoutGrid size={14} />
                        </ListItemIcon>
                        <ListItemText
                          primary="All Instruments"
                          slotProps={{ primary: { sx: { fontSize: 12, fontWeight: 500 } } }}
                        />
                        <Typography variant="caption" className="tabular-nums" color="text.secondary">
                          {instruments.length}
                        </Typography>
                      </ListItemButton>

                      {instruments.map((inst) => {
                        const isConnected = inst.id === connectedInstrumentId;
                        const isSelected = inst.id === selectedInstrument?.id && instrumentSection !== 'fleet';
                        const isDefault = inst.id === defaultInstrumentId;
                        return (
                          <ListItemButton
                            key={inst.id}
                            selected={isSelected}
                            onClick={() => {
                              if (inst.id === selectedInstrument?.id && instrumentSection !== 'fleet') return;
                              guardUnsaved(() => {
                                setManualDirty(false);
                                selectInstrument(inst.id);
                                if (inst.id !== connectedInstrumentId || instrumentSection === 'fleet') {
                                  setInstrumentSection('overview');
                                }
                              });
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setContextMenu({
                                anchor: {
                                  anchorEl: e.currentTarget,
                                  mousePosition: { left: e.clientX, top: e.clientY },
                                },
                                instrument: inst,
                              });
                            }}
                            sx={{
                              borderRadius: 'var(--wb-radius)',
                              mb: 0.25,
                              py: 0.5,
                              alignItems: 'flex-start',
                              borderLeft: isSelected ? '2px solid var(--wb-accent)' : '2px solid transparent',
                            }}
                          >
                            <ListItemIcon sx={{ minWidth: 22, mt: 0.4 }}>
                              <Box
                                component="i"
                                className={`wb-dot ${isConnected ? 'good' : inst.status === 'busy' ? 'warning' : ''}`}
                              />
                            </ListItemIcon>
                            <ListItemText
                              primary={inst.displayName}
                              secondary={`${inst.subType} · ${inst.accessories.length} acc.`}
                              slotProps={{
                                primary: { noWrap: true, sx: { fontSize: 12, fontWeight: isConnected ? 600 : 400 } },
                                secondary: { noWrap: true, sx: { fontSize: 11 } },
                              }}
                            />
                            {isDefault && (
                              <Star
                                size={12}
                                aria-label="Default instrument"
                                style={{ marginTop: 4, flexShrink: 0, color: 'var(--wb-accent)' }}
                              />
                            )}
                          </ListItemButton>
                        );
                      })}
                    </List>
                  </Box>
                </Box>
              </Panel>
              <ResizeHandle />
            </>
          )}

          {/* Central Control Canvas */}
          <Panel id="instrument-main" minSize={360}>
            <Box
              ref={mainPaneRef}
              sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                bgcolor: 'var(--wb-bg)',
              }}
            >
              {instrumentSection !== 'fleet' && selectedInstrument && (
                <Box
                  sx={{
                    flexShrink: 0,
                    bgcolor: 'var(--wb-surface)',
                    borderBottom: '1px solid var(--wb-rule-header)',
                    px: 'var(--wb-inset)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                  }}
                >
                  {compactTabs && accessoryNavItems.length > 0 ? (
                    <>
                      <Tabs
                        value={activeAccessoryItem ? false : instrumentSection}
                        onChange={(_, val: InstrumentControlSection) =>
                          guardUnsaved(() => {
                            if (val !== 'manual') setManualDirty(false);
                            setInstrumentSection(val);
                          })
                        }
                        sx={{
                          minHeight: 36,
                          '& .MuiTab-root': {
                            minHeight: 36,
                            minWidth: 0,
                            px: 1.25,
                            py: 0.5,
                            fontSize: 12,
                            gap: 0.75,
                          },
                        }}
                      >
                        {coreNavItems.map((item) => (
                          <Tab
                            key={item.key}
                            value={item.key}
                            icon={item.icon as React.ReactElement}
                            iconPosition="start"
                            label={item.label}
                            disabled={item.requiresConnection && !isSelectedConnected}
                          />
                        ))}
                      </Tabs>
                      <Button
                        size="small"
                        variant={activeAccessoryItem ? 'outlined' : 'text'}
                        color={activeAccessoryItem ? 'primary' : 'inherit'}
                        disabled={!isSelectedConnected}
                        endIcon={<ChevronDown size={14} />}
                        onClick={(e) => setAccessoryMenuAnchor(e.currentTarget)}
                        sx={{ flexShrink: 0, fontSize: 12 }}
                      >
                        {activeAccessoryItem ? activeAccessoryItem.label : `Accessories (${accessoryNavItems.length})`}
                      </Button>
                      <Menu
                        anchorEl={accessoryMenuAnchor}
                        open={accessoryMenuAnchor !== null}
                        onClose={() => setAccessoryMenuAnchor(null)}
                      >
                        {accessoryNavItems.map((item) => (
                          <MenuItem
                            key={item.key}
                            selected={instrumentSection === item.key}
                            onClick={() => {
                              setAccessoryMenuAnchor(null);
                              guardUnsaved(() => {
                                setManualDirty(false);
                                setInstrumentSection(item.key);
                              });
                            }}
                          >
                            <ListItemIcon sx={{ minWidth: 26 }}>{item.icon}</ListItemIcon>
                            <ListItemText primary={item.label} />
                          </MenuItem>
                        ))}
                      </Menu>
                    </>
                  ) : (
                    <Tabs
                      value={instrumentSection}
                      onChange={(_, val: InstrumentControlSection) =>
                        guardUnsaved(() => {
                          if (val !== 'manual') setManualDirty(false);
                          setInstrumentSection(val);
                        })
                      }
                      variant="scrollable"
                      scrollButtons="auto"
                      sx={{
                        minHeight: 36,
                        '& .MuiTab-root': {
                          minHeight: 36,
                          minWidth: 0,
                          px: 1.5,
                          py: 0.5,
                          fontSize: 12,
                          gap: 0.75,
                        },
                      }}
                    >
                      {controlNavItems.map((item) => (
                        <Tab
                          key={item.key}
                          value={item.key}
                          icon={item.icon as React.ReactElement}
                          iconPosition="start"
                          label={item.label}
                          disabled={item.requiresConnection && !isSelectedConnected}
                        />
                      ))}
                    </Tabs>
                  )}
                </Box>
              )}

              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                  p: 'var(--wb-workspace-inset)',
                }}
              >
                {instrumentStateUnknown && connectedInstrument && (
                  <Alert
                    severity="warning"
                    action={
                      <Button
                        size="small"
                        color="inherit"
                        disabled={instrumentBusy || isInterlocked}
                        onClick={() => void connectInstrument(connectedInstrument.id)}
                      >
                        Reconnect
                      </Button>
                    }
                    sx={{ mb: 2 }}
                  >
                    Instrument state is unverified after a failed self-check or disconnect. Control commands are locked until reconnected.
                  </Alert>
                )}

                {(instrumentLoadError || topPartialErrors.length > 0) && (
                  <Alert
                    severity={instrumentLoadError ? 'error' : 'warning'}
                    action={
                      <Button
                        size="small"
                        color="inherit"
                        startIcon={<RefreshCw size={13} />}
                        onClick={() =>
                          void (instrumentLoadError ? loadInstruments() : retryControlState())
                        }
                      >
                        Retry
                      </Button>
                    }
                    sx={{ mb: 2 }}
                  >
                    {instrumentLoadError ?? topPartialErrors.join(' ')}
                  </Alert>
                )}

                {instrumentSection === 'fleet' || !selectedInstrument ? (
                <InstrumentFleetView
                  instruments={instruments}
                  selectedId={selectedInstrument?.id ?? null}
                  connectedId={connectedInstrumentId}
                  defaultId={defaultInstrumentId}
                  busy={instrumentBusy}
                  interlocked={isInterlocked}
                  onSelect={(id) => selectInstrument(id)}
                  onConnect={handleRequestConnect}
                  onDisconnect={(inst) => setDisconnectTarget(inst)}
                  onSetDefault={(id) => void setDefaultInstrument(id)}
                  onAdd={openAddDialog}
                  onEdit={openEditDialog}
                  onRemove={(inst) => setArchiveTarget(inst)}
                  onLampAfterSelfCheck={(inst) => setLampTarget(inst)}
                />
              ) : instrumentSection === 'overview' || !isSelectedConnected ? (
                <InstrumentOverviewSection
                  instrument={selectedInstrument}
                  isConnected={isSelectedConnected}
                  hasOtherConnected={Boolean(connectedInstrument && connectedInstrument.id !== selectedInstrument.id)}
                  isDefault={selectedInstrument.id === defaultInstrumentId}
                  pendingIpvState={resolvePendingIpvState(selectedInstrument.id)}
                  interlocked={isInterlocked}
                  telemetry={instrumentTelemetry}
                  peltierTelemetry={peltierTelemetry}
                  accessoryTelemetry={accessoryTelemetry}
                  busy={instrumentBusy}
                  onConnect={() => handleRequestConnect(selectedInstrument)}
                  onDisconnect={() => setDisconnectTarget(selectedInstrument)}
                  onSetDefault={() =>
                    void setDefaultInstrument(
                      selectedInstrument.id === defaultInstrumentId ? null : selectedInstrument.id
                    )
                  }
                  onLampAfterSelfCheck={() => setLampTarget(selectedInstrument)}
                  onConfigureIpv={() => setIpvTargetId(selectedInstrument.id)}
                  onOpenSection={setInstrumentSection}
                  onEdit={() => openEditDialog(selectedInstrument)}
                />
              ) : instrumentSection === 'manual' ? (
                controlStateReady && manualControl && !controlSectionErrors.manual ? (
                  <ManualControlSection
                    instrument={selectedInstrument}
                    setting={manualControl}
                    preAlignWavelength={preAlignWavelengthByInstrument[selectedInstrument.id]}
                    interlocked={isControlInterlocked}
                    onApply={applyManualControl}
                    onAutoZero={runAutoZero}
                    onDirtyChange={setManualDirty}
                  />
                ) : (
                  <Alert
                    severity={controlSectionErrors.manual ? 'error' : 'info'}
                    action={
                      controlSectionErrors.manual ? (
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<RefreshCw size={13} />}
                          onClick={() => void retryControlState('manual')}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  >
                    {controlSectionErrors.manual ??
                      (controlStateLoading
                        ? 'Loading manual control settings…'
                        : 'Manual control settings are not available.')}
                  </Alert>
                )
              ) : instrumentSection === 'peltier' ? (
                controlStateReady && peltierControl && !controlSectionErrors.peltier ? (
                  <PeltierControlSection
                    setting={peltierControl}
                    telemetry={peltierTelemetry}
                    interlocked={isControlInterlocked}
                    onApplySetting={applyPeltierSetting}
                    onTogglePower={togglePeltierPower}
                    onApplyProbeOffset={applyPeltierProbeOffset}
                    onAutoTune={runPeltierAutoTune}
                  />
                ) : (
                  <Alert
                    severity={controlSectionErrors.peltier ? 'error' : 'info'}
                    action={
                      controlSectionErrors.peltier ? (
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<RefreshCw size={13} />}
                          onClick={() => void retryControlState('peltier')}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  >
                    {controlSectionErrors.peltier ?? 'Loading Peltier settings…'}
                  </Alert>
                )
              ) : instrumentSection === 'cellChanger' ? (
                controlStateReady && cellChangerControl && !controlSectionErrors.cellChanger ? (
                  <CellChangerControlSection
                    instrument={selectedInstrument}
                    setting={cellChangerControl}
                    calibrationTrace={cellChangerCalibrationTrace}
                    themeMode={themeMode}
                    interlocked={isControlInterlocked}
                    onMove={moveCellChanger}
                    onRunCalibration={runCellChangerCalibration}
                    onRequestSaveCalibration={handleRequestSaveCalibration}
                  />
                ) : (
                  <Alert
                    severity={controlSectionErrors.cellChanger ? 'error' : 'info'}
                    action={
                      controlSectionErrors.cellChanger ? (
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<RefreshCw size={13} />}
                          onClick={() => void retryControlState('cellChanger')}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  >
                    {controlSectionErrors.cellChanger ?? 'Loading Cell Changer settings…'}
                  </Alert>
                )
              ) : instrumentSection === 'autoSampler' ? (
                controlStateReady && autosamplerControl && !controlSectionErrors.autoSampler ? (
                  <AutosamplerControlSection
                    instrument={selectedInstrument}
                    setting={autosamplerControl}
                    interlocked={isControlInterlocked}
                    onUpdateSetting={updateAutosamplerSetting}
                    onGotoPosition={gotoAutosamplerPosition}
                    onSetDepth={setAutosamplerProbeDepth}
                  />
                ) : (
                  <Alert
                    severity={controlSectionErrors.autoSampler ? 'error' : 'info'}
                    action={
                      controlSectionErrors.autoSampler ? (
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<RefreshCw size={13} />}
                          onClick={() => void retryControlState('autoSampler')}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  >
                    {controlSectionErrors.autoSampler ?? 'Loading Autosampler settings…'}
                  </Alert>
                )
              ) : instrumentSection === 'sipper' ? (
                controlStateReady && sipperControl && !controlSectionErrors.sipper ? (
                  <SipperControlSection
                    setting={sipperControl}
                    interlocked={isControlInterlocked}
                    onFill={fillSipper}
                    onFlush={flushSipper}
                  />
                ) : (
                  <Alert
                    severity={controlSectionErrors.sipper ? 'error' : 'info'}
                    action={
                      controlSectionErrors.sipper ? (
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<RefreshCw size={13} />}
                          onClick={() => void retryControlState('sipper')}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  >
                    {controlSectionErrors.sipper ?? 'Loading Sipper settings…'}
                  </Alert>
                )
              ) : instrumentSection === 'stirrer' ? (
                controlStateReady && stirrerSpeed !== null && !controlSectionErrors.stirrer ? (
                  <StirrerControlSection
                    speed={stirrerSpeed}
                    interlocked={isControlInterlocked}
                    onApply={applyStirrerSpeed}
                  />
                ) : (
                  <Alert
                    severity={controlSectionErrors.stirrer ? 'error' : 'info'}
                    action={
                      controlSectionErrors.stirrer ? (
                        <Button
                          size="small"
                          color="inherit"
                          startIcon={<RefreshCw size={13} />}
                          onClick={() => void retryControlState('stirrer')}
                        >
                          Retry
                        </Button>
                      ) : undefined
                    }
                  >
                    {controlSectionErrors.stirrer ?? 'Loading Stirrer state…'}
                  </Alert>
                )
              ) : (
                <Stack spacing={1} sx={{ alignItems: 'center', py: 6, color: 'var(--wb-muted)' }}>
                  <Server size={20} />
                  <Typography variant="body2">Select a section to configure.</Typography>
                </Stack>
              )}
              </Box>
            </Box>
          </Panel>

          {rightDockOpen && (
            <>
              <ResizeHandle />
              <Panel
                id="instrument-right"
                panelRef={panels.right}
                defaultSize={spacing.shell.inspectorWidth}
                minSize={240}
                maxSize={460}
              >
                <InstrumentRightDock
                  instrument={selectedInstrument}
                  isDefault={selectedInstrument?.id === defaultInstrumentId}
                  pendingIpvState={resolvePendingIpvState(selectedInstrument?.id)}
                />
              </Panel>
            </>
          )}
        </ResizeGroup>
      </Box>

      {/* Context Menu for Left Fleet List */}
      <WorkbenchContextMenu anchor={contextMenu?.anchor ?? null} onClose={() => setContextMenu(null)}>
        {contextMenu && (
          <MenuItem
            disabled={isInterlocked}
            onClick={() => {
              const target = contextMenu.instrument;
              setContextMenu(null);
              if (target.id === connectedInstrumentId) {
                guardUnsaved(() => setDisconnectTarget(target));
              } else {
                handleRequestConnect(target);
              }
            }}
          >
            {contextMenu.instrument.id === connectedInstrumentId
              ? 'Disconnect'
              : connectedInstrument
                ? 'Switch Instrument'
                : 'Connect'}
          </MenuItem>
        )}
        {contextMenu && (
          <MenuItem
            onClick={() => {
              const target = contextMenu.instrument;
              setContextMenu(null);
              void setDefaultInstrument(target.id === defaultInstrumentId ? null : target.id);
            }}
          >
            {contextMenu.instrument.id === defaultInstrumentId ? 'Clear Default' : 'Set as Default'}
          </MenuItem>
        )}
        {contextMenu && getInstrumentCapabilities(contextMenu.instrument.subType).supportsLampAfterSelfCheck && (
          <MenuItem
            onClick={() => {
              const target = contextMenu.instrument;
              setContextMenu(null);
              setLampTarget(target);
            }}
          >
            Lamp After Self-Check
          </MenuItem>
        )}
        {contextMenu && (
          <MenuItem
            onClick={() => {
              const target = contextMenu.instrument;
              setContextMenu(null);
              openEditDialog(target);
            }}
          >
            Edit Instrument
          </MenuItem>
        )}
        {contextMenu && (
          <MenuItem
            disabled={contextMenu.instrument.id === connectedInstrumentId}
            sx={{ color: 'var(--wb-danger)' }}
            onClick={() => {
              const target = contextMenu.instrument;
              setContextMenu(null);
              setArchiveTarget(target);
            }}
          >
            Remove Instrument
          </MenuItem>
        )}
      </WorkbenchContextMenu>

      {/* Dialogs */}
      {registrationOpen && (
        <InstrumentRegistrationDialog
          open={registrationOpen}
          instrument={editingInstrument}
          onClose={() => setRegistrationOpen(false)}
        />
      )}

      <SelfCheckDialog
        open={selfCheckOpen}
        instrument={isSelectedConnected ? selectedInstrument : null}
        onClose={() => setSelfCheckOpen(false)}
        onRunningChange={setSelfCheckRunning}
        onComplete={(result) => {
          if (!selectedInstrument) return;
          void finalizeSelfCheckResult(selectedInstrument, result);
        }}
      />

      <LampAfterSelfCheckDialog
        open={lampTarget !== null}
        instrument={lampTarget}
        onClose={() => setLampTarget(null)}
        onSave={async (setting) => {
          if (!lampTarget) return;
          await updateLampAfterSelfCheck(lampTarget.id, setting);
        }}
      />

      <InstrumentIpvDialog
        open={ipvTarget !== null}
        instrument={ipvTarget}
        setups={ipvSetups}
        pendingResult={ipvTarget ? pendingIpvResultByInstrument[ipvTarget.id] ?? null : null}
        currentSessionId={connectionSessionId}
        canPerform={Boolean(ipvTarget && ipvTarget.id === connectedInstrumentId && !isControlInterlocked)}
        onClose={() => setIpvTargetId(null)}
        onSetDefault={async (setupName) => {
          if (!ipvTarget) return;
          await setDefaultIpvSetup(ipvTarget.id, setupName);
        }}
        onPerform={async (setupName) => {
          if (!ipvTarget) return { ok: false, error: 'No instrument selected.' };
          return performIpv(
            ipvTarget.id,
            setupName,
            undefined,
            undefined,
            undefined,
            connectionSessionId
          );
        }}
        onRequestSaveResult={(performId, setupName, status, runSessionId) => {
          if (!ipvTarget) return;
          const target = ipvTarget;
          requestESign({
            actionLabel: 'Save IPV Results',
            signatureName: 'IPVPerformSave',
            description: `Save IPV "${setupName}" (${status}) result (${performId}) for ${target.displayName}.`,
            auditCode: 'IPV_RESULTS_SAVE',
            targetId: performId,
            targetName: `${target.displayName} · ${setupName}`,
            onConfirm: (reason, signer, signedTicket) => {
              void saveIpvResult(
                target.id,
                performId,
                setupName,
                status,
                signer,
                reason,
                signedTicket,
                runSessionId
              );
            },
          });
        }}
        onDiscardPending={() => {
          if (!ipvTarget) return;
          discardPendingIpvResult(ipvTarget.id);
        }}
      />

      {/* Unsaved manual changes confirmation */}
      <Dialog
        open={pendingNav !== null}
        onClose={() => setPendingNav(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Unsaved Manual Changes</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            Discard unapplied Manual Control changes and leave this view?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setPendingNav(null)}>
            Stay
          </Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => {
              const next = pendingNav;
              setPendingNav(null);
              next?.();
            }}
          >
            Discard Changes
          </Button>
        </DialogActions>
      </Dialog>

      {/* Switch instrument confirmation */}
      <Dialog
        open={switchTarget !== null}
        onClose={() => setSwitchTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Switch Instrument?</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            Disconnect {connectedInstrument?.displayName} and connect {switchTarget?.displayName}?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setSwitchTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              const target = switchTarget;
              setSwitchTarget(null);
              if (target) void connectInstrument(target.id);
            }}
          >
            Switch Instrument
          </Button>
        </DialogActions>
      </Dialog>

      {/* Disconnect confirmation */}
      <Dialog
        open={disconnectTarget !== null}
        onClose={() => setDisconnectTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Disconnect Instrument</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            Release lock and disconnect from {disconnectTarget?.displayName}?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setDisconnectTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              const target = disconnectTarget;
              setDisconnectTarget(null);
              if (target) void disconnectInstrument(target.id);
            }}
          >
            Disconnect
          </Button>
        </DialogActions>
      </Dialog>

      {/* Remove instrument confirmation */}
      <Dialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Remove Instrument</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            Remove {archiveTarget?.displayName} from the registered instrument list? Historical results remain accessible.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setArchiveTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              const target = archiveTarget;
              setArchiveTarget(null);
              if (target) void archiveInstrument(target.id);
            }}
          >
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
