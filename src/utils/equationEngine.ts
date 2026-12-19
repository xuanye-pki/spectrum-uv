import type {
  ConditionAction,
  ConditionFillTone,
  EquationCondition,
  EquationTargetTable,
  ProcessChainKey,
  ProcessStep,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';

export type EquationFunctionCategory = 'Spectroscopy' | 'Statistics' | 'Math & Trig';

export interface EquationFunctionDef {
  name: string;
  category: EquationFunctionCategory;
  signatures: string[][];
  description: string;
  insertTemplate: string;
  caretOffsetFromEnd: number;
  minArgs: number;
  maxArgs: number;
  firstArgKind?: 'spectrum' | 'number' | 'any';
}

export interface EquationOperatorDef {
  token: string;
  display: string;
  description: string;
}

export type EquationVariableScope =
  | 'all'
  | 'sample'
  | 'standard'
  | 'control'
  | 'blank'
  | 'sampleTag'
  | 'sampleReplicate'
  | 'standardReplicate'
  | 'singleSample'
  | 'singleStandard'
  | 'equation';

export type EquationVariableGranularity = 'scalar' | 'vector' | 'nestedVector';

export interface EquationVariableDef {
  name: string;
  kind: 'Spectrum' | 'Number';
  group: string;
  description: string;
  available: boolean;
  unavailableReason?: 'later' | 'disabled';
  sequence: number;
  scope?: EquationVariableScope;
  granularity?: EquationVariableGranularity;
  sourceKind?: 'inputColumn' | 'spectral' | 'result' | 'equation';
  targetTable?: EquationTargetTable;
  previewSupported?: boolean;
}

export interface EquationValidationOptions {
  refBindings?: Array<{ spectrumId: string; name: string }>;
  referenceSpectra?: ReferenceSpectrumRecord[];
}

export interface ActiveFunctionHint {
  fn: EquationFunctionDef;
  parameterIndex: number;
}

export interface TextRange {
  start: number;
  end: number;
}

export interface TextReplacement extends TextRange {
  text: string;
  caret?: number;
}

export interface EquationCompletionItem extends TextReplacement {
  label: string;
  detail: string;
  kind: 'Variable' | 'Function';
}

export interface EquationSyntaxDiagnostic {
  message: string;
  start?: number;
  length?: number;
}

export const EQUATION_OPERATORS: EquationOperatorDef[] = [
  { token: '(', display: '(', description: 'Open parenthesis' },
  { token: ')', display: ')', description: 'Close parenthesis' },
  { token: '+', display: '+', description: 'Addition' },
  { token: '-', display: '−', description: 'Subtraction' },
  { token: '*', display: '×', description: 'Multiplication' },
  { token: '/', display: '÷', description: 'Division' },
  { token: '^', display: '^', description: 'Exponentiation' },
  { token: '<>', display: '<>', description: 'Not equal to' },
  { token: '<=', display: '<=', description: 'Less than or equal to' },
  { token: '>=', display: '>=', description: 'Greater than or equal to' },
  { token: '<', display: '<', description: 'Less than' },
  { token: '>', display: '>', description: 'Greater than' },
  { token: '=', display: '=', description: 'Equal to' },
  { token: 'And', display: 'And', description: 'Logical AND' },
  { token: 'Or', display: 'Or', description: 'Logical OR' },
  { token: 'Not', display: 'Not', description: 'Logical NOT' },
];

export const EQUATION_FUNCTIONS: EquationFunctionDef[] = [
  // Spectroscopy (20)
  {
    name: 'Area',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Left X Limit', 'Right X Limit', 'Left Base?', 'Right Base?']],
    description: 'Integrated area under the curve between X limits',
    insertTemplate: 'Area([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 3,
    maxArgs: 5,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Yval',
    category: 'Spectroscopy',
    signatures: [
      ['Spectrum', 'X Position'],
      ['Quantity', 'Index'],
    ],
    description: 'Ordinate value at the specified X coordinate',
    insertTemplate: 'Yval([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 2,
    firstArgKind: 'any',
  },
  {
    name: 'PeakX',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Start?', 'End?', 'Threshold?', 'Peak/Base?', 'Interpolation?', 'Selection?']],
    description: 'Abscissa coordinate of a detected peak or valley',
    insertTemplate: 'PeakX([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 7,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Ymax',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Range Start?', 'Range End?']],
    description: 'Maximum ordinate value within range',
    insertTemplate: 'Ymax([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Ymin',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Range Start?', 'Range End?']],
    description: 'Minimum ordinate value within range',
    insertTemplate: 'Ymin([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'XYmax',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Range Start?', 'Range End?']],
    description: 'Abscissa coordinate at maximum ordinate within range',
    insertTemplate: 'XYmax([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'XYmin',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Range Start?', 'Range End?']],
    description: 'Abscissa coordinate at minimum ordinate within range',
    insertTemplate: 'XYmin([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Height',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'X Position', 'Left Base?', 'Right Base?']],
    description: 'Baseline-corrected height at an X coordinate',
    insertTemplate: 'Height([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 4,
    firstArgKind: 'spectrum',
  },
  {
    name: 'MaxHt',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Range Start', 'Range End', 'Left Base?', 'Right Base?']],
    description: 'Maximum baseline-corrected peak height in range',
    insertTemplate: 'MaxHt([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 3,
    maxArgs: 5,
    firstArgKind: 'spectrum',
  },
  {
    name: 'XVal',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Y Value', 'Range Start?', 'Range End?', 'Direction?', 'Interpolation?']],
    description: 'Abscissa where spectrum crosses a target Y value',
    insertTemplate: 'XVal([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 6,
    firstArgKind: 'spectrum',
  },
  {
    name: 'YShift',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Shift Position', 'Shift Width?']],
    description: 'Mean ordinate offset across a spectral window',
    insertTemplate: 'YShift([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Interval',
    category: 'Spectroscopy',
    signatures: [['Spectrum']],
    description: 'Data interval spacing between adjacent points',
    insertTemplate: 'Interval([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 1,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Npts',
    category: 'Spectroscopy',
    signatures: [['Spectrum']],
    description: 'Number of data points in the spectrum',
    insertTemplate: 'Npts([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 1,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Start',
    category: 'Spectroscopy',
    signatures: [['Spectrum']],
    description: 'Starting abscissa value of the spectrum',
    insertTemplate: 'Start([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 1,
    firstArgKind: 'spectrum',
  },
  {
    name: 'End',
    category: 'Spectroscopy',
    signatures: [['Spectrum']],
    description: 'Ending abscissa value of the spectrum',
    insertTemplate: 'End([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 1,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Tcalc',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Start', 'End', 'Refractive Index', 'Fringes', 'Angle?', 'Unit?', 'Threshold?']],
    description: 'Film thickness from interference fringes',
    insertTemplate: 'Tcalc([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 5,
    maxArgs: 8,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Ri',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Start', 'End', 'Thickness', 'Fringes', 'Angle?', 'Unit?', 'Threshold?']],
    description: 'Refractive index from interference fringes',
    insertTemplate: 'Ri([All], )',
    caretOffsetFromEnd: 1,
    minArgs: 5,
    maxArgs: 8,
    firstArgKind: 'spectrum',
  },
  {
    name: 'RCoeff',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Range Start?', 'Range End?']],
    description: 'Linear regression correlation coefficient over range',
    insertTemplate: 'RCoeff([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Index',
    category: 'Spectroscopy',
    signatures: [['Variable', 'Extract Index']],
    description: 'Extract element at 1-based index from a vector or spectrum',
    insertTemplate: 'Index([All], 1)',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 2,
    firstArgKind: 'any',
  },
  {
    name: 'MetaD',
    category: 'Spectroscopy',
    signatures: [['Spectrum', 'Metadata Name']],
    description: 'Read a numeric metadata attribute from spectrum header',
    insertTemplate: 'MetaD([All], "slit")',
    caretOffsetFromEnd: 2,
    minArgs: 2,
    maxArgs: 2,
    firstArgKind: 'spectrum',
  },
  // Statistics (6)
  {
    name: 'Mean',
    category: 'Statistics',
    signatures: [['Spectrum or Number', 'Start / Index?', 'End / Index?']],
    description: 'Arithmetic mean across range or sample vector',
    insertTemplate: 'Mean([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'any',
  },
  {
    name: 'SD',
    category: 'Statistics',
    signatures: [['Spectrum or Number']],
    description: 'Standard deviation',
    insertTemplate: 'SD([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 1,
    firstArgKind: 'any',
  },
  {
    name: 'RMS',
    category: 'Statistics',
    signatures: [['Spectrum or Number']],
    description: 'Root mean square value',
    insertTemplate: 'RMS([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 1,
    firstArgKind: 'any',
  },
  {
    name: 'Trend',
    category: 'Statistics',
    signatures: [['Spectrum', 'Range Start?', 'Range End?']],
    description: 'Linear trend slope over range',
    insertTemplate: 'Trend([All])',
    caretOffsetFromEnd: 1,
    minArgs: 1,
    maxArgs: 3,
    firstArgKind: 'spectrum',
  },
  {
    name: 'Correl',
    category: 'Statistics',
    signatures: [['Variable', 'Variable']],
    description: 'Pearson correlation between two vectors or spectra',
    insertTemplate: 'Correl([Sample], [Blank])',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 2,
    firstArgKind: 'any',
  },
  {
    name: 'Gradient',
    category: 'Statistics',
    signatures: [['Variable', 'Variable']],
    description: 'Linear regression slope between two vectors or spectra',
    insertTemplate: 'Gradient([Sample], [Blank])',
    caretOffsetFromEnd: 1,
    minArgs: 2,
    maxArgs: 2,
    firstArgKind: 'any',
  },
  // Math & Trig (21)
  { name: 'Exp', category: 'Math & Trig', signatures: [['Value']], description: 'Exponential function e^x', insertTemplate: 'Exp()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Log', category: 'Math & Trig', signatures: [['Value', 'Base?']], description: 'Logarithm to a specified base (default 10)', insertTemplate: 'Log(, 10)', caretOffsetFromEnd: 5, minArgs: 1, maxArgs: 2, firstArgKind: 'number' },
  { name: 'Ln', category: 'Math & Trig', signatures: [['Value']], description: 'Natural logarithm (base e)', insertTemplate: 'Ln()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Sqr', category: 'Math & Trig', signatures: [['Value']], description: 'Square (x^2)', insertTemplate: 'Sqr()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Sqrt', category: 'Math & Trig', signatures: [['Value']], description: 'Square root', insertTemplate: 'Sqrt()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Sin', category: 'Math & Trig', signatures: [['Angle (rad)']], description: 'Sine', insertTemplate: 'Sin()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Sinh', category: 'Math & Trig', signatures: [['Value']], description: 'Hyperbolic sine', insertTemplate: 'Sinh()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Asin', category: 'Math & Trig', signatures: [['Value']], description: 'Inverse sine (arcsin)', insertTemplate: 'Asin()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Asinh', category: 'Math & Trig', signatures: [['Value']], description: 'Inverse hyperbolic sine', insertTemplate: 'Asinh()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Cos', category: 'Math & Trig', signatures: [['Angle (rad)']], description: 'Cosine', insertTemplate: 'Cos()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Cosh', category: 'Math & Trig', signatures: [['Value']], description: 'Hyperbolic cosine', insertTemplate: 'Cosh()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Acos', category: 'Math & Trig', signatures: [['Value']], description: 'Inverse cosine (arccos)', insertTemplate: 'Acos()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Acosh', category: 'Math & Trig', signatures: [['Value']], description: 'Inverse hyperbolic cosine', insertTemplate: 'Acosh()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Tan', category: 'Math & Trig', signatures: [['Angle (rad)']], description: 'Tangent', insertTemplate: 'Tan()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Tanh', category: 'Math & Trig', signatures: [['Value']], description: 'Hyperbolic tangent', insertTemplate: 'Tanh()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Atan', category: 'Math & Trig', signatures: [['Value']], description: 'Inverse tangent (arctan)', insertTemplate: 'Atan()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Atanh', category: 'Math & Trig', signatures: [['Value']], description: 'Inverse hyperbolic tangent', insertTemplate: 'Atanh()', caretOffsetFromEnd: 1, minArgs: 1, maxArgs: 1, firstArgKind: 'number' },
  { name: 'Atan2', category: 'Math & Trig', signatures: [['Y Coordinate', 'X Coordinate']], description: 'Four-quadrant inverse tangent', insertTemplate: 'Atan2(, )', caretOffsetFromEnd: 3, minArgs: 2, maxArgs: 2, firstArgKind: 'number' },
  { name: 'Pi', category: 'Math & Trig', signatures: [[]], description: 'Mathematical constant pi (3.14159...)', insertTemplate: 'Pi()', caretOffsetFromEnd: 0, minArgs: 0, maxArgs: 0 },
  { name: 'Max', category: 'Math & Trig', signatures: [['Number', 'Number', '...']], description: 'Maximum of two or more values', insertTemplate: 'Max(, )', caretOffsetFromEnd: 3, minArgs: 2, maxArgs: 16, firstArgKind: 'number' },
  { name: 'Min', category: 'Math & Trig', signatures: [['Number', 'Number', '...']], description: 'Minimum of two or more values', insertTemplate: 'Min(, )', caretOffsetFromEnd: 3, minArgs: 2, maxArgs: 16, firstArgKind: 'number' },
];

const FUNCTION_BY_LOWER = new Map(EQUATION_FUNCTIONS.map((f) => [f.name.toLowerCase(), f]));

