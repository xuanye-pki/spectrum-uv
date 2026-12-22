import { Box, Divider, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Tooltip, Typography } from '@mui/material';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, matchPath, useLocation } from 'react-router';
import { MENU_GROUPS } from '@/workbench/navigation/systemMenu';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { motion, spacing } from '@/theme/designTokens';

export function SystemSidebar() {
  const { t } = useTranslation('shell');
  const { pathname } = useLocation();
  const collapsed = useWorkbenchStore((s) => s.sidebarCollapsed);
  const density = useWorkbenchStore((s) => s.density);
  const toggleSidebarCollapsed = useWorkbenchStore((s) => s.toggleSidebarCollapsed);

  const rowHeight = collapsed ? 36 : spacing.density[density].treeRow + 4;
  const iconSize = collapsed ? spacing.icons.activity : spacing.icons.toolbar;

  return (
    <Box
      component="nav"
      aria-label={t('nav.ariaLabel')}
      sx={{
        width: collapsed ? spacing.shell.activityBar : spacing.shell.sidebarExpanded,
        flexShrink: 0,
        height: '100%',
        bgcolor: 'var(--wb-chrome)',
        color: 'var(--wb-text)',
        borderRight: '1px solid var(--wb-rule)',
        display: 'flex',
        flexDirection: 'column',
        transition: `width ${motion.stateChange.duration}ms ${motion.stateChange.timingFunction}`,
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        overflow: 'hidden',
      }}
    >
      <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', py: 1, px: collapsed ? 0.75 : 1 }}>
        {MENU_GROUPS.map((group, gIdx) => (
          <Box key={group.id} sx={{ mb: collapsed ? 0.75 : 1.25 }}>
            {!collapsed ? (
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  px: 1,
                  py: 0.5,
                  fontWeight: 600,
                  color: 'var(--wb-muted)',
                  whiteSpace: 'nowrap',
                }}
              >
                {t(group.titleKey)}
              </Typography>
            ) : gIdx > 0 ? (
              <Divider sx={{ borderColor: 'var(--wb-rule)', my: 0.75, mx: 0.5 }} />
            ) : null}

            <List component="div" dense disablePadding>
              {group.items.map((item) => {
                const selected = Boolean(matchPath(item.path, pathname));
                const label = t(item.labelKey);
                const button = (
                  <ListItemButton
                    key={item.path}
                    selected={selected}
                    aria-current={selected ? 'page' : undefined}
                    component={Link}
                    to={item.path}
                    sx={{
                      position: 'relative',
                      minHeight: rowHeight,
                      px: collapsed ? 0 : 1,
                      justifyContent: collapsed ? 'center' : 'flex-start',
                      borderRadius: 'var(--wb-radius)',
                      mb: 0.25,
                      color: selected ? 'var(--wb-accent)' : 'var(--wb-muted)',
                      bgcolor: selected ? 'var(--wb-selection)' : 'transparent',
                      '&:hover': {
                        bgcolor: selected ? 'var(--wb-selection)' : 'action.hover',
                        color: selected ? 'var(--wb-accent)' : 'var(--wb-text)',
                      },
                      '&.Mui-selected': {
                        bgcolor: 'var(--wb-selection)',
                        color: 'var(--wb-accent)',
                        '&:hover': { bgcolor: 'var(--wb-selection)' },
                      },
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: collapsed ? 0 : 26,
                        color: 'inherit',
                        justifyContent: 'center',
                      }}
                    >
                      <item.Icon size={iconSize} />
                    </ListItemIcon>
                    {!collapsed && (
                      <ListItemText
                        primary={label}
                        slotProps={{
                          primary: {
                            noWrap: true,
                            sx: {
                              fontSize: 13,
                              lineHeight: '18px',
                              fontWeight: selected ? 600 : 500,
                              color: selected ? 'var(--wb-accent)' : 'var(--wb-text)',
                            },
                          },
                        }}
                      />
                    )}
                  </ListItemButton>
                );

                return collapsed ? (
                  <Tooltip key={item.path} title={label} placement="right" disableInteractive>
                    {button}
                  </Tooltip>
                ) : (
                  button
                );
              })}
            </List>
          </Box>
        ))}
      </Box>

      {/* Collapse Toggle Footer */}
      <Box
        sx={{
          p: 0.75,
          borderTop: '1px solid var(--wb-rule)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
        }}
      >
        {!collapsed && (
          <Typography variant="caption" noWrap sx={{ pl: 1, color: 'var(--wb-muted)' }}>
            {t('nav.collapseHint')}
          </Typography>
        )}
        <Tooltip
          title={collapsed ? t('nav.expandMenuTooltip') : t('nav.collapseMenuTooltip')}
          placement="right"
          disableInteractive
        >
          <IconButton
            size="small"
            onClick={toggleSidebarCollapsed}
            aria-label={collapsed ? t('nav.expandAriaLabel') : t('nav.collapseAriaLabel')}
            sx={{ color: 'var(--wb-muted)', '&:hover': { color: 'var(--wb-text)' } }}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
