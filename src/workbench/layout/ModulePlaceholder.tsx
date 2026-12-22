import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { METHODS_PATH } from '@/workbench/navigation/systemMenu';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function ModulePlaceholder({ title }: { title: string }) {
  const { t } = useTranslation('shell');
  const setAuditDialogOpen = useWorkbenchStore((s) => s.setAuditDialogOpen);

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 'var(--wb-workspace-inset)',
        bgcolor: 'background.default',
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          p: 3,
          maxWidth: 460,
          width: '100%',
          textAlign: 'center',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Typography variant="h2" sx={{ mb: 2.5 }}>
          {title}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'center' }}>
          <Button variant="contained" endIcon={<ArrowRight size={14} />} component={Link} to={METHODS_PATH}>
            {t('placeholder.openMethods')}
          </Button>
          <Button variant="outlined" color="inherit" onClick={() => setAuditDialogOpen(true)}>
            {t('placeholder.viewAuditTrail')}
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
