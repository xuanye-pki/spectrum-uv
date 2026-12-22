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
    id: 'laboratory',
    titleKey: 'nav.groups.laboratory',
    items: [
      { path: '/instrument', labelKey: 'nav.items.instrument.label', titleKey: 'nav.items.instrument.title', Icon: Cpu },
      { path: METHODS_PATH, labelKey: 'nav.items.methods.label', titleKey: 'nav.items.methods.title', Icon: FlaskConical },
      { path: '/tasks', labelKey: 'nav.items.tasks.label', titleKey: 'nav.items.tasks.title', Icon: ListChecks },
      { path: '/ipv', labelKey: 'nav.items.ipv.label', titleKey: 'nav.items.ipv.title', Icon: ClipboardCheck },
    ],
  },
  {
    id: 'analysisAndReports',
    titleKey: 'nav.groups.analysisAndReports',
    items: [
      { path: '/reports', labelKey: 'nav.items.reports.label', titleKey: 'nav.items.reports.title', Icon: FileBarChart2 },
      { path: '/report-templates', labelKey: 'nav.items.reportTemplates.label', titleKey: 'nav.items.reportTemplates.title', Icon: FileSpreadsheet },
      { path: '/query', labelKey: 'nav.items.query.label', titleKey: 'nav.items.query.title', Icon: Search },
    ],
  },
  {
    id: 'complianceAndSystem',
    titleKey: 'nav.groups.complianceAndSystem',
    items: [
      { path: '/audit-trail', labelKey: 'nav.items.auditTrail.label', titleKey: 'nav.items.auditTrail.title', Icon: ScrollText },
      { path: '/recycle-bin', labelKey: 'nav.items.recycleBin.label', titleKey: 'nav.items.recycleBin.title', Icon: Trash2 },
      { path: '/administration', labelKey: 'nav.items.administration.label', titleKey: 'nav.items.administration.title', Icon: Settings },
      { path: '/profile', labelKey: 'nav.items.profile.label', titleKey: 'nav.items.profile.title', Icon: UserCircle },
    ],
  },
] as const;

export type MenuItem = (typeof MENU_GROUPS)[number]['items'][number];
export type ModulePath = MenuItem['path'];
export const modules = MENU_GROUPS.flatMap<MenuItem>((group) => group.items);
