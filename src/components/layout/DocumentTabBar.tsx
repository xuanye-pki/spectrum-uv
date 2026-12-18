import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import { FlaskConical, FolderKanban, Lock, Plus, X } from 'lucide-react';
import { isMethodReadOnly } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function DocumentTabBar() {
  const openTabs = useWorkbenchStore((s) => s.openTabs);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const closeMethodTab = useWorkbenchStore((s) => s.closeMethodTab);
  const openNewDialog = useWorkbenchStore((s) => s.openNewDialog);

  return (
    <Box
      sx={{
        height: 36,
        flexShrink: 0,
        px: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        bgcolor: '#E9ECF4',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack
        direction="row"
        spacing={0.5}
        role="tablist"
        aria-label="Open method tabs"
        sx={{ flex: 1, minWidth: 0, height: '100%', alignItems: 'stretch', overflowX: 'auto', pt: 0.5 }}
      >
        {openTabs.map((tabKey) => {
          const isSelected = activeTab === tabKey;

          if (tabKey === 'explorer') {
            return (
              <Box
                key="explorer"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab('explorer')}
                sx={{
                  px: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  cursor: 'pointer',
                  borderTopLeftRadius: 6,
                  borderTopRightRadius: 6,
                  bgcolor: isSelected ? '#FFFFFF' : 'transparent',
                  color: isSelected ? 'text.primary' : 'text.secondary',
                  borderTop: isSelected ? '2px solid' : '2px solid transparent',
                  borderColor: isSelected ? 'primary.main' : 'transparent',
                  borderLeft: isSelected ? '1px solid #E2E5EE' : '1px solid transparent',
                  borderRight: isSelected ? '1px solid #E2E5EE' : '1px solid transparent',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  '&:hover': { bgcolor: isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.55)' },
                }}
              >
                <FolderKanban size={14} />
                <Typography variant="body2" sx={{ fontWeight: isSelected ? 600 : 500 }}>
                  Methods
                </Typography>
              </Box>
            );
          }

          const m = methods.find((item) => item.id === tabKey);
          if (!m) return null;
          const locked = isMethodReadOnly(m);

          return (
            <Box
              key={m.id}
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(m.id)}
              sx={{
                pl: 1.25,
                pr: 0.5,
                display: 'flex',
                alignItems: 'center',
                gap: 0.75,
                cursor: 'pointer',
                borderTopLeftRadius: 6,
                borderTopRightRadius: 6,
                bgcolor: isSelected ? '#FFFFFF' : 'transparent',
                color: isSelected ? 'text.primary' : 'text.secondary',
                borderTop: isSelected ? '2px solid' : '2px solid transparent',
                borderColor: isSelected ? 'primary.main' : 'transparent',
                borderLeft: isSelected ? '1px solid #E2E5EE' : '1px solid transparent',
                borderRight: isSelected ? '1px solid #E2E5EE' : '1px solid transparent',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                '&:hover': { bgcolor: isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.55)' },
              }}
            >
              {locked ? <Lock size={13} /> : <FlaskConical size={13} color="#4600B9" />}
              <Typography
                variant="body2"
                sx={{ fontWeight: isSelected ? 600 : 500, maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {m.name}
              </Typography>
              {m.dirty && (
                <Box
                  component="span"
                  title="Unsaved changes"
                  sx={{ color: 'warning.main', fontWeight: 700, fontSize: 14, lineHeight: 1 }}
                >
                  *
                </Box>
              )}
              <IconButton
                size="small"
                aria-label={`Close ${m.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeMethodTab(m.id);
                }}
                sx={{ width: 20, height: 20, ml: 0.25 }}
              >
                <X size={12} />
              </IconButton>
            </Box>
          );
        })}
      </Stack>

      <Button
        variant="contained"
        size="small"
        startIcon={<Plus size={14} />}
        onClick={() => openNewDialog('blank')}
        sx={{ height: 26, flexShrink: 0 }}
      >
        New Method
      </Button>
    </Box>
  );
}