// ── Unified Lexer & Recursive-Descent AST ────────────────────────────────────

type TokenKind =
  | 'number'
  | 'string'
  | 'variable'
  | 'ident'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'op'
  | 'logic'
  | 'eof';

interface Token {
  kind: TokenKind;
  value: string;
  start: number;
  length: number;
}

export type ExprNode =
  | { type: 'number'; value: number; start: number; length: number }
  | { type: 'string'; value: string; start: number; length: number }
  | { type: 'variable'; name: string; bracketed: boolean; start: number; length: number }
  | { type: 'unary'; op: '+' | '-' | 'Not'; operand: ExprNode; start: number; length: number }
  | { type: 'binary'; op: string; left: ExprNode; right: ExprNode; start: number; length: number }
  | { type: 'call'; name: string; args: ExprNode[]; start: number; length: number };

function tokenizeEquation(expression: string): {
  tokens: Token[];
  diagnostics: EquationSyntaxDiagnostic[];
} {
  const tokens: Token[] = [];
  const diagnostics: EquationSyntaxDiagnostic[] = [];
  let i = 0;

  while (i < expression.length) {
    const ch = expression[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i++;
      let val = '';
      let closed = false;
      while (i < expression.length) {
        if (expression[i] === '\\' && i + 1 < expression.length) {
          val += expression[i + 1];
          i += 2;
          continue;
        }
        if (expression[i] === quote) {
          closed = true;
          i++;
          break;
        }
        val += expression[i++];
      }
      if (!closed) {
        diagnostics.push({ message: 'Unterminated string literal', start, length: expression.length - start });
      }
      tokens.push({ kind: 'string', value: val, start, length: i - start });
      continue;
    }

    if (ch === '[') {
      const start = i;
      const closeIdx = expression.indexOf(']', i + 1);
      if (closeIdx === -1) {
        diagnostics.push({ message: 'Unclosed variable bracket "["', start, length: expression.length - start });
        break;
      }
      const rawVar = expression.slice(i + 1, closeIdx).trim();
      if (!rawVar) {
        diagnostics.push({ message: 'Empty variable reference "[]"', start, length: closeIdx - start + 1 });
      }
      tokens.push({ kind: 'variable', value: rawVar, start, length: closeIdx - start + 1 });
      i = closeIdx + 1;
      continue;
    }

    if (ch === ']') {
      diagnostics.push({ message: 'Unexpected closing bracket "]"', start: i, length: 1 });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'lparen', value: '(', start: i, length: 1 });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', value: ')', start: i, length: 1 });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', value: ',', start: i, length: 1 });
      i++;
      continue;
    }

    // Two-character comparison operators
    const two = expression.slice(i, i + 2);
    if (two === '<>' || two === '<=' || two === '>=') {
      tokens.push({ kind: 'op', value: two, start: i, length: 2 });
      i += 2;
      continue;
    }

    if ('+-*/^<>='.includes(ch)) {
      tokens.push({ kind: 'op', value: ch, start: i, length: 1 });
      i++;
      continue;
    }

    // Number literal
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expression[i + 1] ?? ''))) {
      const m = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(expression.slice(i));
      if (m) {
        tokens.push({ kind: 'number', value: m[0], start: i, length: m[0].length });
        i += m[0].length;
        continue;
      }
    }

    // Identifier / keyword
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(expression.slice(i));
      const word = m ? m[0] : ch;
      const lower = word.toLowerCase();
      if (lower === 'and' || lower === 'or' || lower === 'not') {
        tokens.push({
          kind: 'logic',
          value: lower === 'and' ? 'And' : lower === 'or' ? 'Or' : 'Not',
          start: i,
          length: word.length,
        });
      } else {
        tokens.push({ kind: 'ident', value: word, start: i, length: word.length });
      }
      i += word.length;
      continue;
    }

    diagnostics.push({ message: `Unexpected character "${ch}"`, start: i, length: 1 });
    i++;
  }

  tokens.push({ kind: 'eof', value: '', start: expression.length, length: 0 });
  return { tokens, diagnostics };
}

export function parseEquationAst(expression: string): {
  ast: ExprNode | null;
  diagnostics: EquationSyntaxDiagnostic[];
} {
  const { tokens, diagnostics } = tokenizeEquation(expression);
  if (tokens.length === 1 && tokens[0].kind === 'eof') {
    return { ast: null, diagnostics };
  }

  let idx = 0;
  const peek = () => tokens[Math.min(idx, tokens.length - 1)];
  const advance = () => tokens[Math.min(idx++, tokens.length - 1)];

  const addError = (message: string, tok: Token) => {
    diagnostics.push({ message, start: tok.start, length: Math.max(1, tok.length) });
  };

  const parseOr = (): ExprNode | null => {
    let left = parseAnd();
    while (left && peek().kind === 'logic' && peek().value === 'Or') {
      const opTok = advance();
      const right = parseAnd();
      if (!right) {
        addError('Expected expression after "Or"', opTok);
        return left;
      }
      left = {
        type: 'binary',
        op: 'Or',
        left,
        right,
        start: left.start,
        length: right.start + right.length - left.start,
      };
    }
    return left;
  };

  const parseAnd = (): ExprNode | null => {
    let left = parseComparison();
    while (left && peek().kind === 'logic' && peek().value === 'And') {
      const opTok = advance();
      const right = parseComparison();
      if (!right) {
        addError('Expected expression after "And"', opTok);
        return left;
      }
      left = {
        type: 'binary',
        op: 'And',
        left,
        right,
        start: left.start,
        length: right.start + right.length - left.start,
      };
    }
    return left;
  };

  const parseComparison = (): ExprNode | null => {
    let left = parseAddSub();
    while (
      left &&
      peek().kind === 'op' &&
      ['<>', '<=', '>=', '<', '>', '='].includes(peek().value)
    ) {
      const opTok = advance();
      const right = parseAddSub();
      if (!right) {
        addError(`Expected operand after "${opTok.value}"`, opTok);
        return left;
      }
      left = {
        type: 'binary',
        op: opTok.value,
        left,
        right,
        start: left.start,
        length: right.start + right.length - left.start,
      };
    }
    return left;
  };

  const parseAddSub = (): ExprNode | null => {
    let left = parseMulDiv();
    while (left && peek().kind === 'op' && (peek().value === '+' || peek().value === '-')) {
      const opTok = advance();
      const right = parseMulDiv();
      if (!right) {
        addError(`Expected operand after "${opTok.value}"`, opTok);
        return left;
      }
      left = {
        type: 'binary',
        op: opTok.value,
        left,
        right,
        start: left.start,
        length: right.start + right.length - left.start,
      };
    }
    return left;
  };

  const parseMulDiv = (): ExprNode | null => {
    let left = parsePower();
    while (left && peek().kind === 'op' && (peek().value === '*' || peek().value === '/')) {
      const opTok = advance();
      const right = parsePower();
      if (!right) {
        addError(`Expected operand after "${opTok.value}"`, opTok);
        return left;
      }
      left = {
        type: 'binary',
        op: opTok.value,
        left,
        right,
        start: left.start,
        length: right.start + right.length - left.start,
      };
    }
    return left;
  };

  const parsePower = (): ExprNode | null => {
    const base = parseUnary();
    if (!base) return null;
    if (peek().kind === 'op' && peek().value === '^') {
      const opTok = advance();
      const exp = parsePower();
      if (!exp) {
        addError('Expected exponent after "^"', opTok);
        return base;
      }
      return {
        type: 'binary',
        op: '^',
        left: base,
        right: exp,
        start: base.start,
        length: exp.start + exp.length - base.start,
      };
    }
    return base;
  };

  const parseUnary = (): ExprNode | null => {
    const tok = peek();
    if (
      (tok.kind === 'op' && (tok.value === '+' || tok.value === '-')) ||
      (tok.kind === 'logic' && tok.value === 'Not')
    ) {
      advance();
      const operand = parseUnary();
      if (!operand) {
        addError(`Expected operand after "${tok.value}"`, tok);
        return null;
      }
      return {
        type: 'unary',
        op: tok.value as '+' | '-' | 'Not',
        operand,
        start: tok.start,
        length: operand.start + operand.length - tok.start,
      };
    }
    return parsePrimary();
  };

  const parsePrimary = (): ExprNode | null => {
    const tok = peek();
    if (tok.kind === 'number') {
      advance();
      return { type: 'number', value: Number(tok.value), start: tok.start, length: tok.length };
    }
    if (tok.kind === 'string') {
      advance();
      return { type: 'string', value: tok.value, start: tok.start, length: tok.length };
    }
    if (tok.kind === 'variable') {
      advance();
      return { type: 'variable', name: tok.value, bracketed: true, start: tok.start, length: tok.length };
    }
    if (tok.kind === 'lparen') {
      advance();
      const inner = parseOr();
      if (!inner) {
        addError('Expected expression inside parentheses', tok);
      }
      if (peek().kind === 'rparen') {
        advance();
      } else {
        addError('Unclosed parenthesis "("', tok);
      }
      return inner;
    }
    if (tok.kind === 'ident') {
      advance();
      if (peek().kind === 'lparen') {
        const openTok = advance();
        const args: ExprNode[] = [];
        if (peek().kind !== 'rparen' && peek().kind !== 'eof') {
          while (true) {
            const arg = parseOr();
            if (!arg) {
              addError(`Expected argument in ${tok.value}(...)`, peek());
              break;
            }
            args.push(arg);
            if (peek().kind === 'comma') {
              advance();
              if (peek().kind === 'rparen' || peek().kind === 'eof') {
                addError('Trailing comma in function call', peek());
                break;
              }
              continue;
            }
            break;
          }
        }
        let endPos = openTok.start + 1;
        if (peek().kind === 'rparen') {
          const closeTok = advance();
          endPos = closeTok.start + closeTok.length;
        } else {
          addError(`Unclosed function call "${tok.value}("`, openTok);
          endPos = expression.length;
        }
        return {
          type: 'call',
          name: tok.value,
          args,
          start: tok.start,
          length: endPos - tok.start,
        };
      }
      return { type: 'variable', name: tok.value, bracketed: false, start: tok.start, length: tok.length };
    }

    if (tok.kind !== 'eof') {
      addError(`Unexpected token "${tok.value}"`, tok);
    }
    return null;
  };

  const ast = parseOr();
  const trailing = peek();
  if (trailing.kind !== 'eof') {
    addError(`Unexpected token "${trailing.value}" — missing operator`, trailing);
  }
  return { ast, diagnostics };
}

type InferredType = 'number' | 'spectrum' | 'string' | 'unknown';

