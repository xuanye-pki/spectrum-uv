import { Box, Stack, Typography } from '@mui/material';
import type { MethodRecord, ValidationIssue, WorkbenchSection } from '@/schemas/methodSchema';
import { capabilities } from '@/utils/accessories';
import { calibration, rampCurve } from '@/utils/methodCurves';
import { accessoryNames, accessorySummary } from './sections/AccessoriesSection';

interface Props {
  method: MethodRecord;
  section: WorkbenchSection;
  issues: ValidationIssue[];
}

function Summary({ title, rows }: { title: string; rows: [string, string | number][] }) {
  return <Stack spacing={1.5}>
    <Typography variant="h3">{title}</Typography>
    <Box component="dl" className="tabular-nums" sx={{ m: 0 }}>
      {rows.map(([label, value]) => <Box key={label} sx={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.2fr)',
        gap: 1, py: 1, borderBottom: '1px solid var(--wb-rule)', overflowWrap: 'anywhere',
      }}>
        <Typography component="dt" color="text.secondary">{label}</Typography>
        <Typography component="dd" sx={{ m: 0, textAlign: 'right', fontWeight: 600 }}>{value}</Typography>
      </Box>)}
    </Box>
  </Stack>;
}

export function MethodSectionPreview({ method, section, issues }: Props) {
  const { correction: c, options: o, timeDrive: t, samples, ramps } = method;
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
        ['100%T / 0A', !energy && c.use100Baseline ? 'On' : 'Off'],
        ['0%T dark', !energy && c.use0Baseline ? 'On' : 'Off'],
        ['Expiration', energy ? '—' : c.neverExpire ? 'Never' : invalid ? 'Check value' : `${c.expireTime} ${c.expireTime === 1 ? c.expireUnit.slice(0, -1) : c.expireUnit}`],
      ]} />;
    }
    case 'output': {
      const decimal = o.precisionMode === 'Decimal';
      return <Summary title="Number format" rows={[0.000123456, 0.987654, 123.456789, 123456.789].map(n =>
        [String(n), decimal ? n.toFixed(o.decimalPlaces) : n.toPrecision(o.sigFigs)])} />;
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
      const slope = t.analysis === 'Slope';
      const baseline = slope ? t.baseline : t.analysis === 'Endpoint' && t.endpoint === 'Baseline corrected';
      const badWindow = issues.some(issue => ['td-start', 'td-end', 'td-manual'].includes(issue.fieldId));
      const badBaseline = issues.some(issue => ['td-baselineStart', 'td-baselineEnd'].includes(issue.fieldId));
      return <Summary title="Analysis timing" rows={[
        ['Duration', `${t.durationSeconds} s`],
        ['Interval', `${t.interval} s`],
        ['Analysis', t.analysis],
        ['Window', badWindow ? '—' : slope ? `${t.start}–${t.end} s` : t.analysis === 'None' ? '—'
          : t.endpoint === 'Manual' ? `${t.manual} s` : t.endpoint],
        ['Baseline', badBaseline ? '—' : baseline ? `${t.baselineStart}–${t.baselineEnd} s` : 'Off'],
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
