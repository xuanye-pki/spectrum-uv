import { Box, Divider, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Tooltip, Typography } from '@mui/material';
import {
  ClipboardCheck,
  Cpu,
  FileBarChart2,
  FileSpreadsheet,
  FlaskConical,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Search,
  Settings,
  Trash2,
  UserCircle,
} from 'lucide-react';
import { useWorkbenchStore, type SystemModuleId } from '@/store/useWorkbenchStore';
import { motion, spacing } from '@/theme/designTokens';

interface MenuEntry {
  id: SystemModuleId;
  label: string;
  icon: (size: number) => React.ReactNode;
}

const MENU_GROUPS: Array<{ title: string; items: MenuEntry[] }> = [
  {
    title: 'Laboratory',
    items: [
      { id: 'instrument', label: 'Instrument', icon: (s) => <Cpu size={s} /> },
      { id: 'methods', label: 'Methods', icon: (s) => <FlaskConical size={s} /> },
      { id: 'tasks', label: 'Tasks', icon: (s) => <ListChecks size={s} /> },
      { id: 'ipv', label: 'IPV', icon: (s) => <ClipboardCheck size={s} /> },
    ],
  },
  {
    title: 'Analysis & Reports',
    items: [
      { id: 'reports', label: 'Reports', icon: (s) => <FileBarChart2 size={s} /> },
      { id: 'reportTemplates', label: 'Report Templates', icon: (s) => <FileSpreadsheet size={s} /> },
      { id: 'query', label: 'Query', icon: (s) => <Search size={s} /> },
    ],
  },
  {
    title: 'Compliance & System',
    items: [
      { id: 'auditTrail', label: 'Audit Trail', icon: (s) => <ScrollText size={s} /> },
      { id: 'recycleBin', label: 'Recycle Bin', icon: (s) => <Trash2 size={s} /> },
      { id: 'administration', label: 'Administration', icon: (s) => <Settings size={s} /> },
      { id: 'profile', label: 'My Profile', icon: (s) => <UserCircle size={s} /> },
    ],
  },
];

export const SYSTEM_MODULE_META: Record<SystemModuleId, { title: string; description: string }> = {
  instrument: { title: 'Instrument Control', description: 'Connect to UV-Vis instruments, monitor lamp warm-up, and manage accessory hardware.' },
  methods: { title: 'Methods', description: 'Create, organize, and edit analytical methods.' },
  tasks: { title: 'Tasks & Results', description: 'Inspect acquired sample spectra, calibration curves, and online/offline reprocessing tasks.' },
  ipv: { title: 'Instrument Performance Verification (IPV)', description: 'Run wavelength accuracy, photometric repeatability, stray light, and resolution checks.' },
  reports: { title: 'Reports', description: 'Preview, sign, export, and print generated analytical reports.' },
  reportTemplates: { title: 'Report Templates', description: 'Manage and customize report layout templates.' },
  query: { title: 'Query Management', description: 'Cross-query historical tasks, samples, and spectra across methods.' },
  auditTrail: { title: 'Audit Trail (21 CFR Part 11)', description: 'Review immutable system events, method revisions, and electronic signatures.' },
  recycleBin: { title: 'Recycle Bin', description: 'Restore or permanently purge deleted methods and tasks.' },
  administration: { title: 'Administration', description: 'Configure roles, user permissions, ES signature policies, and instrument profiles.' },
  profile: { title: 'My Profile', description: 'Manage user preferences, timezone, date format, and active role.' },
};

export function SystemSidebar() {
  const activeModule = useWorkbenchStore((s) => s.activeModule);
  const collapsed = useWorkbenchStore((s) => s.sidebarCollapsed);
  const density = useWorkbenchStore((s) => s.density);
  const setActiveModule = useWorkbenchStore((s) => s.setActiveModule);
  const toggleSidebarCollapsed = useWorkbenchStore((s) => s.toggleSidebarCollapsed);

  const rowHeight = collapsed ? 36 : spacing.density[density].treeRow + 4;
  const iconSize = collapsed ? spacing.icons.activity : spacing.icons.toolbar;

  return (
    <Box
      component="nav"
      aria-label="System Navigation"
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
          <Box key={group.title} sx={{ mb: collapsed ? 0.75 : 1.25 }}>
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
                {group.title}
              </Typography>
            ) : gIdx > 0 ? (
              <Divider sx={{ borderColor: 'var(--wb-rule)', my: 0.75, mx: 0.5 }} />
            ) : null}

            <List dense disablePadding>
              {group.items.map((item) => {
                const selected = activeModule === item.id;
                const button = (
                  <ListItemButton
                    key={item.id}
                    selected={selected}
                    aria-current={selected ? 'page' : undefined}
                    onClick={() => setActiveModule(item.id)}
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
                      '&::before': selected
                        ? {
                            content: '""',
                            position: 'absolute',
                            left: 0,
                            top: 5,
                            bottom: 5,
                            width: 2,
                            borderRadius: 1,
                            bgcolor: 'var(--wb-accent)',
                          }
                        : undefined,
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: collapsed ? 0 : 26,
                        color: 'inherit',
                        justifyContent: 'center',
                      }}
                    >
                      {item.icon(iconSize)}
                    </ListItemIcon>
                    {!collapsed && (
                      <ListItemText
                        primary={item.label}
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
                  <Tooltip key={item.id} title={item.label} placement="right" disableInteractive>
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
            Collapse (Ctrl+B)
          </Typography>
        )}
        <Tooltip title={collapsed ? 'Expand menu (Ctrl+B)' : 'Collapse menu (Ctrl+B)'} placement="right" disableInteractive>
          <IconButton
            size="small"
            onClick={toggleSidebarCollapsed}
            aria-label={collapsed ? 'Expand system navigation' : 'Collapse system navigation'}
            sx={{ color: 'var(--wb-muted)', '&:hover': { color: 'var(--wb-text)' } }}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
