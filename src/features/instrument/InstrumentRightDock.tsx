import { Box, Divider, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import type { InstrumentRecord } from '@/contracts';
import { formatDateTimeWithTz } from '@/utils/dateTime';
import {
  AccessoryTag,
  InstrumentIpvBadge,
  InstrumentStatusBadge,
  PendingIpvBadge,
  type PendingIpvBadgeState,
} from './InstrumentBadges';

interface InstrumentRightDockProps {
  instrument: InstrumentRecord | null;
  isDefault: boolean;
  pendingIpvState?: PendingIpvBadgeState | null;
}

export function InstrumentRightDock({
  instrument,
  isDefault,
  pendingIpvState = null,
}: InstrumentRightDockProps) {
  const { t } = useTranslation('instrument');
  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'var(--wb-surface)',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          minHeight: 'var(--wb-panel-header)',
          px: 'var(--wb-inset)',
          bgcolor: 'var(--wb-subtle)',
          display: 'flex',
          alignItems: 'center',
          borderBottom: '1px solid var(--wb-rule-header)',
          flexShrink: 0,
        }}
      >
        <Typography variant="h3" component="h2" noWrap>
          {t('inspector.title')}
        </Typography>
      </Box>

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
        {instrument ? (
          <>
            <Stack spacing={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h3"
                  sx={{ overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: 1.35 }}
                >
                  {instrument.displayName}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                  {instrument.subType} · {instrument.deviceSource === 'simulator' ? t('common.simulator') : t('common.physical')}
                </Typography>
              </Box>

              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
                <InstrumentStatusBadge status={instrument.status} verified={Boolean(instrument.verifiedAt)} />
                <InstrumentIpvBadge status={instrument.ipvStatus} />
                {pendingIpvState && <PendingIpvBadge state={pendingIpvState} />}
                {isDefault && <span className="wb-pill">{t('common.default')}</span>}
              </Stack>
            </Stack>

            <Divider />

            <Box
              component="dl"
              sx={{
                m: 0,
                display: 'grid',
                gridTemplateColumns: '96px minmax(0, 1fr)',
                rowGap: 0.75,
                columnGap: 1,
                fontSize: 12,
                lineHeight: '18px',
              }}
            >
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('inspector.serialNo')}</Box>
              <Box component="dd" className="tabular-nums" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.serialNumber || '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('inspector.agent')}</Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.agentName}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('inspector.endpoint')}</Box>
              <Box component="dd" className="tabular-nums" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.connectionType === 'tcp'
                  ? `${instrument.host ?? '—'}:${instrument.port ?? '—'}`
                  : instrument.comPort ?? '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('inspector.location')}</Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.location || '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('inspector.lastConnected')}</Box>
              <Box component="dd" className="tabular-nums" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.lastConnectedAt ? formatDateTimeWithTz(instrument.lastConnectedAt) : '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>{t('inspector.lockedBy')}</Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.lockedBy || '—'}
              </Box>
            </Box>

            <Divider />

            <Stack spacing={0.75}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('inspector.accessoriesHeading', { count: instrument.accessories.length })}
              </Typography>
              {instrument.accessories.length > 0 ? (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                  {instrument.accessories.map((acc) => (
                    <AccessoryTag key={acc.type} type={acc.type} label={acc.name} />
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">{t('common.none')}</Typography>
              )}
            </Stack>

            {instrument.notes && (
              <>
                <Divider />
                <Stack spacing={0.5}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    {t('inspector.notes')}
                  </Typography>
                  <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                    {instrument.notes}
                  </Typography>
                </Stack>
              </>
            )}
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {t('inspector.emptyPrompt')}
          </Typography>
        )}
      </Box>
    </Box>
  );
}
