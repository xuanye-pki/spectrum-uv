import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  List,
  ListItemButton,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crosshair,
  FolderSearch,
  HelpCircle,
  Maximize2,
  Star,
  Unlink,
  X,
} from 'lucide-react';
import type { MethodRecord } from '@/schemas/methodSchema';
import type {
  ConditionAction,
  ConditionActionType,
  ConditionFillTone,
  ConditionOperator,
  DecimalFormat,
  EquationStep,
  FavoriteEquation,
  ProcessChainKey,
} from '@/schemas/processingSchema';
import { colors, typography } from '@/theme/designTokens';
import { makeEquationVarDraftKey, useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  ABSCISSA_SHORT_UNIT,
  analyzeEquationTargetTable,
  buildEquationVariables,
  formatDecimalNumber,
  validateEquationVariableName,
  type StepChainContext,
} from '@/utils/processingChain';
import {
  bracketEdit,
  EQUATION_FUNCTIONS,
  EQUATION_OPERATORS,
  extractReferencedSpectrumNames,
  getActiveFunctionHint,
  getEquationCompletions,
  normalizeConditionTone,
  sampleCoordinate,
  validateEquationSyntax,
  type TextRange,
} from '@/utils/equationEngine';
import { computeEquationPreviewRows } from '@/utils/spectrumEngine';
import { FormField, FormInput, FormSegmented, FormSelect } from '@/components/form';
import { ReferenceSpectrumDialog } from './ReferenceSpectrumDialog';
import { resolveConditionAccent, resolveConditionSurface } from './ProcessingPreviewPane';

interface EquationEditorProps {
  method: MethodRecord;
  chain: ProcessChainKey;
  step: EquationStep;
  stepIndex: number;
  ctx: StepChainContext;
  readOnly: boolean;
}

const CONDITION_OPERATORS: Array<{ value: ConditionOperator; label: string }> = [
  { value: '<>', label: '<> (Not equal)' },
  { value: '<=', label: '<= (Less or equal)' },
  { value: '>=', label: '>= (Greater or equal)' },
  { value: '<', label: '< (Less than)' },
  { value: '>', label: '> (Greater than)' },
  { value: '=', label: '= (Equal)' },
  { value: 'Between', label: 'Between' },
  { value: 'NotBetween', label: 'Not Between' },
];

const ACTION_TYPE_OPTIONS: Array<{ value: ConditionActionType; label: string }> = [
  { value: 'None', label: 'No formatting' },
  { value: 'ReplaceWithText', label: 'Replace result with text' },
  { value: 'AddText', label: 'Add text to result' },
  { value: 'StyleChangeOnly', label: 'Style change only' },
];

const TEXT_SWATCHES = [
  { label: 'Default', value: colors.light.onSurface },
  { label: 'Teal', value: colors.series.teal },
  { label: 'Blue', value: colors.series.blue },
  { label: 'Amber', value: colors.series.amber },
  { label: 'Rose', value: colors.series.rose },
  { label: 'Violet', value: colors.series.violet },
];

const FILL_TONE_SWATCHES: Array<{ label: string; tone: ConditionFillTone }> = [
  { label: 'None', tone: '' },
  { label: 'Pass', tone: 'positive' },
  { label: 'Info', tone: 'information' },
  { label: 'Caution', tone: 'caution' },
  { label: 'Fail', tone: 'negative' },
  { label: 'Neutral', tone: 'neutral' },
];

