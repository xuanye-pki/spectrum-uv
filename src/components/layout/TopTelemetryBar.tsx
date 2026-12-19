import { Box, Button, FormControlLabel, IconButton, Stack, Switch, Tooltip, Typography } from '@mui/material';
import { Activity, Menu, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function TopTelemetryBar() {
  const alignEnabled = useWorkbenchStore((s) => s.alignEnabled);
  const setAlignEnabled = useWorkbenchStore((s) => s.setAlignEnabled);
  const toggleSidebarCollapsed = useWorkbenchStore((s) => s.toggleSidebarCollapsed);
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const toggleThemeMode = useWorkbenchStore((s) => s.toggleThemeMode);
  const density = useWorkbenchStore((s) => s.density);
  const toggleDensity = useWorkbenchStore((s) => s.toggleDensity);
  const instrumentTelemetry = useWorkbenchStore((s) => s.instrumentTelemetry);

  const isCompact = density === 'compact';
  const isDark = themeMode === 'dark';

  return (
    <Box
      component="header"
      sx={{
        height: 'var(--wb-toolbar-top)',
        flexShrink: 0,
        px: 'var(--wb-inset)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: 'var(--wb-chrome)',
        borderBottom: '1px solid var(--wb-rule)',
        gap: 1.5,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
        <Tooltip title="Toggle system navigation (Ctrl+B)">
          <IconButton
            size="small"
            color="inherit"
            onClick={toggleSidebarCollapsed}
            aria-label="Toggle system navigation"
            sx={{ color: 'var(--wb-text)' }}
          >
            <Menu size={16} />
          </IconButton>
        </Tooltip>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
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
          <Typography variant="subtitle1" noWrap sx={{ fontSize: 14, fontWeight: 600 }}>
            Spectrum UV
          </Typography>
          <Box sx={{ width: '1px', height: 14, bgcolor: 'var(--wb-rule-strong)', opacity: 0.6 }} />
          <Typography variant="body2" color="text.secondary" noWrap sx={{ display: { xs: 'none', sm: 'block' } }}>
            UV-Vis Workbench
          </Typography>
        </Stack>

        <Box sx={{ width: '1px', height: 14, bgcolor: 'var(--wb-rule-strong)', opacity: 0.6, mx: 0.5 }} />

        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Box
            component="i"
            className={`wb-dot ${instrumentTelemetry.instrumentStatus === 'Acquiring' ? 'info' : 'good'}`}
            aria-hidden="true"
          />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {instrumentTelemetry.instrumentSubType}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {instrumentTelemetry.instrumentStatus}
          </Typography>
        </Stack>

        <Box
          sx={{
            width: '1px',
            height: 14,
            bgcolor: 'var(--wb-rule-strong)',
            opacity: 0.6,
            mx: 0.5,
            display: { xs: 'none', lg: 'block' },
          }}
        />

        <Stack
          direction="row"
          spacing={1.5}
          className="tabular-nums"
          sx={{
            display: { xs: 'none', lg: 'flex' },
            alignItems: 'center',
            color: 'text.secondary',
            flexShrink: 1,
            minWidth: 0,
            overflow: 'hidden',
          }}
        >
          <Typography variant="body2" noWrap sx={{ flexShrink: 0 }}>
            λ{' '}
            <Box component="strong" sx={{ color: 'text.primary', fontWeight: 600 }}>
              {alignEnabled ? '0.00 nm' : '260.00 nm'}
            </Box>
          </Typography>
          <Typography variant="body2" noWrap sx={{ flexShrink: 0 }}>
            Signal{' '}
            <Box component="strong" sx={{ color: 'text.primary', fontWeight: 600 }}>
              0.4285 A
            </Box>
          </Typography>
          <Typography variant="body2" noWrap sx={{ flexShrink: 0, display: { lg: 'none', xl: 'block' } }}>
            Slit{' '}
            <Box component="strong" sx={{ color: 'text.primary', fontWeight: 600 }}>
              1.00 nm
            </Box>
          </Typography>
          <Typography variant="body2" noWrap sx={{ display: { lg: 'none', xl: 'inline-flex' }, alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
            <Activity size={14} aria-hidden="true" />
            Lamps{' '}
            <Box component="strong" sx={{ color: 'text.primary', fontWeight: 600 }}>
              UV + Vis
            </Box>
          </Typography>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
        <FormControlLabel
          sx={{ m: 0, display: { xs: 'none', md: 'inline-flex' } }}
          control={
            <Switch
              size="small"
              checked={alignEnabled}
              onChange={(e) => setAlignEnabled(e.target.checked)}
            />
          }
          label={<Typography variant="body2">Align</Typography>}
        />

        <Box sx={{ width: '1px', height: 14, bgcolor: 'var(--wb-rule-strong)', opacity: 0.6, display: { xs: 'none', md: 'block' } }} />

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

        <Box className="wb-pill" sx={{ display: { xs: 'none', sm: 'inline-flex' }, bgcolor: 'var(--wb-surface)' }}>
          <ShieldCheck size={13} aria-hidden="true" />
          <span>Supervisor · 21 CFR Part 11</span>
        </Box>
      </Stack>
    </Box>
  );
}
