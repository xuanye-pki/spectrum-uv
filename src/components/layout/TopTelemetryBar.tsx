import { Box, Button, FormControlLabel, IconButton, Stack, Switch, Tooltip, Typography } from '@mui/material';
import { Moon, ShieldCheck, Sun } from 'lucide-react';
import { motion, spacing } from '@/theme/designTokens';
import { TelemetryReadings } from './TelemetryReadings';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function TopTelemetryBar() {
  const collapsed = useWorkbenchStore((s) => s.sidebarCollapsed);
  const alignEnabled = useWorkbenchStore((s) => s.alignEnabled);
  const setAlignEnabled = useWorkbenchStore((s) => s.setAlignEnabled);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const instrumentManualDirty = useWorkbenchStore((s) => s.instrumentManualDirty);
  const instrumentStatus = useWorkbenchStore((s) => s.instrumentTelemetry.instrumentStatus);
  const alignBlockReason = selfCheckRunning
    ? 'Blocked while System Self-Check is running'
    : instrumentStateUnknown
      ? 'Instrument state is unverified. Reconnect first.'
      : instrumentStatus === 'Acquiring'
        ? 'Blocked while acquisition is in progress'
        : instrumentManualDirty
          ? 'Apply or reset Manual Control changes before toggling Alignment'
          : null;
  const alignDisabled = Boolean(alignBlockReason);
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const toggleThemeMode = useWorkbenchStore((s) => s.toggleThemeMode);
  const density = useWorkbenchStore((s) => s.density);
  const toggleDensity = useWorkbenchStore((s) => s.toggleDensity);

  const isCompact = density === 'compact';
  const isDark = themeMode === 'dark';

  return (
    <Box
      component="header"
      sx={{
        height: 'var(--wb-toolbar-top)',
        flexShrink: 0,
        pr: 'var(--wb-inset)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: 'var(--wb-chrome)',
        borderBottom: '1px solid var(--wb-rule)',
        gap: 1.5,
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: 'center',
            flexShrink: 0,
            width: collapsed ? spacing.shell.activityBar : spacing.shell.sidebarExpanded,
            pl: 'var(--wb-inset)',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            transition: `width ${motion.stateChange.duration}ms ${motion.stateChange.timingFunction}`,
            '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            '@media (max-width: 679px)': { width: spacing.shell.activityBar },
          }}
        >
          <Box
            aria-hidden="true"
            sx={{
              width: 22,
              height: 22,
              borderRadius: 'var(--wb-radius)',
              bgcolor: 'var(--wb-brand)',
              color: 'var(--wb-on-brand)',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 600,
              fontSize: 11,
              flexShrink: 0,
            }}
          >
            UV
          </Box>
          {!collapsed && (
            <Typography
              variant="subtitle1"
              noWrap
              sx={{ fontSize: 14, fontWeight: 600, '@media (max-width: 679px)': { display: 'none' } }}
            >
              Spectrum UV
            </Typography>
          )}
        </Stack>

        <TelemetryReadings />
      </Stack>

      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
        <Tooltip title={alignBlockReason ?? ''}>
          <span>
            <FormControlLabel
              sx={{ m: 0, flexShrink: 0, display: { xs: 'none', md: 'inline-flex' } }}
              control={
                <Switch
                  size="small"
                  checked={alignEnabled}
                  disabled={alignDisabled}
                  onChange={(e) => setAlignEnabled(e.target.checked)}
                />
              }
              label={<Typography variant="body2">Align</Typography>}
            />
          </span>
        </Tooltip>

        <Box sx={{ width: '1px', height: 14, bgcolor: 'var(--wb-rule-strong)', opacity: 0.55, display: { xs: 'none', md: 'block' } }} />

        <Tooltip title={isCompact ? 'Switch to standard density' : 'Switch to compact density'}>
          <Button
            color="inherit"
            onClick={toggleDensity}
            aria-pressed={isCompact}
            sx={{
              minHeight: 24,
              height: 24,
              px: 1,
              fontSize: 12,
              color: isCompact ? 'primary.main' : 'text.primary',
              bgcolor: isCompact ? 'var(--wb-selection)' : 'transparent',
            }}
          >
            {isCompact ? 'Compact' : 'Standard'}
          </Button>
        </Tooltip>

        <Tooltip title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
          <IconButton
            color="inherit"
            onClick={toggleThemeMode}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            sx={{ color: 'var(--wb-text)' }}
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </IconButton>
        </Tooltip>

        <Tooltip title="Supervisor · 21 CFR Part 11">
          <Box sx={{ alignItems: 'center', gap: 0.75, fontSize: 12, color: 'text.secondary', display: { xs: 'none', md: 'inline-flex' } }}>
            <ShieldCheck size={13} aria-hidden="true" />
            <Box component="span" sx={{ display: { xs: 'none', lg: 'inline' } }}>Supervisor · 21 CFR Part 11</Box>
          </Box>
        </Tooltip>
      </Stack>
    </Box>
  );
}
