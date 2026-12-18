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

interface MenuEntry {
  id: SystemModuleId;
  label: string;
  icon: React.ReactNode;
}

const MENU_GROUPS: Array<{ title: string; items: MenuEntry[] }> = [
  {
    title: 'Laboratory',
    items: [
      { id: 'instrument', label: 'Instrument', icon: <Cpu size={16} /> },
      { id: 'methods', label: 'Methods', icon: <FlaskConical size={16} /> },
      { id: 'tasks', label: 'Tasks', icon: <ListChecks size={16} /> },
      { id: 'ipv', label: 'IPV', icon: <ClipboardCheck size={16} /> },
    ],
  },
  {
    title: 'Analysis & Reports',
    items: [
      { id: 'reports', label: 'Reports', icon: <FileBarChart2 size={16} /> },
      { id: 'reportTemplates', label: 'Report Templates', icon: <FileSpreadsheet size={16} /> },
      { id: 'query', label: 'Query', icon: <Search size={16} /> },
    ],
  },
  {
    title: 'Compliance & System',
    items: [
      { id: 'auditTrail', label: 'Audit Trail', icon: <ScrollText size={16} /> },
      { id: 'recycleBin', label: 'Recycle Bin', icon: <Trash2 size={16} /> },
      { id: 'administration', label: 'Administration', icon: <Settings size={16} /> },
      { id: 'profile', label: 'My Profile', icon: <UserCircle size={16} /> },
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
  const setActiveModule = useWorkbenchStore((s) => s.setActiveModule);
  const toggleSidebarCollapsed = useWorkbenchStore((s) => s.toggleSidebarCollapsed);

  return (
    <Box
      component="nav"
      aria-label="System Navigation"
      sx={{
        width: collapsed ? 52 : 196,
        flexShrink: 0,
        height: '100%',
        bgcolor: '#1E1B2E',
        color: '#E4E2F0',
        borderRight: '1px solid #2F2B46',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 160ms ease',
        overflow: 'hidden',
      }}
    >
      <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', py: 1, px: 0.75 }}>
        {MENU_GROUPS.map((group, gIdx) => (
          <Box key={group.title} sx={{ mb: 1.25 }}>
            {!collapsed ? (
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  px: 1.25,
                  py: 0.5,
                  fontSize: 10.5,
                  fontWeight: 600,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                  color: '#8E88AC',
                  whiteSpace: 'nowrap',
                }}
              >
                {group.title}
              </Typography>
            ) : gIdx > 0 ? (
              <Divider sx={{ borderColor: '#2F2B46', my: 0.75, mx: 0.5 }} />
            ) : null}

            <List dense disablePadding>
              {group.items.map((item) => {
                const selected = activeModule === item.id;
                const button = (
                  <ListItemButton
                    key={item.id}
                    selected={selected}
                    onClick={() => setActiveModule(item.id)}
                    sx={{
                      minHeight: 34,
                      px: collapsed ? 0 : 1.25,
                      justifyContent: collapsed ? 'center' : 'flex-start',
                      borderRadius: 1.25,
                      mb: 0.25,
                      color: selected ? '#FFFFFF' : '#C6C1DE',
                      bgcolor: selected ? '#4600B9' : 'transparent',
                      '&:hover': {
                        bgcolor: selected ? '#5412C9' : 'rgba(255, 255, 255, 0.08)',
                        color: '#FFFFFF',
                      },
                      '&.Mui-selected': {
                        bgcolor: '#4600B9',
                        color: '#FFFFFF',
                        '&:hover': { bgcolor: '#5412C9' },
                      },
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: collapsed ? 0 : 28,
                        color: 'inherit',
                        justifyContent: 'center',
                      }}
                    >
                      {item.icon}
                    </ListItemIcon>
                    {!collapsed && (
                      <ListItemText
                        primary={item.label}
                        slotProps={{
                          primary: {
                            noWrap: true,
                            sx: { fontSize: 12.5, fontWeight: selected ? 600 : 400 },
                          },
                        }}
                      />
                    )}
                  </ListItemButton>
                );

                return collapsed ? (
                  <Tooltip key={item.id} title={item.label} placement="right">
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
          borderTop: '1px solid #2F2B46',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
        }}
      >
        {!collapsed && (
          <Typography variant="caption" noWrap sx={{ pl: 1, color: '#8E88AC', fontSize: 11 }}>
            Collapse (Ctrl+B)
          </Typography>
        )}
        <Tooltip title={collapsed ? 'Expand Menu (Ctrl+B)' : 'Collapse Menu (Ctrl+B)'} placement="right">
          <IconButton
            size="small"
            onClick={toggleSidebarCollapsed}
            aria-label={collapsed ? 'Expand system menu' : 'Collapse system menu'}
            sx={{
              color: '#C6C1DE',
              '&:hover': { bgcolor: 'rgba(255,255,255,0.1)', color: '#FFFFFF' },
            }}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
