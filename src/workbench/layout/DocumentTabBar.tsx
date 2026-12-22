import { useEffect, useState, type KeyboardEvent } from 'react';
import { Box, IconButton, MenuItem as MenuCommand } from '@mui/material';
import { WorkbenchContextMenu, type ContextMenuAnchor } from '@/components/common/WorkbenchContextMenu';
import { FlaskConical, FolderKanban, Lock, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isMethodReadOnly } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { spacing } from '@/theme/designTokens';
import { useNavigate } from 'react-router';
import { METHODS_PATH, type MenuItem } from '@/workbench/navigation/systemMenu';

interface Props {
  current: MenuItem;
  tabs: MenuItem[];
  onClose: (items: MenuItem[], onConfirmed: (commitWorkspaces: () => void) => void) => void;
}

export function DocumentTabBar({ current, tabs, onClose }: Props) {
  const { t } = useTranslation('shell');
  const navigate = useNavigate();
  const openTabs = useWorkbenchStore((s) => s.openTabs);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const getBlockedMethodTabClose = useWorkbenchStore((s) => s.getBlockedMethodTabClose);
  const closeMethodTabs = useWorkbenchStore((s) => s.closeMethodTabs);
  const notify = useWorkbenchStore((s) => s.notify);

  const visibleTabs = [
    ...openTabs.filter((key) => key === 'explorer' || methods.some((m) => m.id === key)),
    ...tabs.map((item) => item.path),
  ];
  type TabKey = (typeof visibleTabs)[number];
  const [menu, setMenu] = useState<(ContextMenuAnchor & { key: TabKey }) | null>(null);
  const selected = current.path === METHODS_PATH ? activeTab : current.path;
  const closable = visibleTabs.filter((key) => key !== 'explorer');
  const targetIndex = menu ? visibleTabs.indexOf(menu.key) : -1;
  const commands = [
    { id: 'close', label: t('tabs.close'), keys: closable.filter((key) => key === menu?.key) },
    { id: 'closeOthers', label: t('tabs.closeOthers'), keys: closable.filter((key) => key !== menu?.key) },
    { id: 'closeToRight', label: t('tabs.closeToRight'), keys: visibleTabs.slice(targetIndex + 1) },
    { id: 'closeAll', label: t('tabs.closeAll'), keys: closable },
  ];

  function closeTabs(keys: TabKey[]) {
    setMenu(null);
    const ids = keys.filter((key) => typeof key === 'number');
    const workspaces = tabs.filter((item) => keys.includes(item.path));

    // Phase 1 (Preflight): verify no method tab has blocking table-format drafts
    // BEFORE closing any workspace tabs or opening confirmation dialogs.
    if (ids.length) {
      const blockedId = getBlockedMethodTabClose(ids);
      if (blockedId !== null) {
        setActiveTab(blockedId);
        notify(t('toasts.tableChangesBeforeClose'), 'warning');
        if (current.path !== METHODS_PATH) navigate(METHODS_PATH);
        return;
      }
    }

    // Phase 2 (Commit): re-verify method close atomically before committing workspace removal.
    const commitClose = (commitWorkspaces?: () => void) => {
      if (ids.length && !closeMethodTabs(ids)) {
        if (current.path !== METHODS_PATH) navigate(METHODS_PATH);
        return;
      }
      commitWorkspaces?.();
      if (!keys.includes(selected)) return;
      const remaining = visibleTabs.filter((key) => !keys.includes(key));
      const next = remaining.find((key) => visibleTabs.indexOf(key) > visibleTabs.indexOf(selected))
        ?? remaining.at(-1) ?? 'explorer';
      if (typeof next === 'number' || next === 'explorer') {
        setActiveTab(next);
        if (current.path !== METHODS_PATH) navigate(METHODS_PATH, { replace: true });
      } else {
        navigate(next, { replace: true });
      }
    };

    if (workspaces.length) {
      onClose(workspaces, commitClose);
      return;
    }
    commitClose();
  }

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
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      setMenu({ key: visibleTabs[index], anchorEl: event.currentTarget });
      return;
    }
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
      aria-label={t('tabs.ariaLabel')}
      sx={{
        height: 'var(--wb-tabs)',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'space-between',
        bgcolor: 'var(--wb-chrome)',
        boxShadow: 'inset 0 -1px var(--wb-rule)',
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
          const title = method?.name ?? (item ? t(item.labelKey) : t('tabs.methodsFallback'));
          const Icon = locked ? Lock : method ? FlaskConical : item?.Icon ?? FolderKanban;

          return (
            <Box
              key={tabKey}
              data-selected={isSelected}
              onContextMenu={(event) => {
                event.preventDefault();
                const anchorEl = event.currentTarget.querySelector('button');
                if (!anchorEl) return;
                setMenu({
                  key: tabKey,
                  anchorEl,
                  mousePosition: { left: event.clientX, top: event.clientY },
                });
              }}
              sx={{
                display: 'flex',
                alignItems: 'center',
                flex: '0 0 auto',
                minWidth: 0,
                maxWidth: spacing.documentTab.maxWidth,
                borderTop: '2px solid',
                borderTopColor: isSelected ? 'var(--wb-accent)' : 'transparent',
                borderRight: '1px solid var(--wb-rule-header)',
                '&:hover .MuiIconButton-root, &:focus-within .MuiIconButton-root': { color: 'var(--wb-text)' },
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
                title={
                  locked
                    ? t('tabs.readOnlyTitle', { title })
                    : method?.dirty
                      ? t('tabs.unsavedTitle', { title })
                      : title
                }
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
                  color: isSelected ? 'var(--wb-text)' : 'var(--wb-muted)',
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
                    aria-label={t('tabs.unsavedChanges')}
                    title={t('tabs.unsavedChanges')}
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
                  aria-label={t('tabs.closeNamedAriaLabel', { title })}
                  title={t('tabs.closeTabTooltip')}
                  onClick={() => closeTabs([tabKey])}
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
      <WorkbenchContextMenu anchor={targetIndex >= 0 ? menu : null} onClose={() => setMenu(null)}>
        {commands.map(({ id, label, keys }) => (
          <MenuCommand key={id} disabled={!keys.length} onClick={() => closeTabs(keys)}>
            {label}
          </MenuCommand>
        ))}
      </WorkbenchContextMenu>
    </Box>
  );
}