export function validateEquationSyntax(
  expression: string,
  variables: EquationVariableDef[],
  options?: EquationValidationOptions
): EquationSyntaxDiagnostic[] {
  const trimmed = expression.trim();
  if (!trimmed) return [];

  const { ast, diagnostics } = parseEquationAst(expression);
  if (!ast) return diagnostics;

  const byLower = new Map(variables.map((v) => [v.name.toLowerCase(), v]));
  const refLibrary = options?.referenceSpectra;
  const refBindings = options?.refBindings ?? [];

  const checkReferenceStringArg = (argNode: Extract<ExprNode, { type: 'string' }>) => {
    if (!refLibrary) return;
    const rawName = argNode.value.trim();
    if (!rawName) {
      diagnostics.push({
        message: 'Reference spectrum name cannot be empty',
        start: argNode.start,
        length: argNode.length,
      });
      return;
    }
    const lower = rawName.toLowerCase();
    const binding = refBindings.find((b) => b.name.toLowerCase() === lower);
    if (binding) {
      const exists = refLibrary.some((r) => r.id === binding.spectrumId);
      if (!exists) {
        diagnostics.push({
          message: `Reference spectrum "${rawName}" is unavailable`,
          start: argNode.start,
          length: argNode.length,
        });
      }
      return;
    }
    const matches = refLibrary.filter((r) => r.name.toLowerCase() === lower);
    if (matches.length === 0) {
      diagnostics.push({
        message: `Reference spectrum "${rawName}" is unavailable`,
        start: argNode.start,
        length: argNode.length,
      });
    } else if (matches.length > 1) {
      diagnostics.push({
        message: `Multiple reference spectra are named "${rawName}"; re-select via Reference Spectra`,
        start: argNode.start,
        length: argNode.length,
      });
    }
  };

  const checkNode = (node: ExprNode): InferredType => {
    switch (node.type) {
      case 'number':
        return 'number';
      case 'string':
        return 'string';
      case 'variable': {
        const lower = node.name.toLowerCase();
        if (!node.name) return 'unknown';
        const match = byLower.get(lower);
        if (!node.bracketed) {
          if (FUNCTION_BY_LOWER.has(lower)) {
            diagnostics.push({
              message: `Function "${node.name}" must be called with parentheses`,
              start: node.start,
              length: node.length,
            });
            return 'unknown';
          }
          if (!match) {
            diagnostics.push({
              message: `Unknown identifier "${node.name}" — wrap variables in brackets like [${node.name}]`,
              start: node.start,
              length: node.length,
            });
            return 'unknown';
          }
        }
        if (!match) {
          diagnostics.push({
            message: `Unknown variable "[${node.name}]"`,
            start: node.start,
            length: node.length,
          });
          return 'unknown';
        }
        if (!match.available) {
          const reason =
            match.unavailableReason === 'disabled'
              ? `Variable "[${node.name}]" belongs to a disabled step`
              : `Variable "[${node.name}]" is defined in a later step and cannot be referenced here`;
          diagnostics.push({ message: reason, start: node.start, length: node.length });
          return match.kind === 'Spectrum' ? 'spectrum' : 'number';
        }
        return match.kind === 'Spectrum' ? 'spectrum' : 'number';
      }
      case 'unary': {
        const t = checkNode(node.operand);
        if (t === 'spectrum' || t === 'string') {
          diagnostics.push({
            message: `Operator "${node.op}" requires a numeric operand`,
            start: node.start,
            length: node.length,
          });
        }
        return 'number';
      }
      case 'binary': {
        const lt = checkNode(node.left);
        const rt = checkNode(node.right);
        if (lt === 'spectrum' || lt === 'string') {
          diagnostics.push({
            message: `Left operand of "${node.op}" must be numeric`,
            start: node.left.start,
            length: node.left.length,
          });
        }
        if (rt === 'spectrum' || rt === 'string') {
          diagnostics.push({
            message: `Right operand of "${node.op}" must be numeric`,
            start: node.right.start,
            length: node.right.length,
          });
        }
        return 'number';
      }
      case 'call': {
        const fn = FUNCTION_BY_LOWER.get(node.name.toLowerCase());
        if (!fn) {
          diagnostics.push({
            message: `Unknown function "${node.name}"`,
            start: node.start,
            length: node.name.length,
          });
          node.args.forEach(checkNode);
          return 'unknown';
        }
        if (node.args.length < fn.minArgs || node.args.length > fn.maxArgs) {
          const expected =
            fn.minArgs === fn.maxArgs ? `${fn.minArgs}` : `${fn.minArgs}–${fn.maxArgs}`;
          diagnostics.push({
            message: `${fn.name}() expects ${expected} argument(s), got ${node.args.length}`,
            start: node.start,
            length: node.length,
          });
        }
        const argTypes = node.args.map(checkNode);
        if (node.args.length > 0 && fn.firstArgKind === 'spectrum') {
          const firstT = argTypes[0];
          if (firstT === 'number') {
            diagnostics.push({
              message: `${fn.name}() expects a Spectrum or reference spectrum as its first argument`,
              start: node.args[0].start,
              length: node.args[0].length,
            });
          } else if (node.args[0].type === 'string') {
            checkReferenceStringArg(node.args[0]);
          }
        } else if (node.args.length > 0 && fn.firstArgKind === 'any') {
          if (node.args[0].type === 'string') {
            checkReferenceStringArg(node.args[0]);
          }
          if (node.args.length > 1 && node.args[1].type === 'string' && (fn.name === 'Correl' || fn.name === 'Gradient')) {
            checkReferenceStringArg(node.args[1]);
          }
        } else if (node.args.length > 0 && fn.firstArgKind === 'number') {
          const firstT = argTypes[0];
          if (firstT === 'spectrum' || firstT === 'string') {
            diagnostics.push({
              message: `${fn.name}() expects a numeric argument`,
              start: node.args[0].start,
              length: node.args[0].length,
            });
          }
        }
        return 'number';
      }
    }
  };

  const rootType = checkNode(ast);
  if (rootType === 'spectrum' && diagnostics.length === 0) {
    diagnostics.push({
      message: 'Expression evaluates to a Spectrum; extract a scalar with a function such as Yval([All], 260)',
      start: ast.start,
      length: ast.length,
    });
  } else if (rootType === 'string' && diagnostics.length === 0) {
    diagnostics.push({
      message: 'Expression evaluates to text; pass reference spectrum names to a function such as Yval("Ref", 260)',
      start: ast.start,
      length: ast.length,
    });
  }

  return diagnostics;
}

// ── Caret Hints, Bracket Pairing, Autocomplete & Reference Renaming ──────────

export function getActiveFunctionHint(expression: string, caret: number): ActiveFunctionHint | null {
  const stack: Array<{ name?: string; paramIndex: number; close: string }> = [];
  let quote = '';
  let inVar = false;

  for (let i = 0; i < Math.min(caret, expression.length); i++) {
    const ch = expression[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (inVar) {
      if (ch === ']') inVar = false;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '[') {
      const fnMatch = expression.slice(0, i).match(/\b([A-Za-z_]\w*)\s*$/);
      if (fnMatch && FUNCTION_BY_LOWER.has(fnMatch[1].toLowerCase())) {
        stack.push({ name: fnMatch[1], paramIndex: 0, close: ']' });
      } else {
        inVar = true;
      }
    } else if (ch === '(') {
      const fnMatch = expression.slice(0, i).match(/\b([A-Za-z_]\w*)\s*$/);
      stack.push({ name: fnMatch?.[1], paramIndex: 0, close: ')' });
    } else if (ch === ')' || ch === ']') {
      const top = stack[stack.length - 1];
      if (top && top.close === ch) stack.pop();
    } else if (ch === ',' && stack.length > 0) {
      stack[stack.length - 1].paramIndex++;
    }
  }

  for (let i = stack.length - 1; i >= 0; i--) {
    const frame = stack[i];
    if (frame.name) {
      const fn = FUNCTION_BY_LOWER.get(frame.name.toLowerCase());
      if (fn) return { fn, parameterIndex: frame.paramIndex };
    }
  }

  if (!quote && !inVar) {
    const after = expression.slice(caret).match(/^([A-Za-z_0-9]*)\s*(?:\(|\[)/);
    if (after) {
      const before = expression.slice(0, caret).match(/([A-Za-z_0-9]*)$/)?.[1] ?? '';
      const combined = before + after[1];
      const fn = FUNCTION_BY_LOWER.get(combined.toLowerCase());
      if (fn) return { fn, parameterIndex: -1 };
    }
  }

  return null;
}

export function bracketEdit(key: string, expression: string, { start, end }: TextRange): TextReplacement | undefined {
  if (key === '(' || key === '[') {
    const close = key === '(' ? ')' : ']';
    const selected = expression.slice(start, end);
    return {
      start,
      end,
      text: `${key}${selected}${close}`,
      caret: selected ? start + selected.length + 2 : start + 1,
    };
  }
  if ((key === ')' || key === ']') && start === end && expression[start] === key) {
    return { start, end, text: '', caret: start + 1 };
  }
  if (key === 'Backspace' && start === end && start > 0) {
    const pair = expression.slice(start - 1, start + 1);
    if (pair === '()' || pair === '[]') {
      return { start: start - 1, end: end + 1, text: '', caret: start - 1 };
    }
  }
  return undefined;
}

export function getEquationCompletions(
  expression: string,
  range: TextRange,
  variables: EquationVariableDef[]
): EquationCompletionItem[] {
  if (range.start !== range.end) return [];
  const prefix = expression.slice(0, range.start);

  const varMatch = /\[([^\]]*)$/.exec(prefix);
  if (varMatch) {
    const query = varMatch[1].toLowerCase();
    const trailingClose = /^[^\]]*\]/.exec(expression.slice(range.end))?.[0].length ?? 0;
    const end = range.end + trailingClose;
    return variables
      .filter((v) => v.available && v.name.toLowerCase().includes(query))
      .slice(0, 12)
      .map((v) => ({
        start: varMatch.index,
        end,
        text: `[${v.name}]`,
        caret: varMatch.index + v.name.length + 2,
        label: `[${v.name}]`,
        detail: `${v.kind} · ${v.description}`,
        kind: 'Variable' as const,
      }));
  }

  const fnMatch = /(?:^|[^A-Za-z0-9_.\]])([A-Za-z][A-Za-z0-9]*)$/.exec(prefix);
  if (!fnMatch) return [];
  const query = fnMatch[1].toLowerCase();
  const start = range.start - fnMatch[1].length;
  const suffix = expression.slice(range.end);

  return EQUATION_FUNCTIONS.filter((fn) => fn.name.toLowerCase().startsWith(query))
    .slice(0, 10)
    .map((fn) => {
      const sig = `${fn.name}(${fn.signatures[0]?.join(', ') ?? ''})`;
      if (suffix.startsWith('(')) {
        return {
          start,
          end: range.end,
          text: fn.name,
          caret: start + fn.name.length + 1,
          label: sig,
          detail: fn.description,
          kind: 'Function' as const,
        };
      }
      const text = fn.insertTemplate;
      return {
        start,
        end: range.end,
        text,
        caret: start + text.length - fn.caretOffsetFromEnd,
        label: sig,
        detail: fn.description,
        kind: 'Function' as const,
      };
    });
}

export interface VariableReferenceSpan {
  start: number;
  length: number;
  bracketed: boolean;
}

/**
 * Shared AST-based variable reference finder used by dependency checks,
 * delete/disable impact analysis, and rename propagation (case-insensitive & whitespace-tolerant).
 */
export function findVariableReferencesInExpression(
  expression: string,
  varName: string
): VariableReferenceSpan[] {
  const target = varName.trim().toLowerCase();
  if (!target || !expression.trim()) return [];
  const { ast } = parseEquationAst(expression);
  const spans: VariableReferenceSpan[] = [];

  const walk = (node: ExprNode | null) => {
    if (!node) return;
    switch (node.type) {
      case 'variable':
        if (node.name.trim().toLowerCase() === target) {
          spans.push({ start: node.start, length: node.length, bracketed: node.bracketed });
        }
        break;
      case 'unary':
        walk(node.operand);
        break;
      case 'binary':
        walk(node.left);
        walk(node.right);
        break;
      case 'call':
        for (const arg of node.args) walk(arg);
        break;
    }
  };

  if (ast) {
    walk(ast);
  } else {
    // Fallback token scan when expression is temporarily mid-edit with a syntax error
    const { tokens } = tokenizeEquation(expression);
    for (const tok of tokens) {
      if (tok.kind === 'variable' && tok.value.trim().toLowerCase() === target) {
        spans.push({ start: tok.start, length: tok.length, bracketed: true });
      }
    }
  }
  return spans;
}

/**
 * Extracts all quoted string literals in an expression (used to prune stale spectrum bindings
 * only once a reference name has actually been deleted from the formula).
 * Returns null if the expression cannot currently be parsed cleanly (so callers avoid pruning mid-edit).
 */
export function extractReferencedSpectrumNames(expression: string): Set<string> | null {
  const trimmed = expression.trim();
  if (!trimmed) return new Set();
  const { ast, diagnostics } = parseEquationAst(expression);
  if (!ast || diagnostics.length > 0) return null;

  const names = new Set<string>();
  const walk = (node: ExprNode) => {
    switch (node.type) {
      case 'string':
        names.add(node.value.trim().toLowerCase());
        break;
      case 'unary':
        walk(node.operand);
        break;
      case 'binary':
        walk(node.left);
        walk(node.right);
        break;
      case 'call':
        for (const arg of node.args) walk(arg);
        break;
    }
  };
  walk(ast);
  return names;
}

export function renameEquationReferences(
  chains: { preProcessChain: ProcessStep[]; postProcessChain: ProcessStep[] },
  oldVarName: string,
  newVarName: string,
  sourceChain: ProcessChainKey,
  sourceStepId: string
): number {
  const prev = oldVarName.trim();
  const next = newVarName.trim();
  if (!prev || !next || prev === next) return 0;

  const prevLower = prev.toLowerCase();
  let count = 0;

  const updateCondition = (step: ProcessStep) => {
    if (step.type !== 'Equation') return;
    if (step.params.condition.condition.trim().toLowerCase() === prevLower) {
      step.params.condition.condition = next;
      count++;
    }
    if (step.params.condition.value1.trim().toLowerCase() === prevLower) {
      step.params.condition.value1 = next;
      count++;
    }
    if (step.params.condition.value2.trim().toLowerCase() === prevLower) {
      step.params.condition.value2 = next;
      count++;
    }
  };

  const updateChain = (steps: ProcessStep[], startIndex: number) => {
    for (let i = startIndex; i < steps.length; i++) {
      const step = steps[i];
      if (step.type !== 'Equation') continue;
      const spans = findVariableReferencesInExpression(step.params.content, prev);
      if (spans.length > 0) {
        // Replace right-to-left so earlier character offsets remain valid
        const sorted = [...spans].sort((a, b) => b.start - a.start);
        let updated = step.params.content;
        for (const sp of sorted) {
          const replacement = sp.bracketed ? `[${next}]` : next;
          updated = updated.slice(0, sp.start) + replacement + updated.slice(sp.start + sp.length);
          count++;
        }
        step.params.content = updated;
      }
      updateCondition(step);
    }
  };

  if (sourceChain === 'preProcessChain') {
    const idx = chains.preProcessChain.findIndex((s) => s.id === sourceStepId);
    if (idx >= 0) {
      // Update source equation's own conditional formatting references as well as downstream steps
      updateCondition(chains.preProcessChain[idx]);
      updateChain(chains.preProcessChain, idx + 1);
      updateChain(chains.postProcessChain, 0);
    }
  } else {
    const idx = chains.postProcessChain.findIndex((s) => s.id === sourceStepId);
    if (idx >= 0) {
      updateCondition(chains.postProcessChain[idx]);
      updateChain(chains.postProcessChain, idx + 1);
    }
  }

  return count;
}

export function sampleCoordinate(
  raw: string,
  range: { start: number; end: number; interval?: number }
): { ok: true; value: number } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, message: 'Enter an X coordinate' };
  const val = Number(trimmed);
  if (!Number.isFinite(val)) return { ok: false, message: 'Coordinate must be numeric' };
  const min = Math.min(range.start, range.end);
  const max = Math.max(range.start, range.end);
  if (val < min || val > max) {
    return { ok: false, message: `Must be within ${min}–${max}` };
  }
  if (range.interval && range.interval > 0) {
    const steps = (val - min) / range.interval;
    if (Math.abs(steps - Math.round(steps)) > 1e-4) {
      return { ok: false, message: `Not aligned to ${range.interval} interval grid` };
    }
  }
  return { ok: true, value: val };
}

