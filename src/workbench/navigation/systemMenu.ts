import {
  ClipboardCheck,
  Cpu,
  FileBarChart2,
  FileSpreadsheet,
  FlaskConical,
  ListChecks,
  ScrollText,
  Search,
  Settings,
  Trash2,
  UserCircle,
} from 'lucide-react';

export const METHODS_PATH = '/methods';

export const MENU_GROUPS = [
  {
    title: 'Laboratory',
    items: [
      { path: '/instrument', label: 'Instrument', title: 'Instrument Control', Icon: Cpu },
      { path: METHODS_PATH, label: 'Methods', title: 'Methods', Icon: FlaskConical },
      { path: '/tasks', label: 'Tasks', title: 'Tasks & Results', Icon: ListChecks },
      { path: '/ipv', label: 'IPV', title: 'Instrument Performance Verification (IPV)', Icon: ClipboardCheck },
    ],
  },
  {
    title: 'Analysis & Reports',
    items: [
      { path: '/reports', label: 'Reports', title: 'Reports', Icon: FileBarChart2 },
      { path: '/report-templates', label: 'Report Templates', title: 'Report Templates', Icon: FileSpreadsheet },
      { path: '/query', label: 'Query', title: 'Query Management', Icon: Search },
    ],
  },
  {
    title: 'Compliance & System',
    items: [
      { path: '/audit-trail', label: 'Audit Trail', title: 'Audit Trail (21 CFR Part 11)', Icon: ScrollText },
      { path: '/recycle-bin', label: 'Recycle Bin', title: 'Recycle Bin', Icon: Trash2 },
      { path: '/administration', label: 'Administration', title: 'Administration', Icon: Settings },
      { path: '/profile', label: 'My Profile', title: 'My Profile', Icon: UserCircle },
    ],
  },
] as const;

export type MenuItem = (typeof MENU_GROUPS)[number]['items'][number];
export type ModulePath = MenuItem['path'];
export const modules = MENU_GROUPS.flatMap<MenuItem>((group) => group.items);
