import { Box, Stack, Typography } from '@mui/material';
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
  const { correction, options, timeDrive, samples, ramps } = method;
  const invalid = issues.some(issue => issue.section === section);
  switch (section) {
    case 'sampleInfo':
      return <Summary title="Sequence" rows={[
        ['Total rows', samples.length],
        ...(['Sample', 'Standard', 'Control', 'Blank'] as const).map((type): [string, number] =>
          [type + ' rows', samples.filter(row => row.type === type).length]),
        ['Excluded', samples.filter(row => row.status === 'Excluded').length],
      ]} />;
    case 'accessories':
      return <Summary title={method.instrumentSubType} rows={capabilities[method.instrumentSubType].available.map(key =>
        [accessoryNames[key], issues.some(issue => issue.fieldId === 'accessory-' + key)
          ? 'Check settings' : accessorySummary(key, method)])} />;
    case 'corrections': {
      const energy = ['E1', 'E2'].includes(method.dataCollection.ordinateType);
      return <Summary title="Baseline settings" rows={[
        ['Ordinate', method.dataCollection.ordinateType],
        ['100%T / 0A', !energy && correction.use100Baseline ? 'On' : 'Off'],
        ['0%T dark', !energy && correction.use0Baseline ? 'On' : 'Off'],
        ['Expiration', energy ? '—' : correction.neverExpire ? 'Never' : invalid ? 'Check value' : `${correction.expireTime} ${correction.expireTime === 1 ? correction.expireUnit.slice(0, -1) : correction.expireUnit}`],
      ]} />;
    }
    case 'output': {
      return <Summary title="Number format" numericLabels rows={[0.000123456, 0.987654, 123.456789, 123456.789].map(n =>
        [String(n), formatOutputNumber(n, options)])} />;
    }
    case 'calibration': {
      const { standards, points, fit } = calibration(method);
      return <Summary title="Calibration summary" rows={[
        ['Analyte', method.quant.componentName || '—'],
        ['Usable points', `${points.length} / ${standards.length}`],
        ['Distinct levels', new Set(points.map(([x]) => x)).size],
        ['R²', fit?.r2?.toFixed(6) ?? '—'],
        ['R² minimum', !method.quant.checkR2 ? 'Off' : method.quantDrafts?.r2Limit !== undefined ? 'Check limit' : method.quant.r2Limit],
      ]} />;
    }
    case 'rate': {
      const slope = timeDrive.analysis === 'Slope';
      const baseline = usesTimeBaseline(timeDrive);
      const badWindow = issues.some(issue => ['td-start', 'td-end', 'td-manual'].includes(issue.fieldId));
      const badBaseline = issues.some(issue => ['td-baselineStart', 'td-baselineEnd'].includes(issue.fieldId));
      return <Summary title="Analysis timing" rows={[
        ['Duration', `${timeDrive.durationSeconds} s`],
        ['Interval', `${timeDrive.interval} s`],
        ['Analysis', timeDrive.analysis],
        ['Window', badWindow ? '—' : slope ? `${timeDrive.start}–${timeDrive.end} s` : timeDrive.analysis === 'None' ? '—'
          : timeDrive.endpoint === 'Manual' ? `${timeDrive.manual} s` : timeDrive.endpoint],
        ['Baseline', badBaseline ? '—' : baseline ? `${timeDrive.baselineStart}–${timeDrive.baselineEnd} s` : 'Off'],
      ]} />;
    }
    case 'ramp': {
      const line = invalid ? [] : rampCurve(ramps);
      return <Summary title="Temperature program" rows={[
        ['Stages', ramps.length],
        ['Total cycles', invalid ? '—' : ramps.reduce((sum, row) => sum + row.cycles, 0)],
        ['Start', `${ramps[0].start} °C`],
        ['End', `${ramps[ramps.length - 1].end} °C`],
        ['Duration', line.length ? (line[line.length - 1][0] / 60).toFixed(3) + ' h' : '—'],
      ]} />;
    }
    default: return null;
  }
}
