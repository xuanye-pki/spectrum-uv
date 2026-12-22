import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { typography } from '@/theme/designTokens';
import { formatOutputNumber, usesTimeBaseline, type MethodRecord, type ValidationIssue, type WorkbenchSection } from '@/schemas/methodSchema';
import { capabilities } from '@/utils/accessories';
import { calibration, rampCurve } from '@/utils/methodCurves';
import { accessoryNames, accessorySummary } from './sections/AccessoriesSection';

interface Props {
  method: MethodRecord;
  section: WorkbenchSection;
  issues: ValidationIssue[];
}

function Summary({ title, rows, numericLabels }: { title: string; numericLabels?: boolean; rows: [string, string | number][] }) {
  return <Stack spacing={1.5}>
    <Typography variant="h3">{title}</Typography>
    <Box component="dl" className="tabular-nums" sx={{ m: 0, containerType: 'inline-size' }}>
      {rows.map(([label, value]) => <Box key={label} sx={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)',
        '@container (min-width: 228px)': { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr)' },
        gap: 1, py: 1, borderBottom: '1px solid var(--wb-rule)', overflowWrap: 'anywhere',
      }}>
        <Typography component="dt" color="text.secondary" sx={{ textAlign: numericLabels ? 'right' : 'left' }}>{label}</Typography>
        <Typography component="dd" sx={{ m: 0, textAlign: 'right', fontWeight: typography.panelHeading.fontWeight }}>{value}</Typography>
      </Box>)}
    </Box>
  </Stack>;
}

export function MethodSectionPreview({ method, section, issues }: Props) {
  const { t } = useTranslation('methods');
  const { correction, options, timeDrive, samples, ramps } = method;
  const invalid = issues.some(issue => issue.section === section);
  switch (section) {
    case 'sampleInfo':
      return <Summary title={t('sectionPreview.sequence.title')} rows={[
        [t('sectionPreview.sequence.totalRows'), samples.length],
        ...(['Sample', 'Standard', 'Control', 'Blank'] as const).map((type): [string, number] =>
          [t('sectionPreview.sequence.typeRows', { type }), samples.filter(row => row.type === type).length]),
        [t('sectionPreview.sequence.excluded'), samples.filter(row => row.status === 'Excluded').length],
      ]} />;
    case 'accessories':
      return <Summary title={method.instrumentSubType} rows={capabilities[method.instrumentSubType].available.map(key =>
        [accessoryNames[key], issues.some(issue => issue.fieldId === 'accessory-' + key)
          ? t('sectionPreview.accessories.checkSettings') : accessorySummary(key, method)])} />;
    case 'corrections': {
      const energy = ['E1', 'E2'].includes(method.dataCollection.ordinateType);
      return <Summary title={t('sectionPreview.corrections.title')} rows={[
        [t('sectionPreview.corrections.ordinate'), method.dataCollection.ordinateType],
        [t('sectionPreview.corrections.baseline100'), !energy && correction.use100Baseline ? t('sectionPreview.corrections.on') : t('sectionPreview.corrections.off')],
        [t('sectionPreview.corrections.baseline0'), !energy && correction.use0Baseline ? t('sectionPreview.corrections.on') : t('sectionPreview.corrections.off')],
        [t('sectionPreview.corrections.expiration'), energy ? '—' : correction.neverExpire ? t('sectionPreview.corrections.never') : invalid ? t('sectionPreview.corrections.checkValue') : `${correction.expireTime} ${correction.expireTime === 1 ? correction.expireUnit.slice(0, -1) : correction.expireUnit}`],
      ]} />;
    }
    case 'output': {
      return <Summary title={t('sectionPreview.output.title')} numericLabels rows={[0.000123456, 0.987654, 123.456789, 123456.789].map(n =>
        [String(n), formatOutputNumber(n, options)])} />;
    }
    case 'calibration': {
      const { standards, points, fit } = calibration(method);
      return <Summary title={t('sectionPreview.calibration.title')} rows={[
        [t('sectionPreview.calibration.analyte'), method.quant.componentName || '—'],
        [t('sectionPreview.calibration.usablePoints'), `${points.length} / ${standards.length}`],
        [t('sectionPreview.calibration.distinctLevels'), new Set(points.map(([x]) => x)).size],
        [t('sectionPreview.calibration.r2'), fit?.r2?.toFixed(6) ?? '—'],
        [t('sectionPreview.calibration.r2Min'), !method.quant.checkR2 ? t('sectionPreview.calibration.off') : method.quantDrafts?.r2Limit !== undefined ? t('sectionPreview.calibration.checkLimit') : method.quant.r2Limit],
      ]} />;
    }
    case 'rate': {
      const slope = timeDrive.analysis === 'Slope';
      const baseline = usesTimeBaseline(timeDrive);
      const badWindow = issues.some(issue => ['td-start', 'td-end', 'td-manual'].includes(issue.fieldId));
      const badBaseline = issues.some(issue => ['td-baselineStart', 'td-baselineEnd'].includes(issue.fieldId));
      return <Summary title={t('sectionPreview.rate.title')} rows={[
        [t('sectionPreview.rate.duration'), `${timeDrive.durationSeconds} s`],
        [t('sectionPreview.rate.interval'), `${timeDrive.interval} s`],
        [t('sectionPreview.rate.analysis'), timeDrive.analysis],
        [t('sectionPreview.rate.window'), badWindow ? '—' : slope ? `${timeDrive.start}–${timeDrive.end} s` : timeDrive.analysis === 'None' ? '—'
          : timeDrive.endpoint === 'Manual' ? `${timeDrive.manual} s` : timeDrive.endpoint],
        [t('sectionPreview.rate.baseline'), badBaseline ? '—' : baseline ? `${timeDrive.baselineStart}–${timeDrive.baselineEnd} s` : t('sectionPreview.rate.off')],
      ]} />;
    }
    case 'ramp': {
      const line = invalid ? [] : rampCurve(ramps);
      return <Summary title={t('sectionPreview.ramp.title')} rows={[
        [t('sectionPreview.ramp.stages'), ramps.length],
        [t('sectionPreview.ramp.totalCycles'), invalid ? '—' : ramps.reduce((sum, row) => sum + row.cycles, 0)],
        [t('sectionPreview.ramp.start'), `${ramps[0].start} °C`],
        [t('sectionPreview.ramp.end'), `${ramps[ramps.length - 1].end} °C`],
        [t('sectionPreview.ramp.duration'), line.length ? (line[line.length - 1][0] / 60).toFixed(3) + ' h' : '—'],
      ]} />;
    }
    default: return null;
  }
}
