import { cellValue } from './sampleTable';
import { rampSchema, type MethodRecord, type Ramp } from '../schemas/methodSchema';

type Point = [number, number];

export function rampCurve(rows: Ramp[]) {
  const line: Point[] = [];
  let minutes = 0;
  let previous = rows[0]?.start;
  for (const row of rows) {
    if (!rampSchema.safeParse(row).success) return [];
    for (let i = 0; i < row.cycles; i++) {
      minutes += Math.abs(previous - row.start) / row.rate;
      line.push([minutes, row.start]);
      minutes += row.wait;
      if (row.wait) line.push([minutes, row.start]);
      minutes += Math.abs(row.end - row.start) / row.rate;
      line.push([minutes, row.end]);
      minutes += row.hold;
      if (row.hold) line.push([minutes, row.end]);
      previous = row.end;
    }
  }
  return line;
}

const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0);

// Orthogonalize scaled polynomial columns to avoid forming the normal equations.
export function fitPolynomial(points: Point[], degree: number, zero: boolean) {
  const first = zero ? 1 : 0;
  if (points.length < degree + 1 - first) return null;
  const scale = points.reduce((max, [x]) => Math.max(max, Math.abs(x)), 0);
  if (!scale) return null;
  const basis: number[][] = [];
  const upper: number[][] = [];
  const values = points.map(([, y]) => y);
  const coefficients: number[] = [];
  for (let power = first; power <= degree; power++) {
    let column = points.map(([x]) => (x / scale) ** power);
    const projections = basis.map(vector => {
      const projection = dot(column, vector);
      column = column.map((v, i) => v - projection * vector[i]);
      return projection;
    });
    const norm = Math.sqrt(dot(column, column));
    if (norm < 1e-12) return null;
    const unit = column.map(v => v / norm);
    basis.push(unit);
    upper.push([...projections, norm]);
    coefficients.push(dot(unit, values));
  }
  for (let i = basis.length - 1; i >= 0; i--) {
    for (let j = i + 1; j < basis.length; j++) coefficients[i] -= upper[j][i] * coefficients[j];
    coefficients[i] /= upper[i][i];
  }
  if (zero) coefficients.unshift(0);
  return coefficients.map((v, i) => v / scale ** i);
}

export function calibration(m: MethodRecord) {
  const q = m.quant;
  const single = q.calibrationType === 'SingleStandard';
  const available = m.samples
    .filter(row => row.type === 'Standard' && row.status !== 'Excluded')
    .map(row => ({
      id: row.id,
      sampleId: row.sampleId,
      concentration: cellValue(row, 'concentration', m.tableFormat),
    }));
  const levels = [...new Set(available.map(row => Number(row.concentration)).filter(x => Number.isFinite(x) && x > 0))];
  const level = m.standardLevel != null && levels.includes(m.standardLevel) ? m.standardLevel : levels[0];
  const standards = single ? available.filter(row => Number(row.concentration) === level) : available;
  const points: Point[] = [];
  for (const row of standards) {
    const x = Number(row.concentration);
    const y = m.responses[row.id];
    if (row.concentration.trim() && Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
  }
  const degree = { Linear: 1, Quadratic: 2, Cubic: 3 }[q.curveType];
  let coefficients: number[] | null = null;
  if (q.calibrationType === 'Factor') coefficients = q.factor ? [0, 1 / q.factor] : null;
  else if (q.calibrationType === 'SlopeIntercept') coefficients = m.slope ? [m.intercept, m.slope] : null;
  else if (points.length === standards.length)
    coefficients = fitPolynomial(points, single ? 1 : degree, single || q.forceZero);

  const line: Point[] = [];
  if (!coefficients?.every(Number.isFinite)) return { standards, points, line, levels, level, fit: null };
  const predict = (x: number) => coefficients.reduceRight((v, a) => v * x + a, 0);
  const min = points.reduce((v, [x]) => Math.min(v, x), 0);
  const max = points.reduce((v, [x]) => Math.max(v, x), 0) || 1;
  for (let i = 0; i <= 100; i++) {
    const x = min + (max - min) * i / 100;
    line.push([x, predict(x)]);
  }
  const mean = points.reduce((v, [, y]) => v + y, 0) / points.length;
  const total = points.reduce((v, [, y]) => v + (y - mean) ** 2, 0);
  const error = points.reduce((v, [x, y]) => v + (y - predict(x)) ** 2, 0);
  return { standards, points, line, levels, level, fit: { coefficients, predict, r2: total ? 1 - error / total : null } };
}
