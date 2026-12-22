import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowLeftRight,
  Cpu,
  HardDrive,
  MoreVertical,
  Plug,
  PlugZap,
  Plus,
  Star,
} from 'lucide-react';
import type { InstrumentRecord } from '@/contracts';
import { getInstrumentCapabilities } from '@/contracts';
import { AccessoryTag, InstrumentIpvBadge, InstrumentStatusBadge } from './InstrumentBadges';

interface InstrumentFleetViewProps {
  instruments: InstrumentRecord[];
  selectedId: string | null;
  connectedId: string | null;
  defaultId: string | null;
  busy: boolean;
  interlocked?: boolean;
  onSelect: (id: string) => void;
  onConnect: (instrument: InstrumentRecord) => void;
  onDisconnect: (instrument: InstrumentRecord) => void;
  onSetDefault: (id: string | null) => void;
  onAdd: () => void;
  onEdit: (instrument: InstrumentRecord) => void;
  onRemove: (instrument: InstrumentRecord) => void;
  onLampAfterSelfCheck: (instrument: InstrumentRecord) => void;
}

export function InstrumentFleetView({
  instruments,
  selectedId,
  connectedId,
  defaultId,
  busy,
  interlocked = false,
  onSelect,
  onConnect,
  onDisconnect,
  onSetDefault,
  onAdd,
  onEdit,
  onRemove,
  onLampAfterSelfCheck,
}: InstrumentFleetViewProps) {
  const { t } = useTranslation('instrument');
  const [menuState, setMenuState] = useState<{
    anchor: HTMLElement;
    instrument: InstrumentRecord;
  } | null>(null);

  if (instruments.length === 0) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1.5,
          p: 4,
          color: 'var(--wb-muted)',
        }}
      >
        <Typography variant="body1">{t('fleet.empty')}</Typography>
        <Button variant="contained" startIcon={<Plus size={14} />} onClick={onAdd}>
          {t('actions.addInstrument')}
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ containerType: 'inline-size', width: '100%' }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          gap: 2,
          '@container (min-width: 680px)': {
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          },
          '@container (min-width: 1080px)': {
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          },
        }}
      >
        {instruments.map((inst) => {
          const isConnected = inst.id === connectedId;
          const isSelected = inst.id === selectedId;
          const isDefault = inst.id === defaultId;
          const address =
            inst.connectionType === 'tcp'
              ? inst.host && inst.port
                ? t('fleet.tcpAddress', { host: inst.host, port: inst.port })
                : '—'
              : inst.comPort
                ? t('fleet.comAddress', { port: inst.comPort })
                : '—';

          return (
            <Paper
              key={inst.id}
              variant="outlined"
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              data-testid={`instrument-card-${inst.id}`}
              onClick={() => onSelect(inst.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(inst.id);
                }
              }}
              sx={{
                p: 'var(--wb-card-pad)',
                bgcolor: 'var(--wb-surface)',
                borderColor: isSelected ? 'var(--wb-accent)' : 'var(--wb-rule)',
                boxShadow: isSelected ? '0 0 0 1px var(--wb-accent)' : 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 1.5,
                cursor: 'pointer',
                '&:focus-visible': {
                  outline: '2px solid var(--wb-focus)',
                  outlineOffset: '2px',
                },
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: 'var(--wb-radius)',
                      bgcolor: isConnected ? 'var(--wb-selection)' : 'var(--wb-subtle)',
                      color: isConnected ? 'var(--wb-accent)' : 'var(--wb-muted)',
                      border: '1px solid var(--wb-rule)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {inst.deviceSource === 'simulator' ? (
                      <Cpu size={15} aria-hidden="true" />
                    ) : (
                      <HardDrive size={15} aria-hidden="true" />
                    )}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="h3" noWrap title={inst.displayName}>
                      {inst.displayName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {inst.subType}
                    </Typography>
                  </Box>
                </Stack>

                <IconButton
                  size="small"
                  aria-label={t('fleet.moreActionsAria', { name: inst.displayName })}
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuState({ anchor: e.currentTarget, instrument: inst });
                  }}
                >
                  <MoreVertical size={15} />
                </IconButton>
              </Stack>

              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75, alignItems: 'center' }}>
                <InstrumentStatusBadge status={inst.status} verified={Boolean(inst.verifiedAt)} />
                <InstrumentIpvBadge status={inst.ipvStatus} />
                {isDefault && (
                  <Box
                    component="span"
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      px: '6px',
                      height: 20,
                      borderRadius: 'var(--wb-radius)',
                      bgcolor: 'var(--wb-selection)',
                      color: 'var(--wb-accent)',
                      border: '1px solid var(--wb-selection-border)',
                      fontSize: 11,
                      fontWeight: 500,
                    }}
                  >
                    <Star size={11} aria-hidden="true" />
                    {t('common.default')}
                  </Box>
                )}
                {inst.deviceSource === 'simulator' && (
                  <span className="wb-pill">{t('common.simulator')}</span>
                )}
              </Stack>

              <Box
                component="dl"
                sx={{
                  m: 0,
                  display: 'grid',
                  gridTemplateColumns: '84px minmax(0, 1fr)',
                  rowGap: 0.5,
                  columnGap: 1,
                  fontSize: 12,
                }}
              >
                <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('fleet.connectionLabel')}</Box>
                <Box component="dd" className="tabular-nums" sx={{ m: 0, color: 'var(--wb-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {address}
                </Box>
                <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('fleet.serialLabel')}</Box>
                <Box component="dd" className="tabular-nums" sx={{ m: 0, color: 'var(--wb-text)' }}>
                  {inst.serialNumber || '—'}
                </Box>
                <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('fleet.accessoriesLabel')}</Box>
                <Box component="dd" sx={{ m: 0 }}>
                  {inst.accessories.length > 0 ? (
                    <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                      {inst.accessories.map((acc) => (
                        <AccessoryTag key={acc.type} type={acc.type} label={acc.name} />
                      ))}
                    </Stack>
                  ) : (
                    <Typography variant="caption" color="text.secondary">{t('common.none')}</Typography>
                  )}
                </Box>
              </Box>

              <Stack
                direction="row"
                spacing={1}
                sx={{
                  mt: 'auto',
                  pt: 1,
                  borderTop: '1px solid var(--wb-rule)',
                  justifyContent: 'flex-end',
                }}
              >
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit(inst);
                  }}
                >
                  {t('actions.edit')}
                </Button>
                {isConnected ? (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    startIcon={<Plug size={13} />}
                    disabled={busy || interlocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDisconnect(inst);
                    }}
                  >
                    {t('actions.disconnect')}
                  </Button>
                ) : (
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={connectedId ? <ArrowLeftRight size={13} /> : <PlugZap size={13} />}
                    disabled={busy || interlocked || inst.status === 'offline' || inst.status === 'lost'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onConnect(inst);
                    }}
                  >
                    {connectedId ? t('actions.switchInstrument') : t('actions.connect')}
                  </Button>
                )}
              </Stack>
            </Paper>
          );
        })}
      </Box>

      <Menu
        anchorEl={menuState?.anchor}
        open={menuState !== null}
        onClose={() => setMenuState(null)}
      >
        {menuState && (
          <MenuItem
            onClick={() => {
              const target = menuState.instrument;
              setMenuState(null);
              onSetDefault(target.id === defaultId ? null : target.id);
            }}
          >
            {menuState.instrument.id === defaultId ? t('actions.clearDefault') : t('actions.setAsDefault')}
          </MenuItem>
        )}
        {menuState && getInstrumentCapabilities(menuState.instrument.subType).supportsLampAfterSelfCheck && (
          <MenuItem
            onClick={() => {
              const target = menuState.instrument;
              setMenuState(null);
              onLampAfterSelfCheck(target);
            }}
          >
            {t('actions.lampAfterSelfCheck')}
          </MenuItem>
        )}
        {menuState && (
          <MenuItem
            onClick={() => {
              const target = menuState.instrument;
              setMenuState(null);
              onEdit(target);
            }}
          >
            {t('actions.editInstrument')}
          </MenuItem>
        )}
        {menuState && (
          <MenuItem
            disabled={menuState.instrument.id === connectedId}
            sx={{ color: 'var(--wb-danger)' }}
            onClick={() => {
              const target = menuState.instrument;
              setMenuState(null);
              onRemove(target);
            }}
          >
            {t('actions.removeInstrument')}
          </MenuItem>
        )}
      </Menu>
    </Box>
  );
}
