import { useEffect, type KeyboardEvent } from 'react';
import { Box, IconButton } from '@mui/material';
import { FlaskConical, FolderKanban, Lock, X } from 'lucide-react';
import { isMethodReadOnly } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { spacing } from '@/theme/designTokens';
import { useNavigate } from 'react-router';
import { METHODS_PATH, type MenuItem } from '@/workbench/navigation/systemMenu';

interface Props {
  current: MenuItem;
  tabs: MenuItem[];
  onClose: (item: MenuItem) => void;
}

export function DocumentTabBar({ current, tabs, onClose }: Props) {
  const navigate = useNavigate();
  const openTabs = useWorkbenchStore((s) => s.openTabs);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const closeMethodTab = useWorkbenchStore((s) => s.closeMethodTab);

  const visibleTabs = [
    ...openTabs.filter((key) => key === 'explorer' || methods.some((m) => m.id === key)),
    ...tabs.map((item) => item.path),
  ];
  type TabKey = (typeof visibleTabs)[number];
  const selected = current.path === METHODS_PATH ? activeTab : current.path;

  useEffect(() => {
    document.getElementById(`doc-tab-${selected}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected, visibleTabs.length]);

  function activate(key: TabKey) {
    if (typeof key === 'number' || key === 'explorer') {
      setActiveTab(key);
      if (current.path !== METHODS_PATH) navigate(METHODS_PATH);
    } else if (key !== current.path) {
      navigate(key);
    }
  }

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
    activate(nextTab);
    document.getElementById(`doc-tab-${String(nextTab)}`)?.focus();
  };

  return (
    <Box
      component="nav"
      aria-label="Open workspaces"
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
        sx={{
          display: 'flex',
          alignItems: 'stretch',
          flex: '1 1 auto',
          minWidth: 0,
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'thin',
        }}
      >
        {visibleTabs.map((tabKey, index) => {
          const isSelected = selected === tabKey;
          const item = tabs.find((entry) => entry.path === tabKey);
          const method = methods.find((entry) => entry.id === tabKey);
          const locked = method && isMethodReadOnly(method);
          const title = method?.name ?? item?.label ?? 'Methods';
          const Icon = locked ? Lock : method ? FlaskConical : item?.Icon ?? FolderKanban;

          return (
            <Box
              key={tabKey}
              data-selected={isSelected}
              sx={{
                display: 'flex',
                alignItems: 'center',
                flex: '0 0 auto',
                minWidth: 0,
                maxWidth: spacing.documentTab.maxWidth,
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
                id={`doc-tab-${tabKey}`}
                aria-current={isSelected ? 'page' : undefined}
                tabIndex={isSelected ? 0 : -1}
                title={locked ? `${title} (Read-only)` : method?.dirty ? `${title} (Unsaved changes)` : title}
                onClick={() => activate(tabKey)}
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
                <Icon
                  size={14}
                  style={{ flexShrink: 0, color: isSelected ? 'var(--wb-accent)' : 'var(--wb-muted)' }}
                  aria-hidden="true"
                />
                <Box
                  component="span"
                  sx={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {title}
                </Box>
                {method?.dirty && (
                  <Box
                    component="span"
                    role="img"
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

              {(item || method) && (
                <IconButton
                  size="small"
                  aria-label={`Close ${title}`}
                  title="Close tab"
                  onClick={() => item ? onClose(item) : method && closeMethodTab(method.id)}
                  sx={{
                    width: spacing.documentTab.iconButtonSize,
                    height: spacing.documentTab.iconButtonSize,
                    flexShrink: 0,
                    color: 'var(--wb-muted)',
                  }}
                >
                  <X size={13} />
                </IconButton>
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