// ── AST Evaluator (All 47 Functions + Named Spectra) ─────────────────────────

export interface SpectrumSample {
  x: number;
  y: number;
}

/**
 * Sample-identity-aligned numeric vector.
 * Missing values for a sample stay as NaN at that sample's key so combining two vectors
 * aligns strictly by sample identity instead of shifting indices.
 */
export interface AlignedNumericVector {
  keys: string[];
  values: number[];
  scope: string;
}

export interface AlignedSpectrumEntry {
  key: string;
  points: SpectrumSample[];
  discrete?: Map<number, number>;
}

export interface AlignedSpectrumVector {
  scope: string;
  entries: AlignedSpectrumEntry[];
}

export type EquationRuntimeValueType =
  | 'Scalar'
  | 'NumericVector'
  | 'Spectrum'
  | 'SpectrumVector'
  | 'NestedVector'
  | 'Invalid';

export interface SampleEvaluationContext {
  currentRowKey?: string;
  spectrum: SpectrumSample[];
  spectraByVar?: Record<string, SpectrumSample[]>;
  spectraVectorByVar?: Record<string, AlignedSpectrumVector>;
  discretePoints?: Map<number, number>;
  discreteByVar?: Record<string, Map<number, number>>;
  numericVars: Record<string, number>;
  numericVectors?: Record<string, number[]>;
  alignedVectors?: Record<string, AlignedNumericVector>;
  metadata?: Record<string, number>;
  metadataByVar?: Record<string, Record<string, number>>;
}

export interface EquationEvaluationDetail {
  value: number | null;
  reason?: string;
  vector?: AlignedNumericVector;
  resultType?: EquationRuntimeValueType;
  rowApplicable?: boolean;
}

/**
 * Shared linear spectrum interpolation with strict [minX, maxX] boundary checks and O(log N) binary search.
 * Used by both Equation functions (Yval, Height, Area, etc.) and spectral pipeline resampling.
 */
export function interpolateSpectrumY(
  points: ReadonlyArray<SpectrumSample>,
  targetX: number
): number {
  const n = points.length;
  if (n === 0 || !Number.isFinite(targetX)) return NaN;
  if (n === 1) {
    return Math.abs(targetX - points[0].x) <= 1e-6 ? points[0].y : NaN;
  }

  const ascending = points[0].x <= points[n - 1].x;
  const getPt = (idx: number) => points[ascending ? idx : n - 1 - idx];

  const first = getPt(0);
  const last = getPt(n - 1);
  if (targetX < first.x - 1e-6 || targetX > last.x + 1e-6) return NaN;
  if (Math.abs(targetX - first.x) <= 1e-6) return first.y;
  if (Math.abs(targetX - last.x) <= 1e-6) return last.y;

  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (getPt(mid).x <= targetX) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const a = getPt(lo);
  const b = getPt(hi);
  const span = b.x - a.x;
  if (span === 0) return a.y;
  return a.y + ((b.y - a.y) * (targetX - a.x)) / span;
}

type SliceRangeResult =
  | { ok: true; points: SpectrumSample[] }
  | { ok: false; reason: string };

/**
 * Strict range slicer: distinguishes omitted optional limits (full spectrum)
 * from provided invalid/NaN limits or out-of-bounds limits (explicit failure).
 */
function sliceRangeStrict(
  points: SpectrumSample[],
  hasStart: boolean,
  startVal: number,
  hasEnd: boolean,
  endVal: number,
  label: string,
  includeInterpolatedEndpoints = false
): SliceRangeResult {
  if (points.length === 0) {
    return { ok: false, reason: `Spectrum "${label}" has no available data.` };
  }
  if (!hasStart && !hasEnd) {
    return { ok: true, points };
  }
  if (hasStart !== hasEnd) {
    return { ok: false, reason: 'Both range start and end limits are required.' };
  }
  if (!Number.isFinite(startVal) || !Number.isFinite(endVal)) {
    return { ok: false, reason: 'Range limit evaluated to an invalid number.' };
  }
  const specMin = Math.min(points[0].x, points[points.length - 1].x);
  const specMax = Math.max(points[0].x, points[points.length - 1].x);
  const lo = Math.min(startVal, endVal);
  const hi = Math.max(startVal, endVal);
  if (lo < specMin - 1e-6 || hi > specMax + 1e-6) {
    return {
      ok: false,
      reason: `Range (${lo}–${hi}) extends outside "${label}" spectrum bounds (${specMin}–${specMax}).`,
    };
  }
  const sorted = points[0].x <= points[points.length - 1].x ? points : [...points].reverse();
  const sliced = sorted.filter((p) => p.x >= lo - 1e-6 && p.x <= hi + 1e-6);
  if (includeInterpolatedEndpoints) {
    const out = [...sliced];
    if (out.length === 0 || Math.abs(out[0].x - lo) > 1e-6) {
      const yLo = interpolateSpectrumY(sorted, lo);
      if (Number.isFinite(yLo)) out.unshift({ x: lo, y: yLo });
    }
    if (out.length === 0 || Math.abs(out[out.length - 1].x - hi) > 1e-6) {
      const yHi = interpolateSpectrumY(sorted, hi);
      if (Number.isFinite(yHi)) out.push({ x: hi, y: yHi });
    }
    return { ok: true, points: out };
  }
  return { ok: true, points: sliced };
}

function linearRegression(xs: number[], ys: number[]): { slope: number; r: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return { slope: NaN, r: NaN };
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const mx = sumX / n;
  const my = sumY / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const denom = Math.sqrt(sxx * syy);
  const r = denom > 1e-12 ? sxy / denom : 0;
  return { slope, r };
}

function scopesCompatible(a: string, b: string): boolean {
  if (a === b) return true;
  if (a === 'all' || b === 'all') return true;
  if (a === 'anonymous' || b === 'anonymous') return true;
  return false;
}

function mergedScope(a: string, b: string): string {
  if (a === 'all' || a === 'anonymous') return b;
  if (b === 'all' || b === 'anonymous') return a;
  return a;
}

function alignTwoVectors(
  a: AlignedNumericVector,
  b: AlignedNumericVector
): { ok: true; keys: string[]; aVals: number[]; bVals: number[]; scope: string } | { ok: false; reason: string } {
  if (!scopesCompatible(a.scope, b.scope)) {
    return {
      ok: false,
      reason: `Cannot combine vectors from incompatible scopes (${a.scope} vs ${b.scope}).`,
    };
  }
  const bMap = new Map<string, number>();
  for (let i = 0; i < b.keys.length; i++) {
    bMap.set(b.keys[i], b.values[i]);
  }
  const aMap = new Map<string, number>();
  for (let i = 0; i < a.keys.length; i++) {
    aMap.set(a.keys[i], a.values[i]);
  }

  // Prefer the narrower scope's key order (or intersection when scopes match)
  const baseKeys =
    a.scope === 'all' && b.scope !== 'all'
      ? b.keys
      : b.scope === 'all' && a.scope !== 'all'
        ? a.keys
        : a.keys.filter((k) => bMap.has(k));

  if (baseKeys.length === 0) {
    return { ok: false, reason: 'Vectors have no matching samples to align.' };
  }

  const aVals: number[] = [];
  const bVals: number[] = [];
  for (const key of baseKeys) {
    aVals.push(aMap.has(key) ? aMap.get(key)! : NaN);
    bVals.push(bMap.has(key) ? bMap.get(key)! : NaN);
  }
  return { ok: true, keys: baseKeys, aVals, bVals, scope: mergedScope(a.scope, b.scope) };
}

type EvalValue =
  | { kind: 'scalar'; val: number }
  | {
      kind: 'numericVector';
      val: number;
      rowApplicable: boolean;
      vector: AlignedNumericVector;
      name?: string;
    }
  | {
      kind: 'spectrum';
      points: SpectrumSample[];
      discrete?: Map<number, number>;
      name: string;
    }
  | {
      kind: 'spectrumVector';
      points: SpectrumSample[];
      discrete?: Map<number, number>;
      name: string;
      spectrumVector: AlignedSpectrumVector;
    }
  | { kind: 'string'; val: string }
  | { kind: 'invalid'; reason?: string };

function isReferenceBroadcastScope(scope: string): boolean {
  return scope === 'blank' || scope === 'control';
}

function referenceBroadcastScalar(vec: AlignedNumericVector): number {
  let sum = 0;
  let count = 0;
  for (const v of vec.values) {
    if (Number.isFinite(v)) {
      sum += v;
      count++;
    }
  }
  return count > 0 ? sum / count : NaN;
}

