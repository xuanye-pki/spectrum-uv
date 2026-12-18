import type { KeyboardEvent } from 'react';
import { Box, Button, IconButton } from '@mui/material';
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

  const visibleTabs = openTabs.filter(
    (tabKey) => tabKey === 'explorer' || methods.some((item) => item.id === tabKey)
  );

  const handleTabKeys = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (visibleTabs.length === 0) return;
    const nextIndex = {
      ArrowLeft: (index + visibleTabs.length - 1) % visibleTabs.length,
      ArrowRight: (index + 1) % visibleTabs.length,
      Home: 0,
      End: visibleTabs.length - 1,
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const nextTab = visibleTabs[nextIndex];
    setActiveTab(nextTab);
    document.getElementById(`doc-tab-${String(nextTab)}`)?.focus();
  };

  return (
    <Box
      sx={{
        height: 'var(--wb-tabs)',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'space-between',
        bgcolor: 'var(--wb-chrome)',
        borderBottom: '1px solid var(--wb-rule)',
        minWidth: 0,
      }}
    >
      <Box
        role="tablist"
        aria-label="Open method documents"
        sx={{
          display: 'flex',
          alignItems: 'stretch',
          flex: '1 1 auto',
          minWidth: 0,
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none', height: 0 },
        }}
      >
        {visibleTabs.map((tabKey, index) => {
          const isSelected = activeTab === tabKey;

          if (tabKey === 'explorer') {
            return (
              <Box
                key="explorer"
                data-selected={isSelected}
                sx={{
                  display: 'flex',
                  alignItems: 'stretch',
                  flex: '0 0 auto',
                  borderTop: '2px solid',
                  borderTopColor: isSelected ? 'var(--wb-accent)' : 'transparent',
                  borderRight: '1px solid var(--wb-rule)',
                  bgcolor: isSelected ? 'var(--wb-surface)' : 'transparent',
                  '&:hover': { bgcolor: isSelected ? 'var(--wb-surface)' : 'action.hover' },
                }}
              >
                <Box
                  component="button"
                  type="button"
                  id="doc-tab-explorer"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveTab('explorer')}
                  onKeyDown={(e) => handleTabKeys(e, index)}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    px: 'var(--wb-inset)',
                    border: 0,
                    bgcolor: 'transparent',
                    color: 'var(--wb-text)',
                    font: 'inherit',
                    fontSize: 13,
                    fontWeight: isSelected ? 600 : 500,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    '&:focus-visible': { outlineOffset: '-2px' },
                  }}
                >
                  <FolderKanban size={14} aria-hidden="true" />
                  <span>Methods</span>
                </Box>
              </Box>
            );
          }

          const m = methods.find((item) => item.id === tabKey);
          if (!m) return null;
          const locked = isMethodReadOnly(m);

          return (
            <Box
              key={m.id}
              data-selected={isSelected}
              sx={{
                display: 'flex',
                alignItems: 'center',
                flex: '0 0 auto',
                minWidth: 112,
                maxWidth: 224,
                borderTop: '2px solid',
                borderTopColor: isSelected ? 'var(--wb-accent)' : 'transparent',
                borderRight: '1px solid var(--wb-rule)',
                bgcolor: isSelected ? 'var(--wb-surface)' : 'transparent',
                pr: 0.75,
                '&:hover': { bgcolor: isSelected ? 'var(--wb-surface)' : 'action.hover' },
              }}
            >
              <Box
                component="button"
                type="button"
                id={`doc-tab-${m.id}`}
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                title={locked ? `${m.name} (Read-only)` : m.dirty ? `${m.name} (Unsaved changes)` : m.name}
                onClick={() => setActiveTab(m.id)}
                onKeyDown={(e) => handleTabKeys(e, index)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  flex: '1 1 auto',
                  minWidth: 0,
                  alignSelf: 'stretch',
                  pl: 'var(--wb-inset)',
                  pr: 0.75,
                  border: 0,
                  bgcolor: 'transparent',
                  color: 'var(--wb-text)',
                  font: 'inherit',
                  fontSize: 13,
                  fontWeight: isSelected ? 600 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                  '&:focus-visible': { outlineOffset: '-2px' },
                }}
              >
                {locked ? (
                  <Lock size={14} style={{ flexShrink: 0, color: 'var(--wb-muted)' }} aria-hidden="true" />
                ) : (
                  <FlaskConical
                    size={14}
                    style={{ flexShrink: 0, color: isSelected ? 'var(--wb-accent)' : 'var(--wb-muted)' }}
                    aria-hidden="true"
                  />
                )}
                <Box
                  component="span"
                  sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}
                >
                  {m.name}
                </Box>
                {m.dirty && (
                  <Box
                    component="span"
                    aria-label="Unsaved changes"
                    title="Unsaved changes"
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      bgcolor: 'var(--wb-warning)',
                      flexShrink: 0,
                    }}
                  />
                )}
              </Box>

              <IconButton
                size="small"
                aria-label={`Close ${m.name}`}
                title="Close tab"
                onClick={() => closeMethodTab(m.id)}
                sx={{ width: 22, height: 22, flexShrink: 0, color: 'var(--wb-muted)' }}
              >
                <X size={13} />
              </IconButton>
            </Box>
          );
        })}
      </Box>

      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
          px: 1,
          borderLeft: '1px solid var(--wb-rule)',
        }}
      >
        <Button
          variant="contained"
          size="small"
          startIcon={<Plus size={14} />}
          onClick={() => openNewDialog('blank')}
          sx={{ minHeight: 24, height: 24, px: 1.25, fontSize: 12 }}
        >
          New Method
        </Button>
      </Box>
    </Box>
  );
}
