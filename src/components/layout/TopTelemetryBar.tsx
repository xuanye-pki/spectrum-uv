import { Box, Chip, Divider, FormControlLabel, IconButton, Stack, Switch, Tooltip, Typography } from '@mui/material';
import { Activity, Menu, ShieldCheck } from 'lucide-react';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function TopTelemetryBar() {
  const alignEnabled = useWorkbenchStore((s) => s.alignEnabled);
  const setAlignEnabled = useWorkbenchStore((s) => s.setAlignEnabled);
  const toggleSidebarCollapsed = useWorkbenchStore((s) => s.toggleSidebarCollapsed);

  return (
    <Box
      component="header"
      sx={{
        height: 38,
        flexShrink: 0,
        px: 1.5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: '#F1F3F9',
        borderBottom: '1px solid',
        borderColor: 'divider',
        gap: 2,
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
        <Tooltip title="Toggle System Menu (Ctrl+B)">
          <IconButton size="small" onClick={toggleSidebarCollapsed} aria-label="Toggle system menu">
            <Menu size={16} />
          </IconButton>
        </Tooltip>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Box
            sx={{
              width: 22,
              height: 22,
              borderRadius: 1,
              bgcolor: 'primary.main',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 11,
            }}
          >
            UV
          </Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>
            Spectrum UV Desktop
          </Typography>
        </Stack>

        <Divider orientation="vertical" flexItem sx={{ my: 1 }} />

        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'success.main' }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Lambda 365+
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Ready
          </Typography>
        </Stack>

        <Divider orientation="vertical" flexItem sx={{ my: 1, display: { xs: 'none', md: 'block' } }} />

        <Stack
          direction="row"
          spacing={2.5}
          className="tabular-nums"
          sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', color: 'text.secondary' }}
        >
          <Typography variant="body2">
            λ{' '}
            <Box component="strong" sx={{ color: 'text.primary' }}>
              {alignEnabled ? '0.00 nm' : '260.00 nm'}
            </Box>
          </Typography>
          <Typography variant="body2">
            Readout{' '}
            <Box component="strong" sx={{ color: 'text.primary' }}>
              0.4285 A
            </Box>
          </Typography>
          <Typography variant="body2">
            Slit{' '}
            <Box component="strong" sx={{ color: 'text.primary' }}>
              1.00 nm
            </Box>
          </Typography>
          <Typography variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            <Activity size={13} />
            Lamps{' '}
            <Box component="strong" sx={{ color: 'text.primary' }}>
              UV + Vis
            </Box>
          </Typography>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
        <FormControlLabel
          sx={{ m: 0, display: { xs: 'none', sm: 'inline-flex' } }}
          control={
            <Switch
              size="small"
              checked={alignEnabled}
              onChange={(e) => setAlignEnabled(e.target.checked)}
            />
          }
          label={<Typography variant="body2">Align</Typography>}
        />
        <Chip
          size="small"
          icon={<ShieldCheck size={13} />}
          label="Supervisor · ES (21 CFR Part 11)"
          variant="outlined"
          sx={{ bgcolor: '#FFFFFF', borderColor: 'divider', fontWeight: 500 }}
        />
      </Stack>
    </Box>
  );
}