export function evaluateEquationDetailed(
  expression: string,
  ctx: SampleEvaluationContext
): EquationEvaluationDetail {
  const trimmed = expression.trim();
  if (!trimmed) return { value: null, reason: 'Formula expression is empty.' };

  const { ast, diagnostics } = parseEquationAst(trimmed);
  if (!ast || diagnostics.length > 0) {
    return { value: null, reason: diagnostics[0]?.message ?? 'Invalid formula syntax.' };
  }

  let firstReason: string | undefined;
  const noteReason = (reason: string) => {
    if (!firstReason) firstReason = reason;
  };

  const spectraLookup = new Map<string, SpectrumSample[]>();
  spectraLookup.set('all', ctx.spectrum);
  if (ctx.spectraByVar) {
    for (const [k, v] of Object.entries(ctx.spectraByVar)) {
      spectraLookup.set(k.toLowerCase(), v);
    }
  }

  const spectraVecLookup = new Map<string, AlignedSpectrumVector>();
  if (ctx.spectraVectorByVar) {
    for (const [k, v] of Object.entries(ctx.spectraVectorByVar)) {
      spectraVecLookup.set(k.toLowerCase(), v);
    }
  }

  const discreteLookup = new Map<string, Map<number, number>>();
  if (ctx.discretePoints) discreteLookup.set('all', ctx.discretePoints);
  if (ctx.discreteByVar) {
    for (const [k, v] of Object.entries(ctx.discreteByVar)) {
      discreteLookup.set(k.toLowerCase(), v);
    }
  }

  const numLookup = new Map<string, number>();
  for (const [k, v] of Object.entries(ctx.numericVars)) {
    numLookup.set(k.toLowerCase(), v);
  }

  const vecLookup = new Map<string, AlignedNumericVector>();
  const metadataByVarLookup = new Map<string, Record<string, number>>();
  if (ctx.metadataByVar) {
    for (const [k, meta] of Object.entries(ctx.metadataByVar)) {
      const normalized: Record<string, number> = {};
      for (const [mk, mv] of Object.entries(meta)) {
        normalized[mk.toLowerCase()] = mv;
      }
      metadataByVarLookup.set(k.toLowerCase(), normalized);
    }
  }
  if (ctx.numericVectors) {
    for (const [k, vals] of Object.entries(ctx.numericVectors)) {
      vecLookup.set(k.toLowerCase(), {
        keys: vals.map((_, i) => String(i)),
        values: vals,
        scope: 'anonymous',
      });
    }
  }
  if (ctx.alignedVectors) {
    for (const [k, av] of Object.entries(ctx.alignedVectors)) {
      vecLookup.set(k.toLowerCase(), av);
    }
  }

  const lookupY = (
    spec: SpectrumSample[],
    discrete: Map<number, number> | undefined,
    x: number,
    specLabel: string,
    recordErrors = true
  ): number => {
    if (!Number.isFinite(x)) {
      if (recordErrors) noteReason('Invalid wavelength or X coordinate.');
      return NaN;
    }
    if (discrete && discrete.size > 0) {
      const exact = discrete.get(x);
      if (exact !== undefined) return exact;
      let best: number | null = null;
      let bestDist = Infinity;
      for (const [wl, y] of discrete.entries()) {
        const d = Math.abs(wl - x);
        if (d < bestDist) {
          bestDist = d;
          best = y;
        }
      }
      if (best !== null && bestDist <= 0.5) return best;
    }
    if (spec.length === 0) {
      if (recordErrors) noteReason(`Spectrum "${specLabel}" has no available data.`);
      return NaN;
    }
    const y = interpolateSpectrumY(spec, x);
    if (!Number.isFinite(y) && recordErrors) {
      const minX = Math.min(spec[0].x, spec[spec.length - 1].x);
      const maxX = Math.max(spec[0].x, spec[spec.length - 1].x);
      noteReason(`Wavelength ${x} is outside the "${specLabel}" spectrum range (${minX}–${maxX}).`);
    }
    return y;
  };

  const makeInvalid = (reason?: string): EvalValue => {
    if (reason) noteReason(reason);
    return { kind: 'invalid', reason: reason ?? firstReason };
  };

  const toNumber = (v: EvalValue | undefined): number => {
    if (!v) return NaN;
    if (v.kind === 'scalar') return v.val;
    if (v.kind === 'numericVector') return v.rowApplicable ? v.val : NaN;
    return NaN;
  };

  const getAlignedVector = (v: EvalValue | undefined): AlignedNumericVector | null => {
    if (!v) return null;
    if (v.kind === 'numericVector') return v.vector;
    if (v.kind === 'spectrum' || v.kind === 'spectrumVector') {
      return {
        keys: v.points.map((p, idx) => `${idx}:${p.x}`),
        values: v.points.map((p) => p.y),
        scope: 'spectrum',
      };
    }
    return null;
  };

  const toFiniteVector = (v: EvalValue | undefined): number[] => {
    if (!v || v.kind === 'invalid') return [];
    const aligned = getAlignedVector(v);
    if (aligned) return aligned.values.filter(Number.isFinite);
    if (v.kind === 'scalar' && Number.isFinite(v.val)) return [v.val];
    return [];
  };

  const resolveSpectrumArg = (
    arg?: EvalValue
  ):
    | {
        ok: true;
        points: SpectrumSample[];
        discrete?: Map<number, number>;
        label: string;
        spectrumVector?: AlignedSpectrumVector;
      }
    | { ok: false; reason?: string } => {
    if (!arg) {
      return {
        ok: true,
        points: ctx.spectrum,
        discrete: ctx.discretePoints,
        label: 'All',
        spectrumVector: spectraVecLookup.get('all'),
      };
    }
    if (arg.kind === 'invalid') {
      return { ok: false, reason: arg.reason };
    }
    if (arg.kind === 'spectrum') {
      return {
        ok: true,
        points: arg.points,
        discrete: arg.discrete,
        label: arg.name,
      };
    }
    if (arg.kind === 'spectrumVector') {
      return {
        ok: true,
        points: arg.points,
        discrete: arg.discrete,
        label: arg.name,
        spectrumVector: arg.spectrumVector,
      };
    }
    if (arg.kind === 'string') {
      const lower = arg.val.toLowerCase();
      const matched = spectraLookup.get(lower);
      if (matched) {
        return { ok: true, points: matched, discrete: discreteLookup.get(lower), label: arg.val };
      }
      const msg = `Reference spectrum "${arg.val}" is unavailable.`;
      noteReason(msg);
      return { ok: false, reason: msg };
    }
    const msg = 'Expected a spectrum operand.';
    noteReason(msg);
    return { ok: false, reason: msg };
  };

  /**
   * Evaluates a spectral-to-number function with full sample-identity alignment across
   * BOTH spectrum vectors ([Sample], [Standard], [Blank], [Control], [All], tags) AND
   * dynamic numeric vector arguments ([Factor.Sample], custom numeric columns, upstream equations).
   * Guarantees the displayed per-row value matches the exact member entry in the returned vector.
   */
  const evalSpectralNumericFn = (
    specArg: EvalValue | undefined,
    extraArgs: ReadonlyArray<EvalValue | undefined>,
    computeOne: (
      pts: SpectrumSample[],
      discrete: Map<number, number> | undefined,
      label: string,
      nums: number[],
      recordErrors: boolean
    ) => number
  ): EvalValue => {
    for (const extra of extraArgs) {
      if (extra?.kind === 'invalid') {
        return makeInvalid(extra.reason);
      }
    }

    const resolved = resolveSpectrumArg(specArg);
    if (!resolved.ok) {
      return makeInvalid(resolved.reason);
    }

    type ExtraSlot =
      | { mode: 'scalar'; val: number }
      | { mode: 'vector'; vector: AlignedNumericVector; map: Map<string, number>; fallbackVal: number };

    const slots: ExtraSlot[] = [];
    let hasVectorExtra = false;
    for (const extra of extraArgs) {
      if (!extra) {
        slots.push({ mode: 'scalar', val: NaN });
      } else if (extra.kind === 'scalar') {
        slots.push({ mode: 'scalar', val: extra.val });
      } else if (extra.kind === 'numericVector') {
        hasVectorExtra = true;
        const map = new Map<string, number>();
        for (let i = 0; i < extra.vector.keys.length; i++) {
          map.set(extra.vector.keys[i], extra.vector.values[i]);
        }
        slots.push({
          mode: 'vector',
          vector: extra.vector,
          map,
          fallbackVal: extra.rowApplicable ? extra.val : NaN,
        });
      } else {
        return makeInvalid('Spectral function numeric argument must be a number or numeric column.');
      }
    }

    const specVec = resolved.spectrumVector;
    const isVectorSpectrum = specVec !== undefined;

    // Pure single spectrum + scalar numeric arguments -> Scalar
    if (!isVectorSpectrum && !hasVectorExtra) {
      const nums = slots.map((s) => (s.mode === 'scalar' ? s.val : s.fallbackVal));
      const val = computeOne(resolved.points, resolved.discrete, resolved.label, nums, true);
      return Number.isFinite(val) ? { kind: 'scalar', val } : makeInvalid();
    }

    if (isVectorSpectrum && specVec.entries.length === 0) {
      return makeInvalid(`Spectrum "${resolved.label}" has no available data.`);
    }

    // Build aligned sample-identity domain across spectrumVector and all vector numeric args
    const specByKey = new Map<string, AlignedSpectrumEntry>();
    let domainKeys: string[] | null = null;
    let domainScope: string | null = null;

    if (isVectorSpectrum) {
      domainKeys = specVec.entries.map((e) => e.key);
      domainScope = specVec.scope;
      for (const entry of specVec.entries) {
        specByKey.set(entry.key, entry);
      }
    }

    const broadcastSlotValues = new Map<number, number>();
    for (let slotIdx = 0; slotIdx < slots.length; slotIdx++) {
      const slot = slots[slotIdx];
      if (slot.mode !== 'vector') continue;
      const v = slot.vector;
      if (domainKeys === null || domainScope === null) {
        domainKeys = [...v.keys];
        domainScope = v.scope;
        continue;
      }
      if (scopesCompatible(domainScope, v.scope)) {
        if (domainScope === 'all' && v.scope !== 'all') {
          domainKeys = v.keys.filter((k) => !isVectorSpectrum || specByKey.has(k));
        } else if (v.scope === 'all' && domainScope !== 'all') {
          // Keep narrower domainKeys
        } else {
          domainKeys = domainKeys.filter((k) => slot.map.has(k));
        }
        domainScope = mergedScope(domainScope, v.scope);
      } else if (isReferenceBroadcastScope(v.scope) && !isReferenceBroadcastScope(domainScope)) {
        broadcastSlotValues.set(slotIdx, referenceBroadcastScalar(v));
      } else if (!isVectorSpectrum && isReferenceBroadcastScope(domainScope) && !isReferenceBroadcastScope(v.scope)) {
        // Previous domain came only from a reference numeric vector; switch primary domain to v
        for (let prevIdx = 0; prevIdx < slotIdx; prevIdx++) {
          const prevSlot = slots[prevIdx];
          if (prevSlot.mode === 'vector' && isReferenceBroadcastScope(prevSlot.vector.scope)) {
            broadcastSlotValues.set(prevIdx, referenceBroadcastScalar(prevSlot.vector));
          }
        }
        domainKeys = [...v.keys];
        domainScope = v.scope;
      } else {
        return makeInvalid(`Cannot combine vectors from incompatible scopes (${domainScope} vs ${v.scope}).`);
      }
    }

    if (!domainKeys || domainKeys.length === 0 || !domainScope) {
      return makeInvalid('Vectors have no matching samples to align.');
    }

    const outValues: number[] = [];
    let currentVal = NaN;
    let currentRowMatched = false;

    for (const key of domainKeys) {
      const isCurrentRow = ctx.currentRowKey !== undefined && key === ctx.currentRowKey;
      const entry = isVectorSpectrum ? specByKey.get(key) : undefined;
      const pts = isVectorSpectrum ? (entry?.points ?? []) : resolved.points;
      const disc = isVectorSpectrum ? entry?.discrete : resolved.discrete;
      const rowNums = slots.map((slot, idx) => {
        if (slot.mode === 'scalar') return slot.val;
        if (broadcastSlotValues.has(idx)) return broadcastSlotValues.get(idx)!;
        return slot.map.has(key) ? slot.map.get(key)! : NaN;
      });
      const y = computeOne(pts, disc, resolved.label, rowNums, isCurrentRow);
      outValues.push(y);
      if (isCurrentRow) {
        currentVal = y;
        currentRowMatched = true;
      }
    }

    if (ctx.currentRowKey === undefined) {
      const fallbackNums = slots.map((slot, idx) => {
        if (slot.mode === 'scalar') return slot.val;
        if (broadcastSlotValues.has(idx)) return broadcastSlotValues.get(idx)!;
        return slot.fallbackVal;
      });
      currentVal = computeOne(resolved.points, resolved.discrete, resolved.label, fallbackNums, true);
      currentRowMatched = true;
    }

    return {
      kind: 'numericVector',
      val: currentRowMatched ? currentVal : NaN,
      rowApplicable: currentRowMatched,
      name: resolved.label,
      vector: {
        keys: domainKeys,
        values: outValues,
        scope: domainScope,
      },
    };
  };

  const applyUnaryOpScalar = (op: '+' | '-' | 'Not', val: number): number => {
    if (!Number.isFinite(val)) return NaN;
    if (op === '+') return val;
    if (op === '-') return -val;
    return val ? 0 : 1;
  };

  const applyBinaryOpScalar = (
    op: Extract<ExprNode, { type: 'binary' }>['op'],
    l: number,
    r: number,
    recErr = true
  ): number => {
    // Strict invalid propagation: NaN never turns into 0 or 1 in comparisons or logical ops
    if (!Number.isFinite(l) || !Number.isFinite(r)) return NaN;
    switch (op) {
      case '+': return l + r;
      case '-': return l - r;
      case '*': return l * r;
      case '/':
        if (r === 0) {
          if (recErr) noteReason('Division by zero.');
          return NaN;
        }
        return l / r;
      case '^': {
        const res = Math.pow(l, r);
        if (!Number.isFinite(res) && recErr) noteReason('Invalid exponentiation domain.');
        return res;
      }
      case '<': return l < r ? 1 : 0;
      case '>': return l > r ? 1 : 0;
      case '<=': return l <= r ? 1 : 0;
      case '>=': return l >= r ? 1 : 0;
      case '=': return Math.abs(l - r) < 1e-9 ? 1 : 0;
      case '<>': return Math.abs(l - r) >= 1e-9 ? 1 : 0;
      case 'And': return l && r ? 1 : 0;
      case 'Or': return l || r ? 1 : 0;
      default: return NaN;
    }
  };

  const liftUnaryMath = (arg: EvalValue | undefined, fn: (x: number) => number, domainMsg?: string): EvalValue => {
    if (!arg) return makeInvalid();
    if (arg.kind === 'invalid') return arg;
    const safe = (x: number, recErr: boolean): number => {
      if (!Number.isFinite(x)) return NaN;
      const out = fn(x);
      if (!Number.isFinite(out) && domainMsg && recErr) noteReason(domainMsg);
      return out;
    };
    if (arg.kind === 'numericVector') {
      const nextValues = arg.vector.values.map((v, idx) =>
        safe(v, ctx.currentRowKey !== undefined && arg.vector.keys[idx] === ctx.currentRowKey)
      );
      const nextVal = arg.rowApplicable
        ? ctx.currentRowKey !== undefined
          ? nextValues[arg.vector.keys.indexOf(ctx.currentRowKey)] ?? NaN
          : safe(arg.val, true)
        : NaN;
      return {
        kind: 'numericVector',
        name: arg.name,
        val: nextVal,
        rowApplicable: arg.rowApplicable,
        vector: {
          keys: arg.vector.keys,
          scope: arg.vector.scope,
          values: nextValues,
        },
      };
    }
    if (arg.kind === 'scalar') {
      const out = safe(arg.val, true);
      return Number.isFinite(out) ? { kind: 'scalar', val: out } : makeInvalid();
    }
    return makeInvalid('Numeric function requires a numeric argument.');
  };

  const liftBinaryElementwise = (
    left: EvalValue | undefined,
    right: EvalValue | undefined,
    opFn: (a: number, b: number, recErr?: boolean) => number
  ): EvalValue => {
    if (!left || !right) return makeInvalid();
    if (left.kind === 'invalid') return left;
    if (right.kind === 'invalid') return right;
    if (
      left.kind === 'spectrum' ||
      left.kind === 'spectrumVector' ||
      left.kind === 'string' ||
      right.kind === 'spectrum' ||
      right.kind === 'spectrumVector' ||
      right.kind === 'string'
    ) {
      return makeInvalid('Numeric operator cannot be applied to a spectrum or text literal.');
    }

    if (left.kind === 'numericVector' && right.kind === 'numericVector') {
      const leftVec = left.vector;
      const rightVec = right.vector;
      // Allow reference groups ([Blank], [Control]) to broadcast their mean finite value onto primary vectors
      if (!scopesCompatible(leftVec.scope, rightVec.scope) && isReferenceBroadcastScope(rightVec.scope)) {
        const refVal = referenceBroadcastScalar(rightVec);
        const nextValues = leftVec.values.map((av, idx) =>
          opFn(av, refVal, ctx.currentRowKey !== undefined && leftVec.keys[idx] === ctx.currentRowKey)
        );
        const rowIdx = ctx.currentRowKey !== undefined ? leftVec.keys.indexOf(ctx.currentRowKey) : -1;
        const rowApplicable = ctx.currentRowKey !== undefined ? rowIdx >= 0 : left.rowApplicable;
        const val = rowApplicable
          ? rowIdx >= 0
            ? nextValues[rowIdx]
            : opFn(left.val, refVal, true)
          : NaN;
        return {
          kind: 'numericVector',
          val,
          rowApplicable,
          name: left.name,
          vector: { keys: leftVec.keys, scope: leftVec.scope, values: nextValues },
        };
      }
      if (!scopesCompatible(leftVec.scope, rightVec.scope) && isReferenceBroadcastScope(leftVec.scope)) {
        const refVal = referenceBroadcastScalar(leftVec);
        const nextValues = rightVec.values.map((bv, idx) =>
          opFn(refVal, bv, ctx.currentRowKey !== undefined && rightVec.keys[idx] === ctx.currentRowKey)
        );
        const rowIdx = ctx.currentRowKey !== undefined ? rightVec.keys.indexOf(ctx.currentRowKey) : -1;
        const rowApplicable = ctx.currentRowKey !== undefined ? rowIdx >= 0 : right.rowApplicable;
        const val = rowApplicable
          ? rowIdx >= 0
            ? nextValues[rowIdx]
            : opFn(refVal, right.val, true)
          : NaN;
        return {
          kind: 'numericVector',
          val,
          rowApplicable,
          name: right.name,
          vector: { keys: rightVec.keys, scope: rightVec.scope, values: nextValues },
        };
      }

      const aligned = alignTwoVectors(leftVec, rightVec);
      if (!aligned.ok) {
        return makeInvalid(aligned.reason);
      }
      const nextValues = aligned.aVals.map((av, idx) =>
        opFn(av, aligned.bVals[idx], ctx.currentRowKey !== undefined && aligned.keys[idx] === ctx.currentRowKey)
      );
      const rowIdx = ctx.currentRowKey !== undefined ? aligned.keys.indexOf(ctx.currentRowKey) : -1;
      const rowApplicable =
        ctx.currentRowKey !== undefined ? rowIdx >= 0 : left.rowApplicable && right.rowApplicable;
      const val = rowApplicable
        ? rowIdx >= 0
          ? nextValues[rowIdx]
          : opFn(left.val, right.val, true)
        : NaN;
      return {
        kind: 'numericVector',
        val,
        rowApplicable,
        name: left.name ?? right.name,
        vector: { keys: aligned.keys, scope: aligned.scope, values: nextValues },
      };
    }

    if (left.kind === 'numericVector' && right.kind === 'scalar') {
      const leftVec = left.vector;
      const nextValues = leftVec.values.map((av, idx) =>
        opFn(av, right.val, ctx.currentRowKey !== undefined && leftVec.keys[idx] === ctx.currentRowKey)
      );
      const rowIdx = ctx.currentRowKey !== undefined ? leftVec.keys.indexOf(ctx.currentRowKey) : -1;
      const rowApplicable = ctx.currentRowKey !== undefined ? rowIdx >= 0 : left.rowApplicable;
      const val = rowApplicable
        ? rowIdx >= 0
          ? nextValues[rowIdx]
          : opFn(left.val, right.val, true)
        : NaN;
      return {
        kind: 'numericVector',
        val,
        rowApplicable,
        name: left.name,
        vector: { keys: leftVec.keys, scope: leftVec.scope, values: nextValues },
      };
    }

    if (right.kind === 'numericVector' && left.kind === 'scalar') {
      const rightVec = right.vector;
      const nextValues = rightVec.values.map((bv, idx) =>
        opFn(left.val, bv, ctx.currentRowKey !== undefined && rightVec.keys[idx] === ctx.currentRowKey)
      );
      const rowIdx = ctx.currentRowKey !== undefined ? rightVec.keys.indexOf(ctx.currentRowKey) : -1;
      const rowApplicable = ctx.currentRowKey !== undefined ? rowIdx >= 0 : right.rowApplicable;
      const val = rowApplicable
        ? rowIdx >= 0
          ? nextValues[rowIdx]
          : opFn(left.val, right.val, true)
        : NaN;
      return {
        kind: 'numericVector',
        val,
        rowApplicable,
        name: right.name,
        vector: { keys: rightVec.keys, scope: rightVec.scope, values: nextValues },
      };
    }

    if (left.kind === 'scalar' && right.kind === 'scalar') {
      const out = opFn(left.val, right.val, true);
      return Number.isFinite(out) ? { kind: 'scalar', val: out } : makeInvalid();
    }

    return makeInvalid();
  };

  const evalNode = (node: ExprNode): EvalValue => {
    switch (node.type) {
      case 'number':
        return { kind: 'scalar', val: node.value };
      case 'string':
        return { kind: 'string', val: node.value };
      case 'variable': {
        const lower = node.name.trim().toLowerCase();
        const hasNum = numLookup.has(lower);
        const hasVec = vecLookup.has(lower);
        if (hasVec) {
          const vec = vecLookup.get(lower)!;
          if (ctx.currentRowKey !== undefined) {
            const idx = vec.keys.indexOf(ctx.currentRowKey);
            if (idx >= 0) {
              return {
                kind: 'numericVector',
                val: vec.values[idx],
                rowApplicable: true,
                vector: vec,
                name: node.name,
              };
            }
            return {
              kind: 'numericVector',
              val: NaN,
              rowApplicable: false,
              vector: vec,
              name: node.name,
            };
          }
          if (hasNum) {
            return {
              kind: 'numericVector',
              val: numLookup.get(lower)!,
              rowApplicable: true,
              vector: vec,
              name: node.name,
            };
          }
          return {
            kind: 'numericVector',
            val: NaN,
            rowApplicable: false,
            vector: vec,
            name: node.name,
          };
        }
        if (hasNum) {
          return { kind: 'scalar', val: numLookup.get(lower)! };
        }
        if (spectraVecLookup.has(lower)) {
          return {
            kind: 'spectrumVector',
            points: spectraLookup.get(lower) ?? [],
            discrete: discreteLookup.get(lower),
            name: node.name,
            spectrumVector: spectraVecLookup.get(lower)!,
          };
        }
        if (spectraLookup.has(lower)) {
          return {
            kind: 'spectrum',
            points: spectraLookup.get(lower)!,
            discrete: discreteLookup.get(lower),
            name: node.name,
          };
        }
        return makeInvalid(`Variable "[${node.name}]" has no value for this sample.`);
      }
      case 'unary': {
        const operand = evalNode(node.operand);
        if (operand.kind === 'invalid') return operand;
        if (operand.kind === 'numericVector') {
          const nextValues = operand.vector.values.map((v) => applyUnaryOpScalar(node.op, v));
          const rowIdx = ctx.currentRowKey !== undefined ? operand.vector.keys.indexOf(ctx.currentRowKey) : -1;
          const nextVal = operand.rowApplicable
            ? rowIdx >= 0
              ? nextValues[rowIdx]
              : applyUnaryOpScalar(node.op, operand.val)
            : NaN;
          return {
            kind: 'numericVector',
            name: operand.name,
            val: nextVal,
            rowApplicable: operand.rowApplicable,
            vector: {
              keys: operand.vector.keys,
              scope: operand.vector.scope,
              values: nextValues,
            },
          };
        }
        if (operand.kind === 'scalar') {
          const out = applyUnaryOpScalar(node.op, operand.val);
          return Number.isFinite(out) ? { kind: 'scalar', val: out } : makeInvalid();
        }
        return makeInvalid(`Unary "${node.op}" requires a numeric operand.`);
      }
      case 'binary': {
        const left = evalNode(node.left);
        const right = evalNode(node.right);
        return liftBinaryElementwise(left, right, (a, b, recErr) => applyBinaryOpScalar(node.op, a, b, recErr));
      }
      case 'call': {
        const args = node.args.map(evalNode);
        const numArg = (i: number) => (i < args.length ? toNumber(args[i]) : NaN);
        const fnName = node.name.toLowerCase();

        switch (fnName) {
          case 'yval': {
            if (args[0]?.kind === 'numericVector') {
              if (args[1]?.kind === 'invalid') return args[1];
              const idx1 = Math.round(numArg(1)) - 1;
              const vals = args[0].vector.values;
              const out = idx1 >= 0 && idx1 < vals.length ? vals[idx1] : NaN;
              if (!Number.isFinite(out)) {
                return makeInvalid(`Index ${idx1 + 1} is out of bounds for [${args[0].name ?? 'vector'}].`);
              }
              return { kind: 'scalar', val: out };
            }
            return evalSpectralNumericFn(args[0], [args[1]], (pts, disc, label, nums, recErr) =>
              lookupY(pts, disc, nums[0], label, recErr)
            );
          }
          case 'ymax': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
              (pts, _disc, label, nums, recErr) => {
                const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                if (!sliced.points.length) {
                  if (recErr) noteReason(`No data points in requested range for "${label}".`);
                  return NaN;
                }
                let best = sliced.points[0].y;
                for (let i = 1; i < sliced.points.length; i++) if (sliced.points[i].y > best) best = sliced.points[i].y;
                return best;
              }
            );
          }
          case 'ymin': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
              (pts, _disc, label, nums, recErr) => {
                const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                if (!sliced.points.length) {
                  if (recErr) noteReason(`No data points in requested range for "${label}".`);
                  return NaN;
                }
                let best = sliced.points[0].y;
                for (let i = 1; i < sliced.points.length; i++) if (sliced.points[i].y < best) best = sliced.points[i].y;
                return best;
              }
            );
          }
          case 'xymax': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
              (pts, _disc, label, nums, recErr) => {
                const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                if (!sliced.points.length) {
                  if (recErr) noteReason(`No data points in requested range for "${label}".`);
                  return NaN;
                }
                return sliced.points.reduce((best, p) => (p.y > best.y ? p : best), sliced.points[0]).x;
              }
            );
          }
          case 'xymin': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
              (pts, _disc, label, nums, recErr) => {
                const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                if (!sliced.points.length) {
                  if (recErr) noteReason(`No data points in requested range for "${label}".`);
                  return NaN;
                }
                return sliced.points.reduce((best, p) => (p.y < best.y ? p : best), sliced.points[0]).x;
              }
            );
          }
          case 'area': {
            const hasBase2 = args.length >= 5;
            const hasBase1 = args.length === 4;
            return evalSpectralNumericFn(
              args[0],
              [
                args[1],
                args[2],
                hasBase1 || hasBase2 ? args[3] : undefined,
                hasBase2 ? args[4] : undefined,
              ],
              (pts, disc, label, nums, recErr) => {
                const x1 = nums[0];
                const x2 = nums[1];
                const b1x = hasBase1 || hasBase2 ? nums[2] : NaN;
                const b2x = hasBase2 ? nums[3] : NaN;
                const sliced = sliceRangeStrict(pts, true, x1, true, x2, label, true);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                const sub = sliced.points;
                if (sub.length < 2) {
                  if (recErr) noteReason(`Insufficient data points between ${x1} and ${x2} in "${label}".`);
                  return NaN;
                }
                if (hasBase2) {
                  if (!Number.isFinite(b1x) || !Number.isFinite(b2x)) {
                    if (recErr) noteReason('Baseline positions must be valid numbers.');
                    return NaN;
                  }
                  if (Math.abs(b2x - b1x) <= 1e-9) {
                    if (recErr) noteReason('Baseline positions must be different.');
                    return NaN;
                  }
                } else if (hasBase1 && !Number.isFinite(b1x)) {
                  if (recErr) noteReason('Baseline position must be a valid number.');
                  return NaN;
                }
                const b1y = hasBase1 || hasBase2 ? lookupY(pts, disc, b1x, label, recErr) : 0;
                const b2y = hasBase2 ? lookupY(pts, disc, b2x, label, recErr) : b1y;
                if ((hasBase1 || hasBase2) && (!Number.isFinite(b1y) || !Number.isFinite(b2y))) {
                  return NaN;
                }
                const baseAt = (x: number) => {
                  if (hasBase2) return b1y + ((x - b1x) / (b2x - b1x)) * (b2y - b1y);
                  if (hasBase1) return b1y;
                  return 0;
                };
                let area = 0;
                for (let i = 1; i < sub.length; i++) {
                  const ya = sub[i - 1].y - baseAt(sub[i - 1].x);
                  const yb = sub[i].y - baseAt(sub[i].x);
                  area += Math.abs(sub[i].x - sub[i - 1].x) * 0.5 * (ya + yb);
                }
                return area;
              }
            );
          }
          case 'height': {
            const hasBase2 = args.length >= 4;
            const hasBase1 = args.length === 3;
            return evalSpectralNumericFn(
              args[0],
              [
                args[1],
                hasBase1 || hasBase2 ? args[2] : undefined,
                hasBase2 ? args[3] : undefined,
              ],
              (pts, disc, label, nums, recErr) => {
                const x = nums[0];
                const b1 = hasBase1 || hasBase2 ? nums[1] : NaN;
                const b2 = hasBase2 ? nums[2] : NaN;
                const y = lookupY(pts, disc, x, label, recErr);
                if (!Number.isFinite(y)) return NaN;
                if (hasBase2) {
                  if (!Number.isFinite(b1) || !Number.isFinite(b2)) {
                    if (recErr) noteReason('Baseline positions must be valid numbers.');
                    return NaN;
                  }
                  if (Math.abs(b2 - b1) <= 1e-9) {
                    if (recErr) noteReason('Baseline positions must be different.');
                    return NaN;
                  }
                  const y1 = lookupY(pts, disc, b1, label, recErr);
                  const y2 = lookupY(pts, disc, b2, label, recErr);
                  if (!Number.isFinite(y1) || !Number.isFinite(y2)) return NaN;
                  const t = (x - b1) / (b2 - b1);
                  return y - (y1 + t * (y2 - y1));
                }
                if (hasBase1) {
                  const y1 = lookupY(pts, disc, b1, label, recErr);
                  return Number.isFinite(y1) ? y - y1 : NaN;
                }
                return y;
              }
            );
          }
          case 'maxht': {
            const hasBase2 = args.length >= 5;
            const hasBase1 = args.length === 4;
            return evalSpectralNumericFn(
              args[0],
              [
                args[1],
                args[2],
                hasBase1 || hasBase2 ? args[3] : undefined,
                hasBase2 ? args[4] : undefined,
              ],
              (pts, disc, label, nums, recErr) => {
                const x1 = nums[0];
                const x2 = nums[1];
                const b1 = hasBase1 || hasBase2 ? nums[2] : NaN;
                const b2 = hasBase2 ? nums[3] : NaN;
                const sliced = sliceRangeStrict(pts, true, x1, true, x2, label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                if (!sliced.points.length) {
                  if (recErr) noteReason(`No data points in requested range for "${label}".`);
                  return NaN;
                }
                const maxPt = sliced.points.reduce((best, p) => (p.y > best.y ? p : best), sliced.points[0]);
                if (hasBase2) {
                  if (!Number.isFinite(b1) || !Number.isFinite(b2)) {
                    if (recErr) noteReason('Baseline positions must be valid numbers.');
                    return NaN;
                  }
                  if (Math.abs(b2 - b1) <= 1e-9) {
                    if (recErr) noteReason('Baseline positions must be different.');
                    return NaN;
                  }
                  const y1 = lookupY(pts, disc, b1, label, recErr);
                  const y2 = lookupY(pts, disc, b2, label, recErr);
                  if (!Number.isFinite(y1) || !Number.isFinite(y2)) return NaN;
                  const t = (maxPt.x - b1) / (b2 - b1);
                  return maxPt.y - (y1 + t * (y2 - y1));
                }
                if (hasBase1) {
                  const y1 = lookupY(pts, disc, b1, label, recErr);
                  return Number.isFinite(y1) ? maxPt.y - y1 : NaN;
                }
                return maxPt.y;
              }
            );
          }
          case 'peakx': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            const hasThresh = args.length >= 4;
            const hasBaseFlag = args.length >= 5;
            return evalSpectralNumericFn(
              args[0],
              [
                hasStart ? args[1] : undefined,
                hasEnd ? args[2] : undefined,
                hasThresh ? args[3] : undefined,
                hasBaseFlag ? args[4] : undefined,
              ],
              (pts, _disc, label, nums, recErr) => {
                const x1 = nums[0];
                const x2 = nums[1];
                const threshold = hasThresh ? nums[2] : -Infinity;
                const findBaseVal = hasBaseFlag ? nums[3] : 0;
                if ((hasThresh && !Number.isFinite(threshold)) || (hasBaseFlag && !Number.isFinite(findBaseVal))) {
                  if (recErr) noteReason('PeakX parameter is invalid.');
                  return NaN;
                }
                const sliced = sliceRangeStrict(pts, hasStart, x1, hasEnd, x2, label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                const sub = sliced.points;
                if (!sub.length) {
                  if (recErr) noteReason(`No data points in requested range for "${label}".`);
                  return NaN;
                }
                const findBase = findBaseVal === 1;
                const filtered = findBase ? sub : sub.filter((p) => p.y >= threshold);
                const pool = filtered.length ? filtered : sub;
                const picked = findBase
                  ? pool.reduce((best, p) => (p.y < best.y ? p : best), pool[0])
                  : pool.reduce((best, p) => (p.y > best.y ? p : best), pool[0]);
                return picked.x;
              }
            );
          }
          case 'xval': {
            const hasStart = args.length >= 3;
            const hasEnd = args.length >= 4;
            const hasRev = args.length >= 5;
            return evalSpectralNumericFn(
              args[0],
              [
                args[1],
                hasStart ? args[2] : undefined,
                hasEnd ? args[3] : undefined,
                hasRev ? args[4] : undefined,
              ],
              (pts, _disc, label, nums, recErr) => {
                const targetY = nums[0];
                const x1 = nums[1];
                const x2 = nums[2];
                const revVal = hasRev ? nums[3] : 0;
                if (!Number.isFinite(targetY) || (hasRev && !Number.isFinite(revVal))) {
                  if (recErr) noteReason('XVal parameter is invalid.');
                  return NaN;
                }
                const sliced = sliceRangeStrict(pts, hasStart, x1, hasEnd, x2, label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                const ordered = revVal === 1 ? [...sliced.points].reverse() : sliced.points;
                for (let i = 0; i < ordered.length - 1; i++) {
                  const a = ordered[i];
                  const b = ordered[i + 1];
                  if ((a.y <= targetY && b.y >= targetY) || (a.y >= targetY && b.y <= targetY)) {
                    const dy = b.y - a.y;
                    if (Math.abs(dy) < 1e-12) return a.x;
                    const t = (targetY - a.y) / dy;
                    return a.x + t * (b.x - a.x);
                  }
                }
                if (recErr) noteReason(`No crossing found at ordinate ${targetY}.`);
                return NaN;
              }
            );
          }
          case 'yshift': {
            const hasWidth = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [args[1], hasWidth ? args[2] : undefined],
              (pts, disc, label, nums, recErr) => {
                const center = nums[0];
                const rawWidth = hasWidth ? nums[1] : 0;
                if (!Number.isFinite(center) || (hasWidth && !Number.isFinite(rawWidth))) {
                  if (recErr) noteReason('YShift parameter is invalid.');
                  return NaN;
                }
                const width = Math.abs(rawWidth);
                if (width <= 0) {
                  return lookupY(pts, disc, center, label, recErr);
                }
                const sliced = sliceRangeStrict(pts, true, center - width / 2, true, center + width / 2, label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                if (!sliced.points.length) {
                  if (recErr) noteReason(`No data points in window around ${center} for "${label}".`);
                  return NaN;
                }
                return sliced.points.reduce((a, p) => a + p.y, 0) / sliced.points.length;
              }
            );
          }
          case 'tcalc': {
            const hasAngle = args.length >= 6;
            return evalSpectralNumericFn(
              args[0],
              [args[1], args[2], args[3], args[4], hasAngle ? args[5] : undefined],
              (_pts, _disc, _label, nums) => {
                const l1 = Math.min(nums[0], nums[1]);
                const l2 = Math.max(nums[0], nums[1]);
                const n = nums[2];
                const fringes = nums[3];
                const angleDeg = hasAngle ? nums[4] : 0;
                if (hasAngle && !Number.isFinite(angleDeg)) return NaN;
                const sinTheta = Math.sin((angleDeg * Math.PI) / 180);
                const rad = n * n - sinTheta * sinTheta;
                if (!Number.isFinite(l1) || !Number.isFinite(l2) || l2 <= l1 || rad <= 0 || fringes <= 0) {
                  return NaN;
                }
                return (fringes * l1 * l2) / (2000 * (l2 - l1) * Math.sqrt(rad));
              }
            );
          }
          case 'ri': {
            const hasAngle = args.length >= 6;
            return evalSpectralNumericFn(
              args[0],
              [args[1], args[2], args[3], args[4], hasAngle ? args[5] : undefined],
              (_pts, _disc, _label, nums) => {
                const l1 = Math.min(nums[0], nums[1]);
                const l2 = Math.max(nums[0], nums[1]);
                const thicknessUm = nums[2];
                const fringes = nums[3];
                const angleDeg = hasAngle ? nums[4] : 0;
                if (hasAngle && !Number.isFinite(angleDeg)) return NaN;
                const sinTheta = Math.sin((angleDeg * Math.PI) / 180);
                if (!Number.isFinite(l1) || !Number.isFinite(l2) || l2 <= l1 || thicknessUm <= 0 || fringes <= 0) {
                  return NaN;
                }
                const term = (fringes * l1 * l2) / (2000 * thicknessUm * (l2 - l1));
                return Math.sqrt(term * term + sinTheta * sinTheta);
              }
            );
          }
          case 'rcoeff': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
              (pts, _disc, label, nums, recErr) => {
                const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                return linearRegression(sliced.points.map((p) => p.x), sliced.points.map((p) => p.y)).r;
              }
            );
          }
          case 'trend': {
            const hasStart = args.length >= 2;
            const hasEnd = args.length >= 3;
            return evalSpectralNumericFn(
              args[0],
              [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
              (pts, _disc, label, nums, recErr) => {
                const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                if (!sliced.ok) {
                  if (recErr) noteReason(sliced.reason);
                  return NaN;
                }
                return linearRegression(sliced.points.map((p) => p.x), sliced.points.map((p) => p.y)).slope;
              }
            );
          }
          case 'correl':
          case 'gradient': {
            if (args[0]?.kind === 'invalid') return args[0];
            if (args[1]?.kind === 'invalid') return args[1];
            const isSpecLike = (v?: EvalValue) =>
              v?.kind === 'spectrum' || v?.kind === 'spectrumVector' || v?.kind === 'string';
            if (isSpecLike(args[0]) && isSpecLike(args[1])) {
              const r0 = resolveSpectrumArg(args[0]);
              const r1 = resolveSpectrumArg(args[1]);
              if (!r0.ok) return makeInvalid(r0.reason);
              if (!r1.ok) return makeInvalid(r1.reason);
              const pairReg = (p0: SpectrumSample[], p1: SpectrumSample[]) => {
                const len = Math.min(p0.length, p1.length);
                const xs: number[] = [];
                const ys: number[] = [];
                for (let i = 0; i < len; i++) {
                  if (Number.isFinite(p0[i].y) && Number.isFinite(p1[i].y)) {
                    xs.push(p0[i].y);
                    ys.push(p1[i].y);
                  }
                }
                const reg = linearRegression(xs, ys);
                return fnName === 'correl' ? reg.r : reg.slope;
              };
              if (r0.spectrumVector && !r1.spectrumVector) {
                return evalSpectralNumericFn(args[0], [], (pts, _d, _l, _n, recErr) => {
                  const out = pairReg(pts, r1.points);
                  if (!Number.isFinite(out) && recErr) noteReason(`${node.name} requires at least 2 aligned numeric pairs.`);
                  return out;
                });
              }
              if (!r0.spectrumVector && r1.spectrumVector) {
                return evalSpectralNumericFn(args[1], [], (pts, _d, _l, _n, recErr) => {
                  const out = pairReg(r0.points, pts);
                  if (!Number.isFinite(out) && recErr) noteReason(`${node.name} requires at least 2 aligned numeric pairs.`);
                  return out;
                });
              }
              const out = pairReg(r0.points, r1.points);
              if (!Number.isFinite(out)) {
                return makeInvalid(`${node.name} requires at least 2 aligned numeric pairs.`);
              }
              return { kind: 'scalar', val: out };
            }
            const a1 = getAlignedVector(args[0]);
            const a2 = getAlignedVector(args[1]);
            let xs: number[] = [];
            let ys: number[] = [];
            if (a1 && a2) {
              if (a1.scope === 'spectrum' && a2.scope === 'spectrum') {
                const len = Math.min(a1.values.length, a2.values.length);
                for (let i = 0; i < len; i++) {
                  if (Number.isFinite(a1.values[i]) && Number.isFinite(a2.values[i])) {
                    xs.push(a1.values[i]);
                    ys.push(a2.values[i]);
                  }
                }
              } else {
                const aligned = alignTwoVectors(a1, a2);
                if (!aligned.ok) {
                  return makeInvalid(aligned.reason);
                }
                for (let i = 0; i < aligned.keys.length; i++) {
                  if (Number.isFinite(aligned.aVals[i]) && Number.isFinite(aligned.bVals[i])) {
                    xs.push(aligned.aVals[i]);
                    ys.push(aligned.bVals[i]);
                  }
                }
              }
            } else {
              xs = toFiniteVector(args[0]);
              ys = toFiniteVector(args[1]);
            }
            const reg = linearRegression(xs, ys);
            const out = fnName === 'correl' ? reg.r : reg.slope;
            if (!Number.isFinite(out)) {
              return makeInvalid(`${node.name} requires at least 2 aligned numeric pairs.`);
            }
            return { kind: 'scalar', val: out };
          }
          case 'index': {
            if (args[0]?.kind === 'invalid') return args[0];
            if (args[1]?.kind === 'invalid') return args[1];
            if (args[0]?.kind === 'spectrum' || args[0]?.kind === 'spectrumVector' || args[0]?.kind === 'string') {
              return evalSpectralNumericFn(args[0], [args[1]], (pts, _disc, label, nums, recErr) => {
                if (!Number.isFinite(nums[0])) {
                  if (recErr) noteReason('Index position must be a valid number.');
                  return NaN;
                }
                const i1 = Math.round(nums[0]) - 1;
                const out = i1 >= 0 && i1 < pts.length ? pts[i1].y : NaN;
                if (!Number.isFinite(out) && recErr) {
                  noteReason(`Index ${i1 + 1} is out of bounds for "${label}".`);
                }
                return out;
              });
            }
            const aligned = getAlignedVector(args[0]);
            const vec = aligned ? aligned.values : toFiniteVector(args[0]);
            const i1 = Math.round(numArg(1)) - 1;
            const out = i1 >= 0 && i1 < vec.length ? vec[i1] : NaN;
            if (!Number.isFinite(out)) return makeInvalid(`Index ${i1 + 1} has no valid numeric value.`);
            return { kind: 'scalar', val: out };
          }
          case 'metad': {
            if (args[0]?.kind === 'invalid') return args[0];
            const rawKey = args[1]?.kind === 'string' ? args[1].val.trim() : '';
            const key = rawKey.toLowerCase();
            const isRefLiteral = args[0]?.kind === 'string';
            return evalSpectralNumericFn(args[0], [], (pts, _disc, label, _nums, recErr) => {
              if (!key) {
                if (recErr) noteReason('MetaD requires a metadata field name.');
                return NaN;
              }
              // Geometric/data properties always derive directly from the referenced spectrum's own points
              if (key === 'npts') return pts.length;
              if (key === 'start') return pts.length > 0 ? pts[0].x : NaN;
              if (key === 'end') return pts.length > 0 ? pts[pts.length - 1].x : NaN;
              if (key === 'interval') return pts.length >= 2 ? Math.abs(pts[1].x - pts[0].x) : NaN;

              // Acquisition metadata (e.g. Slit, Speed) must come from the referenced spectrum itself, never borrowed from main method
              const varMeta = metadataByVarLookup.get(label.toLowerCase());
              if (varMeta) {
                if (key in varMeta && Number.isFinite(varMeta[key])) return varMeta[key];
                if (recErr) {
                  const fieldLabel = key === 'slit' ? 'Slit width' : key === 'speed' ? 'Scan speed' : `Metadata "${rawKey}"`;
                  noteReason(`${fieldLabel} is unavailable for reference spectrum "${label}".`);
                }
                return NaN;
              }
              if (isRefLiteral) {
                if (recErr) {
                  const fieldLabel = key === 'slit' ? 'Slit width' : key === 'speed' ? 'Scan speed' : `Metadata "${rawKey}"`;
                  noteReason(`${fieldLabel} is unavailable for reference spectrum "${label}".`);
                }
                return NaN;
              }
              if (ctx.metadata && key in ctx.metadata && Number.isFinite(ctx.metadata[key])) {
                return ctx.metadata[key];
              }
              if (recErr) noteReason(`Metadata "${rawKey}" is unavailable for "${label}".`);
              return NaN;
            });
          }
          case 'mean': {
            if (args[0]?.kind === 'invalid') return args[0];
            if (args[0]?.kind === 'spectrum' || args[0]?.kind === 'spectrumVector' || args[0]?.kind === 'string') {
              const hasStart = args.length >= 2;
              const hasEnd = args.length >= 3;
              return evalSpectralNumericFn(
                args[0],
                [hasStart ? args[1] : undefined, hasEnd ? args[2] : undefined],
                (pts, _disc, label, nums, recErr) => {
                  const sliced = sliceRangeStrict(pts, hasStart, nums[0], hasEnd, nums[1], label);
                  if (!sliced.ok) {
                    if (recErr) noteReason(sliced.reason);
                    return NaN;
                  }
                  if (!sliced.points.length) {
                    if (recErr) noteReason(`No data points in requested range for "${label}".`);
                    return NaN;
                  }
                  return sliced.points.reduce((a, p) => a + p.y, 0) / sliced.points.length;
                }
              );
            }
            const vec = toFiniteVector(args[0]);
            if (!vec.length) {
              return makeInvalid('Mean requires at least 1 valid numeric value.');
            }
            return { kind: 'scalar', val: vec.reduce((a, b) => a + b, 0) / vec.length };
          }
          case 'sd': {
            if (args[0]?.kind === 'invalid') return args[0];
            if (args[0]?.kind === 'spectrum' || args[0]?.kind === 'spectrumVector' || args[0]?.kind === 'string') {
              return evalSpectralNumericFn(args[0], [], (pts, _disc, _label, _nums, recErr) => {
                const ys = pts.map((p) => p.y).filter(Number.isFinite);
                if (ys.length < 2) {
                  if (recErr) noteReason('SD requires at least 2 valid numeric values.');
                  return NaN;
                }
                const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
                const variance = ys.reduce((a, b) => a + (b - mean) ** 2, 0) / (ys.length - 1);
                return Math.sqrt(variance);
              });
            }
            const vec = toFiniteVector(args[0]);
            if (vec.length < 2) {
              return makeInvalid('SD requires at least 2 valid numeric values.');
            }
            const mean = vec.reduce((a, b) => a + b, 0) / vec.length;
            const variance = vec.reduce((a, b) => a + (b - mean) ** 2, 0) / (vec.length - 1);
            return { kind: 'scalar', val: Math.sqrt(variance) };
          }
          case 'rms': {
            if (args[0]?.kind === 'invalid') return args[0];
            if (args[0]?.kind === 'spectrum' || args[0]?.kind === 'spectrumVector' || args[0]?.kind === 'string') {
              return evalSpectralNumericFn(args[0], [], (pts, _disc, _label, _nums, recErr) => {
                const ys = pts.map((p) => p.y).filter(Number.isFinite);
                if (!ys.length) {
                  if (recErr) noteReason('RMS requires at least 1 valid numeric value.');
                  return NaN;
                }
                return Math.sqrt(ys.reduce((a, b) => a + b * b, 0) / ys.length);
              });
            }
            const vec = toFiniteVector(args[0]);
            if (!vec.length) {
              return makeInvalid('RMS requires at least 1 valid numeric value.');
            }
            return { kind: 'scalar', val: Math.sqrt(vec.reduce((a, b) => a + b * b, 0) / vec.length) };
          }
          case 'npts':
            return evalSpectralNumericFn(args[0], [], (pts) => pts.length);
          case 'start':
            return evalSpectralNumericFn(args[0], [], (pts) => pts[0]?.x ?? NaN);
          case 'end':
            return evalSpectralNumericFn(args[0], [], (pts) => pts[pts.length - 1]?.x ?? NaN);
          case 'interval':
            return evalSpectralNumericFn(args[0], [], (pts) =>
              pts.length >= 2 ? Math.abs(pts[1].x - pts[0].x) : NaN
            );
          case 'pi': return { kind: 'scalar', val: Math.PI };
          case 'exp': return liftUnaryMath(args[0], Math.exp);
          case 'log':
            if (args.length >= 2) {
              return liftBinaryElementwise(args[0], args[1], (a, b, recErr) => {
                if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0 || b === 1) {
                  if (recErr !== false) noteReason('Logarithm requires positive arguments and base ≠ 1.');
                  return NaN;
                }
                return Math.log(a) / Math.log(b);
              });
            }
            return liftUnaryMath(args[0], (x) => (x > 0 ? Math.log10(x) : NaN), 'Logarithm requires a positive argument.');
          case 'ln':
            return liftUnaryMath(args[0], (x) => (x > 0 ? Math.log(x) : NaN), 'Natural logarithm requires a positive argument.');
          case 'sqr': return liftUnaryMath(args[0], (x) => x * x);
          case 'sqrt':
            return liftUnaryMath(args[0], (x) => (x >= 0 ? Math.sqrt(x) : NaN), 'Square root requires a non-negative argument.');
          case 'sin': return liftUnaryMath(args[0], Math.sin);
          case 'sinh': return liftUnaryMath(args[0], Math.sinh);
          case 'asin':
            return liftUnaryMath(args[0], Math.asin, 'Asin argument must be within [-1, 1].');
          case 'asinh': return liftUnaryMath(args[0], Math.asinh);
          case 'cos': return liftUnaryMath(args[0], Math.cos);
          case 'cosh': return liftUnaryMath(args[0], Math.cosh);
          case 'acos':
            return liftUnaryMath(args[0], Math.acos, 'Acos argument must be within [-1, 1].');
          case 'acosh':
            return liftUnaryMath(args[0], Math.acosh, 'Acosh argument must be ≥ 1.');
          case 'tan': return liftUnaryMath(args[0], Math.tan);
          case 'tanh': return liftUnaryMath(args[0], Math.tanh);
          case 'atan': return liftUnaryMath(args[0], Math.atan);
          case 'atanh':
            return liftUnaryMath(args[0], Math.atanh, 'Atanh argument must be within (-1, 1).');
          case 'atan2':
            return liftBinaryElementwise(args[0], args[1], (a, b) =>
              Number.isFinite(a) && Number.isFinite(b) ? Math.atan2(a, b) : NaN
            );
          case 'max':
          case 'min': {
            if (!args.length) return makeInvalid();
            let acc: EvalValue = args[0];
            for (let i = 1; i < args.length; i++) {
              acc = liftBinaryElementwise(acc, args[i], (a, b) =>
                Number.isFinite(a) && Number.isFinite(b)
                  ? fnName === 'max'
                    ? Math.max(a, b)
                    : Math.min(a, b)
                  : NaN
              );
            }
            return acc;
          }
          default:
            return makeInvalid(`Unsupported function "${node.name}".`);
        }
      }
    }
  };

  try {
    const out = evalNode(ast);
    if (out.kind === 'scalar') {
      if (Number.isFinite(out.val)) {
        return { value: out.val, resultType: 'Scalar', rowApplicable: true };
      }
      return {
        value: null,
        resultType: 'Invalid',
        rowApplicable: true,
        reason: firstReason ?? 'Expression evaluated to an invalid numeric result.',
      };
    }
    if (out.kind === 'numericVector') {
      if (!out.rowApplicable) {
        return {
          value: null,
          vector: out.vector,
          resultType: 'NumericVector',
          rowApplicable: false,
          reason: `Not applicable to this row (scoped to ${out.vector.scope}).`,
        };
      }
      if (Number.isFinite(out.val)) {
        return {
          value: out.val,
          vector: out.vector,
          resultType: 'NumericVector',
          rowApplicable: true,
        };
      }
      return {
        value: null,
        vector: out.vector,
        resultType: 'NumericVector',
        rowApplicable: true,
        reason: firstReason ?? 'Expression evaluated to an invalid numeric result.',
      };
    }
    if (out.kind === 'invalid') {
      return {
        value: null,
        resultType: 'Invalid',
        reason: out.reason ?? firstReason ?? 'Expression evaluated to an invalid numeric result.',
      };
    }
    return {
      value: null,
      resultType: 'Invalid',
      reason: firstReason ?? 'Expression did not evaluate to a numeric result.',
    };
  } catch {
    return { value: null, resultType: 'Invalid', reason: 'Expression evaluation failed.' };
  }
}