const SIG_FIG_OPTIONS = Array.from({ length: 9 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
const DEC_PLACE_OPTIONS = Array.from({ length: 10 }, (_, i) => ({ value: i, label: String(i) }));
const QUICK_OPERATORS = ['+', '-', '*', '/', '^', '(', ')'];

interface ConditionOperandFieldProps {
  id: string;
  label: string;
  value: string;
  options: string[];
  placeholder?: string;
  disabled: boolean;
  error?: string | false;
  onChange: (value: string) => void;
}

function ConditionOperandField({
  id,
  label,
  value,
  options,
  placeholder,
  disabled,
  error,
  onChange,
}: ConditionOperandFieldProps) {
  return (
    <FormField label={label} htmlFor={id} disabled={disabled} error={error}>
      <Autocomplete
        id={id}
        freeSolo
        size="small"
        disabled={disabled}
        value={value}
        options={options}
        onChange={(_, v) => onChange(typeof v === 'string' ? v : '')}
        onInputChange={(_, v, reason) => {
          if (reason === 'input') onChange(v);
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            error={Boolean(error)}
            placeholder={placeholder}
            sx={{ '& .MuiOutlinedInput-root': { height: 'var(--wb-control)', py: '0 !important' } }}
          />
        )}
      />
    </FormField>
  );
}

export function EquationEditor({
  method,
  chain,
  step,
  stepIndex,
  ctx,
  readOnly,
}: EquationEditorProps) {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const favoriteEquations = useWorkbenchStore((s) => s.favoriteEquations);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const saveFavoriteEquation = useWorkbenchStore((s) => s.saveFavoriteEquation);
  const equationSubTabRequest = useWorkbenchStore((s) => s.equationSubTabRequest);
  const draftKey = makeEquationVarDraftKey(method.id, chain, step.id);
  const activeStoreDraft = useWorkbenchStore((s) => s.equationVarDrafts[draftKey] ?? null);
  const setEquationVarDraft = useWorkbenchStore((s) => s.setEquationVarDraft);
  const clearEquationVarDraft = useWorkbenchStore((s) => s.clearEquationVarDraft);
  const flushEquationVarDraft = useWorkbenchStore((s) => s.flushEquationVarDraft);
  const notify = useWorkbenchStore((s) => s.notify);

  const [activeTab, setActiveTab] = useState<'formula' | 'column' | 'conditional'>('formula');
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioRightTab, setStudioRightTab] = useState<'column' | 'conditional' | 'preview'>('column');
  const [tokenTab, setTokenTab] = useState<'variables' | 'functions' | 'operators'>('variables');
  const [inlineCatalogOpen, setInlineCatalogOpen] = useState(false);
  const [variableSearch, setVariableSearch] = useState('');
  const [functionSearch, setFunctionSearch] = useState('');
  const [refDialogOpen, setRefDialogOpen] = useState(false);
  const [renameNotice, setRenameNotice] = useState('');

  const p = step.params;
  const formulaLocked = readOnly || Boolean(p.favoriteId);
  const varOriginRef = useRef(p.variableName);

  const displayedVarName = activeStoreDraft ? activeStoreDraft.draft : p.variableName;
  const displayedVarError = useMemo(
    () =>
      activeStoreDraft
        ? validateEquationVariableName(method, step.id, activeStoreDraft.draft) ?? activeStoreDraft.error
        : validateEquationVariableName(method, step.id, p.variableName),
    [activeStoreDraft, method, step.id, p.variableName]
  );

  const [yvalOpen, setYvalOpen] = useState(false);
  const [yvalCoord, setYvalCoord] = useState('');
  const [yvalTarget, setYvalTarget] = useState('All');
  const [yvalError, setYvalError] = useState<string | null>(null);

  const inlineTextareaRef = useRef<HTMLTextAreaElement>(null);
  const studioTextareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const [range, setRange] = useState<TextRange>({ start: 0, end: 0 });
  const [completing, setCompleting] = useState(false);
  const [choiceIdx, setChoiceIdx] = useState(0);
  const listboxId = useId();

  const activeTextarea = studioOpen ? studioTextareaRef : inlineTextareaRef;

  useEffect(() => {
    if (!activeStoreDraft) {
      varOriginRef.current = p.variableName;
    }
  }, [step.id, p.variableName, activeStoreDraft]);

  useEffect(() => {
    if (equationSubTabRequest && equationSubTabRequest.stepId === step.id) {
      setActiveTab(equationSubTabRequest.tab);
      if (studioOpen && equationSubTabRequest.tab !== 'formula') {
        setStudioRightTab(equationSubTabRequest.tab);
      }
    }
  }, [equationSubTabRequest, step.id, studioOpen]);

  const variables = useMemo(
    () => buildEquationVariables(method, chain, stepIndex),
    [method, chain, stepIndex]
  );

  const completions = useMemo(
    () => (!formulaLocked && completing ? getEquationCompletions(p.content, range, variables) : []),
    [formulaLocked, completing, p.content, range, variables]
  );
  const clampedChoice = Math.min(choiceIdx, Math.max(0, completions.length - 1));
  const activeHint = useMemo(() => getActiveFunctionHint(p.content, range.start), [p.content, range.start]);
  const diagnostics = useMemo(() => {
    const syntax = validateEquationSyntax(p.content, variables, {
      refBindings: p.spectra,
      referenceSpectra,
    });
    if (syntax.length === 0 && p.content.trim()) {
      const targetAnalysis = analyzeEquationTargetTable(p.content, variables);
      if (targetAnalysis.conflictReason) {
        return [{ message: targetAnalysis.conflictReason, start: 0, length: p.content.length }];
      }
    }
    return syntax;
  }, [p.content, variables, p.spectra, referenceSpectra]);

  const numericVarNames = useMemo(() => {
    const names = variables
      .filter((v) => v.available && v.kind === 'Number')
      .map((v) => v.name);
    if (p.variableName.trim() && !names.includes(p.variableName.trim())) {
      names.unshift(p.variableName.trim());
    }
    return names;
  }, [variables, p.variableName]);

  const previewRows = useMemo(
    () => (studioOpen ? computeEquationPreviewRows(method, chain, { referenceSpectra }) : []),
    [studioOpen, method, chain, referenceSpectra]
  );

  useLayoutEffect(() => {
    if (pendingCaretRef.current === null) return;
    const el = activeTextarea.current;
    if (el) {
      el.focus();
      el.setSelectionRange(pendingCaretRef.current, pendingCaretRef.current);
    }
    pendingCaretRef.current = null;
  });

  const updateEquation = (mutator: (eq: EquationStep) => void, recordUndo = true) => {
    mutateActiveMethod(
      (m) => {
        const target = m[chain].find((s) => s.id === step.id);
        if (target && target.type === 'Equation') {
          mutator(target);
        }
      },
      { recordUndo }
    );
  };

  const commitVariableRename = () => {
    const res = flushEquationVarDraft({ methodId: method.id, chain, stepId: step.id });
    if (res.ok) {
      setRenameNotice(res.renamedCount > 0 ? `Updated ${res.renamedCount} reference(s)` : '');
    }
  };

  const applyFavorite = (fav: FavoriteEquation) => {
    updateEquation((eq) => {
      eq.name = fav.name;
      eq.params.favoriteId = fav.id;
      eq.params.name = fav.name;
      eq.params.variableName = fav.variableName;
      eq.params.content = fav.content;
      eq.params.spectra = [];
      eq.params.equationResult = {
        ...fav.equationResult,
        decimalSetting: { ...fav.equationResult.decimalSetting },
      };
      eq.params.condition = {
        ...fav.condition,
        trueAction: { ...fav.condition.trueAction },
        falseAction: { ...fav.condition.falseAction },
      };
    });
    notify(`Loaded favorite template "${fav.name}" (click Detach to customize)`, 'info');
  };

  const detachFavorite = () => {
    updateEquation((eq) => {
      eq.params.favoriteId = null;
    });
    notify('Detached from favorite template for custom editing', 'info');
  };

  const getCurrentRange = (): TextRange => {
    const el = activeTextarea.current;
    return {
      start: el?.selectionStart ?? range.start,
      end: el?.selectionEnd ?? range.end,
    };
  };

  const pruneUnusedBindings = (
    content: string,
    spectra: EquationStep['params']['spectra']
  ): EquationStep['params']['spectra'] => {
    if (spectra.length === 0) return spectra;
    const used = extractReferencedSpectrumNames(content);
    if (!used) return spectra;
    return spectra.filter((b) => used.has(b.name.trim().toLowerCase()));
  };

  const replaceExpressionRange = (next: { start: number; end: number; text: string; caret?: number }) => {
    if (formulaLocked) return;
    const caret = next.caret ?? next.start + next.text.length;
    pendingCaretRef.current = caret;
    setRange({ start: caret, end: caret });
    setCompleting(false);
    updateEquation((eq) => {
      const updated =
        eq.params.content.slice(0, next.start) + next.text + eq.params.content.slice(next.end);
      eq.params.content = updated;
      eq.params.spectra = pruneUnusedBindings(updated, eq.params.spectra);
    });
  };

  const insertToken = (text: string, caretOffsetFromEnd = 0) => {
    const cur = getCurrentRange();
    replaceExpressionRange({
      ...cur,
      text,
      caret: cur.start + text.length - caretOffsetFromEnd,
    });
  };

  const handleOperatorClick = (token: string) => {
    const cur = getCurrentRange();
    const pair = bracketEdit(token, p.content, cur);
    if (pair) {
      replaceExpressionRange(pair);
    } else {
      const spaced = ['And', 'Or', 'Not'].includes(token) ? ` ${token} ` : token;
      insertToken(spaced);
    }
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (formulaLocked || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (completions.length > 0) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setChoiceIdx((clampedChoice + completions.length + (event.key === 'ArrowDown' ? 1 : -1)) % completions.length);
        return;
      }
      if (event.key === 'Tab' || event.key === 'Enter') {
        event.preventDefault();
        replaceExpressionRange(completions[clampedChoice]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setCompleting(false);
        return;
      }
    }
    const pair = bracketEdit(event.key, p.content, getCurrentRange());
    if (pair) {
      event.preventDefault();
      replaceExpressionRange(pair);
      if (event.key === '[' && pair.text === '[]') {
        setChoiceIdx(0);
        setCompleting(true);
      }
    }
  };

  const handleInsertYval = () => {
    const interval =
      method.methodType === 'Scan' || method.methodType === 'ScanningQuant'
        ? method.dataCollection.interval
        : undefined;
    const res = sampleCoordinate(yvalCoord, {
      start: ctx.xRange[0],
      end: ctx.xRange[1],
      interval: ctx.xUnit === 'nm' && !ctx.isDiscrete ? interval : undefined,
    });
    if (!res.ok) {
      setYvalError(res.message);
      return;
    }
    insertToken(`Yval([${yvalTarget}], ${res.value})`);
    setYvalCoord('');
    setYvalError(null);
    setYvalOpen(false);
  };

  const handleCheckSyntax = () => {
    if (!p.content.trim()) {
      notify('Enter a formula expression to validate', 'warning');
      return;
    }
    if (diagnostics.length === 0) {
      notify('Equation syntax is valid', 'success');
    } else {
      notify(diagnostics[0].message, 'error');
    }
  };

  const handleSaveFavorite = () => {
    const saved = saveFavoriteEquation({
      name: p.name,
      variableName: p.variableName,
      content: p.content,
      equationResult: p.equationResult,
      condition: p.condition,
    });
    if (saved) {
      updateEquation((eq) => {
        eq.params.favoriteId = saved.id;
      });
    }
  };

  const varQuery = variableSearch.trim().toLowerCase();
  const fnQuery = functionSearch.trim().toLowerCase();
  const filteredVariables = useMemo(
    () =>
      variables.filter(
        (v) =>
          !varQuery ||
          v.name.toLowerCase().includes(varQuery) ||
          v.group.toLowerCase().includes(varQuery) ||
          v.description.toLowerCase().includes(varQuery)
      ),
    [variables, varQuery]
  );
  const filteredFunctions = useMemo(
    () =>
      EQUATION_FUNCTIONS.filter(
        (fn) =>
          !fnQuery ||
          fn.name.toLowerCase().includes(fnQuery) ||
          fn.category.toLowerCase().includes(fnQuery) ||
          fn.description.toLowerCase().includes(fnQuery)
      ),
    [fnQuery]
  );

  const firstDiag = diagnostics[0];
  const xShort = ABSCISSA_SHORT_UNIT[ctx.xUnit];

  const renderIdentityFields = (idPrefix: string) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr',
          '@container (min-width: 440px)': {
            gridTemplateColumns: '1fr 1fr',
          },
          gap: 1,
        }}
      >
        <FormField label="Equation Name" htmlFor={`${idPrefix}proc-${step.id}-name`} required disabled={readOnly}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <Autocomplete
              id={`${idPrefix}proc-${step.id}-name`}
              freeSolo
              size="small"
              disabled={readOnly}
              sx={{ flex: 1, minWidth: 0 }}
              value={p.name}
              options={favoriteEquations.map((f) => f.name)}
              onChange={(_, val) => {
                const str = typeof val === 'string' ? val : '';
                const fav = favoriteEquations.find((f) => f.name === str);
                if (fav) {
                  applyFavorite(fav);
                } else {
                  updateEquation((eq) => {
                    eq.name = str || eq.params.variableName || 'Equation';
                    eq.params.name = str;
                    eq.params.favoriteId = null;
                  });
                }
              }}
              onInputChange={(_, val, reason) => {
                if (reason === 'input') {
                  updateEquation((eq) => {
                    eq.name = val || eq.params.variableName || 'Equation';
                    eq.params.name = val;
                    eq.params.favoriteId = null;
                  }, false);
                }
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  placeholder="e.g., Purity_Ratio"
                  sx={{ '& .MuiOutlinedInput-root': { height: 'var(--wb-control)', py: '0 !important' } }}
                />
              )}
            />
            <Tooltip title={p.favoriteId ? 'Detach from favorite template' : 'Save to Favorites'}>
              <span>
                <IconButton
                  size="small"
                  aria-label={p.favoriteId ? 'Detach from favorite template' : 'Save equation to favorites'}
                  disabled={readOnly || (!p.favoriteId && (!p.name.trim() || !p.content.trim()))}
                  onClick={p.favoriteId ? detachFavorite : handleSaveFavorite}
                  sx={{
                    width: 'var(--wb-control)',
                    height: 'var(--wb-control)',
                    border: '1px solid var(--wb-rule-strong)',
                    borderRadius: 'var(--wb-radius)',
                    color: p.favoriteId ? 'var(--wb-accent)' : 'var(--wb-muted)',
                  }}
                >
                  {p.favoriteId ? <Unlink size={14} /> : <Star size={14} />}
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </FormField>

        <FormInput
          id={`${idPrefix}proc-${step.id}-variableName`}
          label="Variable Name"
          required
          mono
          disabled={formulaLocked}
          value={displayedVarName}
          error={displayedVarError ?? false}
          hint={!displayedVarError && renameNotice ? renameNotice : undefined}
          onFocus={() => {
            if (!activeStoreDraft) {
              varOriginRef.current = p.variableName;
            }
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            const err = validateEquationVariableName(method, step.id, nextVal);
            setRenameNotice('');
            if (nextVal === p.variableName && !err) {
              clearEquationVarDraft(method.id, chain, step.id);
            } else {
              setEquationVarDraft({
                methodId: method.id,
                chain,
                stepId: step.id,
                draft: nextVal,
                origin: varOriginRef.current || p.variableName,
                error: err,
              });
            }
          }}
          onBlur={commitVariableRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              // Blur delegates commit cleanly to onBlur so Enter always records a single Undo entry
              (e.currentTarget as HTMLInputElement).blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              clearEquationVarDraft(method.id, chain, step.id);
              setRenameNotice('');
            }
          }}
        />
      </Box>

      {p.favoriteId && !readOnly && (
        <Stack
          direction="row"
          spacing={1}
          sx={{
            px: 1,
            py: 0.4,
            borderRadius: 'var(--wb-radius)',
            bgcolor: 'var(--wb-subtle)',
            border: '1px solid var(--wb-rule)',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography variant="caption" color="text.secondary">
            Linked to favorite template (formula read-only)
          </Typography>
          <Button size="small" variant="text" onClick={detachFavorite} sx={{ minHeight: 20, py: 0, fontSize: typography.labelSm.fontSize }}>
            Detach to customize
          </Button>
        </Stack>
      )}
    </Box>
  );

  const renderFormulaEditorCore = (
    rows: number,
    refObj: React.RefObject<HTMLTextAreaElement | null>,
    idPrefix: string,
    isStudioMode: boolean
  ) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
        <Button
          size="small"
          variant={yvalOpen ? 'contained' : 'outlined'}
          color={yvalOpen ? 'primary' : 'inherit'}
          disabled={formulaLocked}
          startIcon={<Crosshair size={13} />}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setYvalOpen((v) => !v);
            setYvalError(null);
          }}
        >
          YVal…
        </Button>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={formulaLocked}
          startIcon={<FolderSearch size={13} />}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setRefDialogOpen(true)}
        >
          Spectrum
        </Button>

        <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

        {QUICK_OPERATORS.map((tok) => (
          <Button
            key={tok}
            size="small"
            variant="outlined"
            color="inherit"
            disabled={formulaLocked}
            aria-label={`Insert ${tok}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleOperatorClick(tok)}
            sx={{ minWidth: 26, px: 0.5, fontFamily: 'var(--wb-mono-font)' }}
          >
            {tok === '-' ? '−' : tok === '*' ? '×' : tok === '/' ? '÷' : tok}
          </Button>
        ))}

        <Box sx={{ flex: 1 }} />

        <Tooltip title="Type [ for variables or a function name; use ↑↓ and Tab to complete">
          <IconButton size="small" aria-label="Formula keyboard shortcuts" sx={{ p: 0.4, color: 'var(--wb-muted)' }}>
            <HelpCircle size={14} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Validate equation syntax">
          <span>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={readOnly}
              startIcon={<CheckCircle2 size={13} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCheckSyntax}
            >
              Check
            </Button>
          </span>
        </Tooltip>
      </Stack>

      {yvalOpen && !formulaLocked && (
        <Paper
          variant="outlined"
          sx={{
            p: 1,
            borderStyle: 'dashed',
            borderColor: 'var(--wb-rule-strong)',
            bgcolor: 'var(--wb-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 0.75,
          }}
        >
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Box sx={{ width: 112 }}>
              <FormSelect<string>
                label="Target"
                value={yvalTarget}
                options={['All', 'Sample', 'Blank', 'Control'].map((v) => ({ value: v, label: `[${v}]` }))}
                onChange={setYvalTarget}
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 110 }}>
              <FormInput
                label={`Position (${xShort})`}
                placeholder={`e.g., ${Math.round((ctx.xRange[0] + ctx.xRange[1]) / 2)}`}
                error={yvalError ?? false}
                value={yvalCoord}
                onChange={(e) => {
                  setYvalCoord(e.target.value);
                  setYvalError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleInsertYval();
                  }
                }}
              />
            </Box>
            <Button size="small" variant="contained" onClick={handleInsertYval}>
              Insert
            </Button>
            <Button size="small" variant="outlined" color="inherit" onClick={() => setYvalOpen(false)}>
              Cancel
            </Button>
          </Stack>

          {ctx.isDiscrete && method.dataCollection.wavelengths.length > 0 ? (
            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary">
                Method wavelengths:
              </Typography>
              {method.dataCollection.wavelengths.map((wl) => (
                <Button
                  key={wl}
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => {
                    insertToken(`Yval([${yvalTarget}], ${wl})`);
                    setYvalOpen(false);
                  }}
                  sx={{ minWidth: 0, px: 0.75, py: 0, fontSize: typography.labelSm.fontSize }}
                  className="tabular-nums"
                >
                  {wl} nm
                </Button>
              ))}
            </Stack>
          ) : (
            <Typography variant="caption" color="text.secondary" className="tabular-nums">
              Range: {ctx.xRange[0]} – {ctx.xRange[1]} {xShort}
            </Typography>
          )}
        </Paper>
      )}

      <Box
        component="textarea"
        id={`${idPrefix}proc-${step.id}-content`}
        ref={refObj}
        rows={rows}
        readOnly={formulaLocked}
        spellCheck={false}
        autoComplete="off"
        value={p.content}
        role={formulaLocked ? undefined : 'combobox'}
        aria-label="Formula expression"
        aria-expanded={formulaLocked ? undefined : completions.length > 0}
        aria-controls={completions.length > 0 ? `${idPrefix}${listboxId}` : undefined}
        aria-invalid={diagnostics.length > 0}
        placeholder="e.g., Yval([Sample], 260) - Yval([Blank], 260)"
        onSelect={() => setRange(getCurrentRange())}
        onKeyDown={handleTextareaKeyDown}
        onBlur={() => setCompleting(false)}
        onChange={(e) => {
          const val = e.target.value;
          updateEquation((eq) => {
            eq.params.content = val;
            eq.params.spectra = pruneUnusedBindings(val, eq.params.spectra);
          }, false);
          setRange({ start: e.target.selectionStart, end: e.target.selectionEnd });
          setCompleting(true);
          setChoiceIdx(0);
        }}
        sx={{
          width: '100%',
          resize: 'vertical',
          p: 1,
          fontFamily: 'var(--wb-mono-font)',
          fontSize: typography.code.fontSize,
          lineHeight: typography.code.lineHeight,
          color: 'var(--wb-text)',
          bgcolor: formulaLocked ? 'var(--wb-subtle)' : 'var(--wb-surface)',
          border: '1px solid',
          borderColor: diagnostics.length > 0 ? 'var(--wb-danger)' : 'var(--wb-rule-strong)',
          borderRadius: 'var(--wb-radius)',
          outline: 'none',
          '&:focus': {
            borderColor: diagnostics.length > 0 ? 'var(--wb-danger)' : 'var(--wb-accent)',
            boxShadow: '0 0 0 2px color-mix(in srgb, var(--wb-accent) 18%, transparent)',
          },
        }}
      />

      {completions.length > 0 && (
        <Paper
          variant="outlined"
          sx={{ borderColor: 'var(--wb-rule-strong)', maxHeight: 168, overflowY: 'auto' }}
        >
          <List id={`${idPrefix}${listboxId}`} role="listbox" aria-label="Formula completions" dense disablePadding>
            {completions.map((item, idx) => (
              <ListItemButton
                key={`${item.kind}_${item.label}_${idx}`}
                role="option"
                selected={idx === clampedChoice}
                aria-selected={idx === clampedChoice}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => replaceExpressionRange(item)}
                sx={{
                  py: 0.4,
                  px: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1,
                }}
              >
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <Box component="code" sx={{ fontFamily: 'var(--wb-mono-font)', fontSize: typography.code.fontSize, fontWeight: 600 }}>
                    {item.label}
                  </Box>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {item.detail}
                  </Typography>
                </Stack>
                {idx === clampedChoice && (
                  <Box
                    component="kbd"
                    sx={{
                      fontFamily: 'var(--wb-mono-font)',
                      fontSize: typography.chartLabel.fontSize,
                      px: 0.5,
                      border: '1px solid var(--wb-rule)',
                      borderRadius: 'var(--wb-radius)',
                      color: 'var(--wb-muted)',
                      flexShrink: 0,
                    }}
                  >
                    Tab
                  </Box>
                )}
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}

      {activeHint && (
        <Box
          sx={{
            px: 1,
            py: 0.55,
            borderInlineStart: '2px solid var(--wb-info)',
            bgcolor: 'var(--wb-subtle)',
            fontSize: typography.bodySm.fontSize,
            lineHeight: typography.bodySm.lineHeight,
          }}
        >
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Box component="code" sx={{ fontFamily: 'var(--wb-mono-font)', fontWeight: 600 }}>
              {activeHint.fn.name}(
              {(activeHint.fn.signatures[0] ?? []).map((param, idx) => (
                <Box component="span" key={param}>
                  {idx > 0 && ', '}
                  {idx === activeHint.parameterIndex ? (
                    <Box
                      component="mark"
                      sx={{
                        bgcolor: 'var(--wb-selection)',
                        color: 'var(--wb-accent)',
                        px: 0.35,
                        borderRadius: '2px',
                        fontWeight: 700,
                      }}
                    >
                      {param}
                    </Box>
                  ) : (
                    param
                  )}
                </Box>
              ))}
              )
            </Box>
            {!isStudioMode && (
              <Tooltip title={activeHint.fn.description}>
                <IconButton size="small" aria-label={`${activeHint.fn.name} help`} sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
                  <HelpCircle size={13} />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
          {isStudioMode && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
              {activeHint.fn.description}
            </Typography>
          )}
        </Box>
      )}

      {firstDiag ? (
        <Box sx={{ p: 0.75, borderRadius: 'var(--wb-radius)', bgcolor: 'var(--wb-danger-bg)', border: '1px solid var(--wb-danger)' }}>
          <Typography variant="caption" sx={{ color: 'var(--wb-danger)', fontWeight: 600, display: 'block' }}>
            {firstDiag.message}
          </Typography>
          {firstDiag.start !== undefined && firstDiag.length !== undefined && (
            <Box
              component="code"
              sx={{
                display: 'block',
                mt: 0.25,
                fontFamily: 'var(--wb-mono-font)',
                fontSize: typography.code.fontSize,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                color: 'var(--wb-text)',
                '& mark': {
                  bgcolor: 'transparent',
                  color: 'var(--wb-danger)',
                  textDecoration: 'underline wavy',
                  textUnderlineOffset: '3px',
                  fontWeight: 600,
                },
              }}
            >
              {p.content.slice(0, firstDiag.start)}
              <mark>{p.content.slice(firstDiag.start, firstDiag.start + firstDiag.length) || ' '}</mark>
              {p.content.slice(firstDiag.start + firstDiag.length)}
            </Box>
          )}
        </Box>
      ) : p.content.trim() ? (
        <Typography variant="caption" sx={{ color: 'var(--wb-good)', fontWeight: 500 }}>
          Syntax valid
        </Typography>
      ) : null}
    </Box>
  );

  const renderVariableList = (maxHeight: number) => (
    <Box sx={{ maxHeight, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.4 }}>
      {filteredVariables.map((v) => {
        const unavailTag =
          v.unavailableReason === 'disabled'
            ? 'Disabled'
            : v.unavailableReason === 'later'
              ? 'Defined later'
              : null;
        return (
          <Box
            key={v.name}
            component="button"
            type="button"
            disabled={formulaLocked || !v.available}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertToken(`[${v.name}]`)}
            sx={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) auto',
              gap: '1px 6px',
              alignItems: 'center',
              textAlign: 'left',
              px: 0.75,
              py: 0.5,
              border: '1px solid var(--wb-rule)',
              borderRadius: 'var(--wb-radius)',
              bgcolor: 'var(--wb-surface)',
              color: 'var(--wb-text)',
              cursor: formulaLocked || !v.available ? 'default' : 'pointer',
              opacity: v.available ? 1 : 0.48,
              '&:hover:not(:disabled)': {
                bgcolor: 'var(--wb-selection)',
                borderColor: 'var(--wb-selection-border)',
              },
            }}
          >
            <Box
              component="code"
              sx={{
                fontFamily: 'var(--wb-mono-font)',
                fontSize: typography.code.fontSize,
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`[${v.name}]`}
            >
              [{v.name}]
            </Box>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              {v.available && v.previewSupported === false && (
                <Tooltip title="Supported for method configuration; preview requires replicate runs in Results Workspace.">
                  <Box
                    component="span"
                    sx={{
                      px: 0.5,
                      border: '1px solid var(--wb-rule-strong)',
                      borderRadius: '2px',
                      fontSize: typography.badgeSm.fontSize,
                      color: 'var(--wb-muted)',
                      bgcolor: 'var(--wb-subtle)',
                    }}
                  >
                    Preview N/A
                  </Box>
                </Tooltip>
              )}
              <Box
                component="span"
                sx={{
                  px: 0.5,
                  border: '1px solid',
                  borderColor: v.kind === 'Spectrum' ? 'var(--wb-info)' : 'var(--wb-rule-strong)',
                  borderRadius: '2px',
                  fontSize: typography.badgeSm.fontSize,
                  color: v.kind === 'Spectrum' ? 'var(--wb-info)' : 'var(--wb-muted)',
                }}
              >
                {v.kind}
              </Box>
            </Stack>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{ gridColumn: '1 / -1', fontSize: typography.bodySm.fontSize }}
              title={unavailTag ? `${v.description} (${unavailTag})` : v.description}
            >
              {unavailTag ? `${v.description} · ${unavailTag}` : v.description}
            </Typography>
          </Box>
        );
      })}
      {filteredVariables.length === 0 && (
        <Typography variant="caption" color="text.secondary">
          No matching variables
        </Typography>
      )}
    </Box>
  );

  const renderFunctionList = (maxHeight: number) => (
    <Box
      sx={{
        maxHeight,
        overflowY: 'auto',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
        gap: 0.5,
      }}
    >
      {filteredFunctions.map((fn) => (
        <Tooltip key={fn.name} title={`${fn.name}(${fn.signatures[0]?.join(', ') ?? ''}) — ${fn.description}`}>
          <span>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              fullWidth
              disabled={formulaLocked}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertToken(fn.insertTemplate, fn.caretOffsetFromEnd)}
              sx={{
                justifyContent: 'flex-start',
                fontFamily: 'var(--wb-mono-font)',
                fontSize: typography.code.fontSize,
                py: 0.3,
                px: 0.75,
              }}
            >
              {fn.name}
            </Button>
          </span>
        </Tooltip>
      ))}
    </Box>
  );

  const renderColumnTab = (idPrefix: string) => {
    const res = p.equationResult;
    const ds = res.decimalSetting;
    const samplePreview = formatDecimalNumber(1.8642, ds);
    const updateDecimal = (patch: Partial<DecimalFormat>) =>
      updateEquation((eq) => {
        eq.params.equationResult.decimalSetting = { ...eq.params.equationResult.decimalSetting, ...patch };
      });

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormInput
          id={`${idPrefix}proc-${step.id}-columnName`}
          label="Sample Table Column Name"
          required
          disabled={readOnly}
          value={res.columnName}
          onChange={(e) =>
            updateEquation((eq) => {
              eq.params.equationResult.columnName = e.target.value;
            })
          }
        />

        <FormInput
          label="Units"
          placeholder="e.g., ratio, A, mg/L"
          disabled={readOnly}
          value={res.unit}
          onChange={(e) =>
            updateEquation((eq) => {
              eq.params.equationResult.unit = e.target.value;
            })
          }
        />

        <FormField label="Text Color" disabled={readOnly}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {TEXT_SWATCHES.map((sw) => {
              const selected = res.color === sw.value;
              return (
                <Tooltip key={sw.label} title={sw.label}>
                  <Box
                    component="button"
                    type="button"
                    disabled={readOnly}
                    aria-label={`Set column text color ${sw.label}`}
                    onClick={() =>
                      updateEquation((eq) => {
                        eq.params.equationResult.color = sw.value;
                      })
                    }
                    sx={{
                      width: 22,
                      height: 22,
                      borderRadius: 'var(--wb-radius)',
                      bgcolor: sw.value,
                      border: selected ? '2px solid var(--wb-accent)' : '1px solid var(--wb-rule-strong)',
                      cursor: readOnly ? 'default' : 'pointer',
                    }}
                  />
                </Tooltip>
              );
            })}
            <Typography
              variant="body2"
              className="tabular-nums"
              sx={{
                ml: 1,
                fontWeight: 600,
                color:
                  themeMode === 'dark' && res.color.toLowerCase() === colors.light.onSurface.toLowerCase()
                    ? 'var(--wb-text)'
                    : res.color || 'var(--wb-text)',
              }}
            >
              {samplePreview} {res.unit}
            </Typography>
          </Stack>
        </FormField>

        <FormSegmented<DecimalFormat['mode']>
          label="Number Precision"
          disabled={readOnly}
          value={ds.mode}
          options={[
            { value: 'SignificantFigure', label: 'Significant Figures' },
            { value: 'DecimalPlace', label: 'Decimal Places' },
          ]}
          onChange={(mode) => updateDecimal({ mode })}
        />

        <FormSelect<number>
          label={ds.mode === 'SignificantFigure' ? 'Significant Figures' : 'Decimal Places'}
          numeric
          disabled={readOnly}
          value={ds.mode === 'SignificantFigure' ? ds.significantFigure : ds.decimalPlace}
          options={ds.mode === 'SignificantFigure' ? SIG_FIG_OPTIONS : DEC_PLACE_OPTIONS}
          onChange={(val) =>
            updateDecimal(ds.mode === 'SignificantFigure' ? { significantFigure: val } : { decimalPlace: val })
          }
        />

        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary">
            Target table: <strong>{p.targetTable === 'Pending' ? 'Pending resolution' : p.targetTable}</strong>
          </Typography>
          {p.targetTable === 'Pending' && (
            <Tooltip title="Target table could not be resolved unambiguously from the current expression (for example, empty/invalid formula or mixed incompatible scopes).">
              <Box component="span" sx={{ display: 'inline-flex', color: 'var(--wb-muted)', cursor: 'help' }}>
                <HelpCircle size={13} aria-label="Target table resolution info" />
              </Box>
            </Tooltip>
          )}
        </Stack>
      </Box>
    );
  };

  const renderActionEditor = (branch: 'trueAction' | 'falseAction', title: string) => {
    const action: ConditionAction = p.condition[branch];
    const activeTone = normalizeConditionTone(action.fillColor);
    const textDisabled = readOnly || action.actionType === 'None' || action.actionType === 'StyleChangeOnly';

    const patchAction = (patch: Partial<ConditionAction>) =>
      updateEquation((eq) => {
        const next = { ...eq.params.condition[branch], ...patch };
        if (patch.actionType === 'None' || patch.actionType === 'StyleChangeOnly') {
          next.extra = '';
        }
        eq.params.condition[branch] = next;
      });

    return (
      <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>

        <FormSelect<ConditionActionType>
          label="Action"
          disabled={readOnly}
          value={action.actionType}
          options={ACTION_TYPE_OPTIONS}
          onChange={(val) => patchAction({ actionType: val })}
        />

        {!textDisabled && (
          <FormInput
            label={action.actionType === 'ReplaceWithText' ? 'Replacement Text' : 'Appended Text'}
            placeholder="e.g., (Pass)"
            disabled={readOnly}
            value={action.extra}
            onChange={(e) => patchAction({ extra: e.target.value })}
          />
        )}

        {action.actionType !== 'None' && (
          <>
            <FormField label="Semantic Highlight" disabled={readOnly}>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                {FILL_TONE_SWATCHES.map((sw) => {
                  const selected = activeTone === sw.tone;
                  const bg = resolveConditionSurface(sw.tone, themeMode) || 'var(--wb-surface)';
                  return (
                    <Tooltip key={sw.label} title={sw.label}>
                      <Box
                        component="button"
                        type="button"
                        disabled={readOnly}
                        aria-label={`${title} fill ${sw.label}`}
                        onClick={() => patchAction({ fillColor: sw.tone })}
                        sx={{
                          width: 22,
                          height: 22,
                          borderRadius: 'var(--wb-radius)',
                          bgcolor: bg,
                          border: selected ? '2px solid var(--wb-accent)' : '1px solid var(--wb-rule-strong)',
                          cursor: readOnly ? 'default' : 'pointer',
                        }}
                      />
                    </Tooltip>
                  );
                })}
                <Box
                  component="span"
                  className="tabular-nums"
                  sx={{
                    ml: 0.5,
                    px: 1,
                    py: 0.25,
                    fontSize: typography.bodySm.fontSize,
                    fontWeight: 600,
                    borderRadius: 'var(--wb-radius)',
                    border: '1px solid var(--wb-rule)',
                    bgcolor: resolveConditionSurface(activeTone, themeMode) || 'var(--wb-surface)',
                    color: resolveConditionAccent(activeTone, themeMode) || 'var(--wb-text)',
                  }}
                >
                  {action.actionType === 'ReplaceWithText'
                    ? action.extra || 'Pass'
                    : action.actionType === 'AddText'
                      ? `1.86 ${action.extra}`.trim()
                      : '1.86'}
                </Box>
              </Stack>
            </FormField>

            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  disabled={readOnly}
                  checked={action.applyToRow}
                  onChange={(e) => patchAction({ applyToRow: e.target.checked })}
                />
              }
              label="Apply highlight to entire row"
            />
          </>
        )}
      </Paper>
    );
  };

  const renderConditionalTab = (idPrefix: string) => {
    const cond = p.condition;
    const needsSecond = cond.operator === 'Between' || cond.operator === 'NotBetween';
    const patchCond = (patch: Partial<EquationStep['params']['condition']>) =>
      updateEquation((eq) => {
        eq.params.condition = { ...eq.params.condition, ...patch };
      });
    const validLower = new Set(numericVarNames.map((n) => n.trim().toLowerCase()));
    const operandErr = (raw: string, label: string): string | false => {
      const trimmed = raw.trim();
      if (!trimmed || Number.isFinite(Number(trimmed))) return false;
      return validLower.has(trimmed.toLowerCase()) ? false : `Unknown variable "${trimmed}" in ${label}`;
    };

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            IF Condition
          </Typography>

          <ConditionOperandField
            id={`${idPrefix}proc-${step.id}-condition`}
            label="Target Variable"
            disabled={readOnly}
            value={cond.condition}
            options={numericVarNames}
            error={operandErr(cond.condition, 'Target Variable')}
            onChange={(v) => patchCond({ condition: v })}
          />

          <FormSelect<ConditionOperator>
            label="Operator"
            disabled={readOnly}
            value={cond.operator}
            options={CONDITION_OPERATORS}
            onChange={(val) => patchCond({ operator: val })}
          />

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr',
              ...(needsSecond
                ? {
                    '@container (min-width: 440px)': {
                      gridTemplateColumns: '1fr 1fr',
                    },
                  }
                : {}),
              gap: 1,
            }}
          >
            <ConditionOperandField
              id={`${idPrefix}proc-${step.id}-condition-v1`}
              label={needsSecond ? 'Criterion 1' : 'Criterion'}
              disabled={readOnly}
              value={cond.value1}
              options={numericVarNames}
              placeholder="e.g., 1.80"
              error={operandErr(cond.value1, needsSecond ? 'Criterion 1' : 'Criterion')}
              onChange={(v) => patchCond({ value1: v })}
            />

            {needsSecond && (
              <ConditionOperandField
                id={`${idPrefix}proc-${step.id}-condition-v2`}
                label="Criterion 2"
                disabled={readOnly}
                value={cond.value2}
                options={numericVarNames}
                placeholder="e.g., 2.00"
                error={operandErr(cond.value2, 'Criterion 2')}
                onChange={(v) => patchCond({ value2: v })}
              />
            )}
          </Box>
        </Paper>

        {renderActionEditor('trueAction', 'THEN (Condition True)')}
        {renderActionEditor('falseAction', 'ELSE (Condition False)')}
      </Box>
    );
  };

  return (
    <Box sx={{ containerType: 'inline-size', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      <Stack
        direction="row"
        spacing={0.5}
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--wb-rule)',
          minWidth: 0,
        }}
      >
        <Tabs
          value={activeTab}
          variant="scrollable"
          scrollButtons={false}
          onChange={(_, v: 'formula' | 'column' | 'conditional') => setActiveTab(v)}
          sx={{
            minHeight: 30,
            minWidth: 0,
            flex: 1,
            '& .MuiTab-root': {
              minHeight: 30,
              minWidth: 0,
              py: 0.25,
              px: 1,
              fontSize: typography.bodySm.fontSize,
            },
          }}
        >
          <Tab value="formula" label="Formula" />
          <Tab value="column" label="Column" />
          <Tab value="conditional" label="Conditional" />
        </Tabs>

        <Tooltip title="Expand Equation Studio">
          <Button
            size="small"
            variant="text"
            color="inherit"
            startIcon={<Maximize2 size={12} />}
            onClick={() => setStudioOpen(true)}
            sx={{
              fontSize: typography.labelSm.fontSize,
              minHeight: 24,
              px: 0.75,
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            Expand
          </Button>
        </Tooltip>
      </Stack>

      {/* Suspend inline form inputs while wide studio is open to guarantee globally unique DOM IDs */}
      {!studioOpen ? (
        <>
          {activeTab === 'formula' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {renderIdentityFields('')}
              {renderFormulaEditorCore(3, inlineTextareaRef, '', false)}

              <Paper variant="outlined" sx={{ borderColor: 'var(--wb-rule)', overflow: 'hidden' }}>
                <Stack
                  direction="row"
                  spacing={0.5}
                  sx={{
                    px: 1,
                    py: 0.5,
                    bgcolor: 'var(--wb-subtle)',
                    borderBottom: inlineCatalogOpen ? '1px solid var(--wb-rule)' : 'none',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                  }}
                >
                  <Button
                    size="small"
                    variant="text"
                    color="inherit"
                    startIcon={inlineCatalogOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    onClick={() => setInlineCatalogOpen((open) => !open)}
                    sx={{ minHeight: 24, px: 0.5, fontSize: typography.labelSm.fontSize, fontWeight: 600 }}
                  >
                    Reference Catalog
                  </Button>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    {(
                      [
                        ['variables', `Vars (${variables.filter((v) => v.available).length})`],
                        ['functions', `Funcs (${EQUATION_FUNCTIONS.length})`],
                        ['operators', 'Ops'],
                      ] as const
                    ).map(([key, label]) => (
                      <Button
                        key={key}
                        size="small"
                        variant={inlineCatalogOpen && tokenTab === key ? 'contained' : 'text'}
                        color={inlineCatalogOpen && tokenTab === key ? 'primary' : 'inherit'}
                        onClick={() => {
                          if (inlineCatalogOpen && tokenTab === key) {
                            setInlineCatalogOpen(false);
                          } else {
                            setTokenTab(key);
                            setInlineCatalogOpen(true);
                          }
                        }}
                        sx={{ minHeight: 22, px: 0.75, py: 0, fontSize: typography.labelSm.fontSize }}
                      >
                        {label}
                      </Button>
                    ))}
                  </Stack>
                </Stack>

                {inlineCatalogOpen && (
                  <Box sx={{ p: 1, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                    {tokenTab === 'variables' && (
                      <FormInput
                        ariaLabel="Search variables"
                        placeholder="e.g., Sample, Concentration"
                        value={variableSearch}
                        onChange={(e) => setVariableSearch(e.target.value)}
                      />
                    )}
                    {tokenTab === 'functions' && (
                      <FormInput
                        ariaLabel="Search functions"
                        placeholder="e.g., Yval, Area"
                        value={functionSearch}
                        onChange={(e) => setFunctionSearch(e.target.value)}
                      />
                    )}
                    {tokenTab === 'variables' && renderVariableList(160)}
                    {tokenTab === 'functions' && renderFunctionList(160)}
                    {tokenTab === 'operators' && (
                      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
                        {EQUATION_OPERATORS.map((op) => (
                          <Tooltip key={op.token} title={op.description}>
                            <span>
                              <Button
                                size="small"
                                variant="outlined"
                                color="inherit"
                                disabled={formulaLocked}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleOperatorClick(op.token)}
                                sx={{ minWidth: 34, px: 0.75, fontFamily: 'var(--wb-mono-font)', fontSize: typography.code.fontSize }}
                              >
                                {op.display}
                              </Button>
                            </span>
                          </Tooltip>
                        ))}
                      </Stack>
                    )}
                  </Box>
                )}
              </Paper>
            </Box>
          )}

          {activeTab === 'column' && renderColumnTab('')}
          {activeTab === 'conditional' && renderConditionalTab('')}
        </>
      ) : (
        <Typography variant="body2" color="text.secondary">
          Editing in expanded Equation Studio.
        </Typography>
      )}

      {/* Expanded 3-Column Equation Studio Dialog */}
      <Dialog
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        maxWidth={false}
        slotProps={{
          paper: {
            sx: {
              width: 'min(1180px, 96vw)',
              height: 'min(760px, 92vh)',
              maxHeight: '92vh',
              m: 0,
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid var(--wb-rule-strong)',
            },
          },
        }}
      >
        <DialogTitle
          sx={{
            px: 2,
            py: 1,
            bgcolor: 'var(--wb-subtle)',
            borderBottom: '1px solid var(--wb-rule)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="h3" component="span">Equation Studio · {p.name || p.variableName}</Typography>
            <span className="wb-pill">{chain === 'preProcessChain' ? 'Pre-Processing' : 'Post-Processing'}</span>
          </Stack>
          <IconButton size="small" aria-label="Close Equation Studio" onClick={() => setStudioOpen(false)}>
            <X size={16} />
          </IconButton>
        </DialogTitle>

        <DialogContent
          sx={{
            p: 0,
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: 'minmax(185px, 230px) minmax(280px, 1.35fr) minmax(240px, 310px)',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              p: 1.5,
              borderRight: '1px solid var(--wb-rule)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 1.25,
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Available Variables
            </Typography>
            <FormInput
              ariaLabel="Search variables"
              placeholder="e.g., Sample, Concentration"
              value={variableSearch}
              onChange={(e) => setVariableSearch(e.target.value)}
            />
            {renderVariableList(360)}

            <Divider />

            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Favorite Equations ({favoriteEquations.length})
            </Typography>
            <Stack spacing={0.5}>
              {favoriteEquations.map((fav) => (
                <Button
                  key={fav.id}
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={readOnly}
                  onClick={() => applyFavorite(fav)}
                  sx={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: typography.labelSm.fontSize }}
                >
                  {fav.name}
                </Button>
              ))}
            </Stack>
          </Box>

          <Box sx={{ containerType: 'inline-size', p: 1.5, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {renderIdentityFields('studio-')}
            {renderFormulaEditorCore(6, studioTextareaRef, 'studio-', true)}
            <Divider />
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Function Library ({filteredFunctions.length} / {EQUATION_FUNCTIONS.length})
              </Typography>
              <Box sx={{ width: 150 }}>
                <FormInput
                  ariaLabel="Search functions"
                  placeholder="e.g., Yval, Area"
                  value={functionSearch}
                  onChange={(e) => setFunctionSearch(e.target.value)}
                />
              </Box>
            </Stack>
            {renderFunctionList(210)}
          </Box>

          <Box
            sx={{
              containerType: 'inline-size',
              p: 1.5,
              borderLeft: '1px solid var(--wb-rule)',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 1.25,
            }}
          >
            <FormSegmented<'column' | 'conditional' | 'preview'>
              label="Output Configuration"
              value={studioRightTab}
              options={[
                { value: 'column', label: 'Column' },
                { value: 'conditional', label: 'Conditional' },
                { value: 'preview', label: 'Preview' },
              ]}
              onChange={setStudioRightTab}
            />

            {studioRightTab === 'column' && renderColumnTab('studio-')}
            {studioRightTab === 'conditional' && renderConditionalTab('studio-')}
            {studioRightTab === 'preview' && (
              <Stack spacing={0.75}>
                <Typography variant="caption" color="text.secondary">
                  {previewRows.length > 8
                    ? `Showing 8 of ${previewRows.length} rows (all included in calculations)`
                    : 'Evaluated on synthetic sample spectra'}
                </Typography>
                {previewRows.slice(0, 8).map((row) => {
                  const cell = row.equations.find((e) => e.stepId === step.id);
                  const tone = cell?.format.fillTone ?? '';
                  return (
                    <Paper
                      key={row.sampleId}
                      variant="outlined"
                      sx={{
                        px: 1,
                        py: 0.6,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderColor: 'var(--wb-rule)',
                        bgcolor: resolveConditionSurface(tone, themeMode) || 'var(--wb-surface)',
                      }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {row.sampleId}
                      </Typography>
                      <Tooltip
                        title={cell?.rawNumber === null && cell.errorReason ? cell.errorReason : ''}
                        disableHoverListener={!(cell?.rawNumber === null && cell.errorReason)}
                      >
                        <Typography
                          variant="body2"
                          className="tabular-nums"
                          sx={{
                            fontWeight: 600,
                            color: resolveConditionAccent(tone, themeMode) || 'var(--wb-text)',
                            cursor: cell?.rawNumber === null && cell.errorReason ? 'help' : undefined,
                          }}
                        >
                          {cell?.displayText ?? '—'}
                        </Typography>
                      </Tooltip>
                    </Paper>
                  );
                })}
              </Stack>
            )}
          </Box>
        </DialogContent>
      </Dialog>

      <ReferenceSpectrumDialog
        open={refDialogOpen}
        multiple
        mode="insert"
        boundIds={p.spectra.map((s) => s.spectrumId)}
        onClose={() => setRefDialogOpen(false)}
        onSelect={(records) => {
          if (records.length === 0 || formulaLocked) return;
          const names = records.map((r) => `"${r.name}"`).join(', ');
          const cur = getCurrentRange();
          const caret = cur.start + names.length;
          pendingCaretRef.current = caret;
          setRange({ start: caret, end: caret });
          setCompleting(false);
          // Atomic single mutation so one Undo reverts both formula text and spectrumId bindings together
          updateEquation((eq) => {
            const updatedContent =
              eq.params.content.slice(0, cur.start) + names + eq.params.content.slice(cur.end);
            eq.params.content = updatedContent;
            const existing = [...eq.params.spectra];
            for (const rec of records) {
              const lowerName = rec.name.toLowerCase();
              const bySameIdOrName = existing.findIndex(
                (x) => x.spectrumId === rec.id || x.name.toLowerCase() === lowerName
              );
              const nextBinding = { spectrumId: rec.id, name: rec.name, source: rec.source };
              if (bySameIdOrName >= 0) {
                existing[bySameIdOrName] = nextBinding;
              } else {
                existing.push(nextBinding);
              }
            }
            eq.params.spectra = pruneUnusedBindings(updatedContent, existing);
          });
        }}
      />
    </Box>
  );
}
