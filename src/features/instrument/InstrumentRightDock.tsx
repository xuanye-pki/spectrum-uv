import { Box, Divider, Stack, Typography } from '@mui/material';
import type { InstrumentRecord } from '@/contracts';
import { formatDateTimeWithTz } from '@/utils/dateTime';
import { AccessoryTag, InstrumentIpvBadge, InstrumentStatusBadge } from './InstrumentBadges';

interface InstrumentRightDockProps {
  instrument: InstrumentRecord | null;
  isDefault: boolean;
  hasPendingIpv?: boolean;
}

export function InstrumentRightDock({
  instrument,
  isDefault,
  hasPendingIpv = false,
}: InstrumentRightDockProps) {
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
          Instrument Inspector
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
                  {instrument.subType} · {instrument.deviceSource === 'simulator' ? 'Simulator' : 'Physical'}
                </Typography>
              </Box>

              <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
                <InstrumentStatusBadge status={instrument.status} verified={Boolean(instrument.verifiedAt)} />
                <InstrumentIpvBadge status={instrument.ipvStatus} />
                {hasPendingIpv && (
                  <span
                    className="wb-pill"
                    style={{
                      background: 'var(--wb-warning-bg)',
                      color: 'var(--wb-warning)',
                      borderColor: 'var(--wb-warning)',
                    }}
                  >
                    Pending Signature
                  </span>
                )}
                {isDefault && <span className="wb-pill">Default</span>}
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
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>Serial No.</Box>
              <Box component="dd" className="tabular-nums" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.serialNumber || '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>Agent</Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.agentName}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>Endpoint</Box>
              <Box component="dd" className="tabular-nums" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.connectionType === 'tcp'
                  ? `${instrument.host ?? '—'}:${instrument.port ?? '—'}`
                  : instrument.comPort ?? '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>Location</Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.location || '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>Last Connected</Box>
              <Box component="dd" className="tabular-nums" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.lastConnectedAt ? formatDateTimeWithTz(instrument.lastConnectedAt) : '—'}
              </Box>
              <Box component="dt" sx={{ color: 'var(--wb-muted)' }}>Locked By</Box>
              <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
                {instrument.lockedBy || '—'}
              </Box>
            </Box>

            <Divider />

            <Stack spacing={0.75}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Accessories ({instrument.accessories.length})
              </Typography>
              {instrument.accessories.length > 0 ? (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                  {instrument.accessories.map((acc) => (
                    <AccessoryTag key={acc.type} type={acc.type} label={acc.name} />
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">None</Typography>
              )}
            </Stack>

            {instrument.notes && (
              <>
                <Divider />
                <Stack spacing={0.5}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Notes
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
            Select an instrument to inspect hardware details.
          </Typography>
        )}
      </Box>
    </Box>
  );
}