export function evaluateEquationPreview(
  expression: string,
  ctx: SampleEvaluationContext
): number | null {
  return evaluateEquationDetailed(expression, ctx).value;
}

// ── Conditional Formatting & Semantic Tone Resolution ────────────────────────

export function normalizeConditionTone(raw?: string): ConditionFillTone {
  if (!raw) return '';
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'positive' || trimmed === '#e7f5ee' || trimmed === '#1b352a') return 'positive';
  if (trimmed === 'information' || trimmed === '#e8f1fa' || trimmed === '#1d2f45') return 'information';
  if (trimmed === 'caution' || trimmed === '#fdf3e3' || trimmed === '#3d2e16') return 'caution';
  if (trimmed === 'negative' || trimmed === '#fdecec' || trimmed === '#3f2223') return 'negative';
  if (trimmed === 'neutral' || trimmed === '#eef1f6' || trimmed === '#2b303a') return 'neutral';
  return '';
}

export interface EvaluatedConditionFormat {
  matched: boolean;
  active: boolean;
  displayText: string;
  fillTone: ConditionFillTone;
  applyToRow: boolean;
}

export function evaluateConditionRule(
  condition: EquationCondition,
  formattedValue: string,
  variableValues: Record<string, number>
): EvaluatedConditionFormat {
  const lhsKey = condition.condition.trim();
  const v1Raw = condition.value1.trim();
  if (!lhsKey || !v1Raw) {
    return { matched: false, active: false, displayText: formattedValue, fillTone: '', applyToRow: false };
  }

  const resolveOperand = (raw: string): number => {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && raw !== '') return asNum;
    const found = Object.entries(variableValues).find(([k]) => k.toLowerCase() === raw.toLowerCase());
    return found ? found[1] : NaN;
  };

  const lhs = resolveOperand(lhsKey);
  const v1 = resolveOperand(v1Raw);
  const v2 = resolveOperand(condition.value2.trim());
  const needsV2 = condition.operator === 'Between' || condition.operator === 'NotBetween';
  if (!Number.isFinite(lhs) || !Number.isFinite(v1) || (needsV2 && !Number.isFinite(v2))) {
    return { matched: false, active: false, displayText: formattedValue, fillTone: '', applyToRow: false };
  }

  let matched = false;
  switch (condition.operator) {
    case '<>': matched = Math.abs(lhs - v1) > 1e-9; break;
    case '<=': matched = lhs <= v1; break;
    case '>=': matched = lhs >= v1; break;
    case '<': matched = lhs < v1; break;
    case '>': matched = lhs > v1; break;
    case '=': matched = Math.abs(lhs - v1) <= 1e-9; break;
    case 'Between':
      matched = Number.isFinite(v2) && lhs >= Math.min(v1, v2) && lhs <= Math.max(v1, v2);
      break;
    case 'NotBetween':
      matched = Number.isFinite(v2) && (lhs < Math.min(v1, v2) || lhs > Math.max(v1, v2));
      break;
  }

  const action: ConditionAction = matched ? condition.trueAction : condition.falseAction;
  if (action.actionType === 'None') {
    return { matched, active: false, displayText: formattedValue, fillTone: '', applyToRow: false };
  }

  let displayText = formattedValue;
  if (action.actionType === 'ReplaceWithText') {
    displayText = action.extra || formattedValue;
  } else if (action.actionType === 'AddText') {
    displayText = action.extra ? `${formattedValue} ${action.extra}` : formattedValue;
  }

  return {
    matched,
    active: true,
    displayText,
    fillTone: normalizeConditionTone(action.fillColor),
    applyToRow: action.applyToRow,
  };
}
