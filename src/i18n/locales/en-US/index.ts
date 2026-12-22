import audit from './audit.json';
import common from './common.json';
import instrument from './instrument.json';
import methods from './methods.json';
import shell from './shell.json';
import tasks from './tasks.json';

export const enUS = {
  audit,
  common,
  instrument,
  methods,
  shell,
  tasks,
} as const;

export type TranslationResources = typeof enUS;
