import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  List,
  ListItemButton,
  Paper,
  Popover,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Crosshair,
  FolderSearch,
  HelpCircle,
  Info,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Star,
  Unlink,
  X,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
import { colors, typography, type ThemeMode } from '@/theme/designTokens';
import { makeEquationVarDraftKey, useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  ABSCISSA_SHORT_UNIT,
  analyzeEquationTargetTable,
  buildEquationStudioShadowMethod,
  buildEquationVariables,
  formatDecimalNumber,
  validateEquationStudioApply,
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
  renameEquationReferences,
  sampleCoordinate,
  validateEquationSyntax,
  type EquationFunctionCategory,
  type EquationVariableDef,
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
  autoFocusFormula?: boolean;
  pristineEmpty?: boolean;
  onConsumedAutoFocus?: () => void;
  onMarkInteracted?: () => void;
}

interface StudioDraftState {
  step: EquationStep;
  varNameInput: string;
  varOrigin: string;
  initialSnapshot: string;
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
const FUNCTION_CATEGORIES: Array<'All' | EquationFunctionCategory> = ['All', 'Spectroscopy', 'Statistics', 'Math & Trig'];
const VARIABLE_GROUP_ORDER = [
  'Spectra',
  'Sample Columns',
  'Equations',
  'Quant Results',
  'Rate Results',
  'Sample Tags',
  'Individual Samples',
  'Replicates',
];

function ResultToneIcon({ tone, mode }: { tone: ConditionFillTone; mode: ThemeMode }) {
  if (!tone || tone === 'neutral') return null;
  const color = resolveConditionAccent(tone, mode);
  const style = { color, flexShrink: 0 };
  if (tone === 'positive') return <CheckCircle2 size={12} style={style} aria-hidden="true" />;
  if (tone === 'caution') return <AlertTriangle size={12} style={style} aria-hidden="true" />;
  if (tone === 'negative') return <XCircle size={12} style={style} aria-hidden="true" />;
  return <Info size={12} style={style} aria-hidden="true" />;
}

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
  autoFocusFormula = false,
  pristineEmpty = false,
  onConsumedAutoFocus,
  onMarkInteracted,
}: EquationEditorProps) {
  const { t } = useTranslation(['methods', 'common']);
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
  const setEquationStudioOpen = useWorkbenchStore((s) => s.setEquationStudioOpen);
  const notify = useWorkbenchStore((s) => s.notify);

  const [activeTab, setActiveTab] = useState<'formula' | 'column' | 'conditional'>('formula');
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioDraft, setStudioDraft] = useState<StudioDraftState | null>(null);
  const [studioApplyError, setStudioApplyError] = useState<string | null>(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [studioMaximized, setStudioMaximized] = useState(false);
  const [studioLeftOpen, setStudioLeftOpen] = useState(true);
  const [studioRightOpen, setStudioRightOpen] = useState(true);
  const [studioRightTab, setStudioRightTab] = useState<'column' | 'conditional'>('column');
  const [studioResultsExpanded, setStudioResultsExpanded] = useState(false);

  const [insertAnchor, setInsertAnchor] = useState<HTMLElement | null>(null);
  const [insertTab, setInsertTab] = useState<'variables' | 'functions' | 'operators' | 'favorites'>('variables');
  const [variableSearch, setVariableSearch] = useState('');
  const [functionSearch, setFunctionSearch] = useState('');
  const [functionCategory, setFunctionCategory] = useState<'All' | EquationFunctionCategory>('All');
  const [collapsedVarGroups, setCollapsedVarGroups] = useState<Set<string>>(
    () => new Set(['Individual Samples', 'Replicates'])
  );
  const [pendingFavorite, setPendingFavorite] = useState<FavoriteEquation | null>(null);
  const [refDialogOpen, setRefDialogOpen] = useState(false);
  const [renameNotice, setRenameNotice] = useState('');
  const [checkFeedback, setCheckFeedback] = useState<{ tone: 'success' | 'warning' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setEquationStudioOpen(studioOpen);
    return () => {
      if (studioOpen) setEquationStudioOpen(false);
    };
  }, [studioOpen, setEquationStudioOpen]);

  const studioShadow = useMemo(
    () =>
      studioOpen && studioDraft
        ? buildEquationStudioShadowMethod(
            method,
            chain,
            studioDraft.step,
            studioDraft.varNameInput,
            studioDraft.varOrigin
          )
        : null,
    [studioOpen, studioDraft, method, chain]
  );

  const isStudioDirty = useMemo(() => {
    if (!studioOpen || !studioDraft) return false;
    return (
      JSON.stringify({ step: studioDraft.step, varNameInput: studioDraft.varNameInput }) !==
      studioDraft.initialSnapshot
    );
  }, [studioOpen, studioDraft]);

  const activeMethod = studioShadow?.shadowMethod ?? method;
  const activeStep = studioShadow?.effectiveStep ?? step;
  const p = activeStep.params;
  const formulaLocked = readOnly || Boolean(p.favoriteId);
  const varOriginRef = useRef(step.params.variableName);

  const displayedVarName =
    studioOpen && studioDraft
      ? studioDraft.varNameInput
      : activeStoreDraft
        ? activeStoreDraft.draft
        : step.params.variableName;
  const displayedVarError = useMemo(() => {
    if (studioOpen && studioShadow) {
      return studioShadow.variableError;
    }
    return activeStoreDraft
      ? validateEquationVariableName(method, step.id, activeStoreDraft.draft) ?? activeStoreDraft.error
      : validateEquationVariableName(method, step.id, step.params.variableName);
  }, [studioOpen, studioShadow, activeStoreDraft, method, step.id, step.params.variableName]);
  const displayedVarHint = useMemo(() => {
    if (displayedVarError) return undefined;
    if (studioOpen && studioShadow) {
      return studioShadow.renamedCount > 0
        ? t('methods:processing.equationEditor.willUpdateRefsOnApply', { count: studioShadow.renamedCount })
        : undefined;
    }
    return renameNotice || undefined;
  }, [displayedVarError, studioOpen, studioShadow, renameNotice, t]);

  const [yvalOpen, setYvalOpen] = useState(false);
  const [yvalCoord, setYvalCoord] = useState('');
  const [yvalTarget, setYvalTarget] = useState('All');
  const [yvalError, setYvalError] = useState<string | null>(null);

  const inlineTextareaRef = useRef<HTMLTextAreaElement>(null);
  const studioTextareaRef = useRef<HTMLTextAreaElement>(null);
  const expandBtnRef = useRef<HTMLButtonElement>(null);
  const pendingSelectionRef = useRef<TextRange | null>(null);
  const [range, setRange] = useState<TextRange>({ start: 0, end: 0 });
  const [completing, setCompleting] = useState(false);
  const [choiceIdx, setChoiceIdx] = useState(0);
  const listboxId = useId();

  const activeTextarea = studioOpen ? studioTextareaRef : inlineTextareaRef;

  useEffect(() => {
    if (!activeStoreDraft) {
      varOriginRef.current = step.params.variableName;
    }
  }, [step.id, step.params.variableName, activeStoreDraft]);

  useEffect(() => {
    if (equationSubTabRequest && equationSubTabRequest.stepId === step.id) {
      setActiveTab(equationSubTabRequest.tab);
      if (studioOpen && equationSubTabRequest.tab !== 'formula') {
        setStudioRightTab(equationSubTabRequest.tab);
      }
    }
  }, [equationSubTabRequest, step.id, studioOpen]);

  // Auto-focus formula expression immediately when a fresh Equation step is added
  useEffect(() => {
    if (!autoFocusFormula || studioOpen || formulaLocked) return;
    setActiveTab('formula');
    requestAnimationFrame(() => {
      const el = inlineTextareaRef.current;
      if (el) {
        const end = el.value.length;
        el.focus();
        el.setSelectionRange(end, end);
        setRange({ start: end, end });
      }
      onConsumedAutoFocus?.();
    });
  }, [autoFocusFormula, studioOpen, formulaLocked, onConsumedAutoFocus]);

  const variables = useMemo(
    () => buildEquationVariables(activeMethod, chain, stepIndex),
    [activeMethod, chain, stepIndex]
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
    () => (studioOpen ? computeEquationPreviewRows(activeMethod, chain, { referenceSpectra }) : []),
    [studioOpen, activeMethod, chain, referenceSpectra]
  );

  useLayoutEffect(() => {
    if (pendingSelectionRef.current === null) return;
    const { start, end } = pendingSelectionRef.current;
    const el = activeTextarea.current;
    if (el) {
      el.focus();
      el.setSelectionRange(start, end);
    }
    pendingSelectionRef.current = null;
  });

  const updateEquation = (mutator: (eq: EquationStep) => void, recordUndo = true) => {
    if (studioOpen) {
      setStudioApplyError(null);
      setStudioDraft((prev) => {
        if (!prev) return prev;
        const nextStep = JSON.parse(JSON.stringify(prev.step)) as EquationStep;
        mutator(nextStep);
        return { ...prev, step: nextStep };
      });
      return;
    }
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
    if (studioOpen) return;
    const res = flushEquationVarDraft({ methodId: method.id, chain, stepId: step.id });
    if (res.ok) {
      setRenameNotice(
        res.renamedCount > 0
          ? t('methods:processing.equationEditor.updatedRefs', { count: res.renamedCount })
          : ''
      );
    }
  };

  const applyFavoriteImmediate = (fav: FavoriteEquation) => {
    setPendingFavorite(null);
    setInsertAnchor(null);
    onMarkInteracted?.();
    setCheckFeedback(null);
    const applyToEq = (eq: EquationStep) => {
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
    };
    if (studioOpen) {
      setStudioApplyError(null);
      setStudioDraft((prev) => {
        if (!prev) return prev;
        const nextStep = JSON.parse(JSON.stringify(prev.step)) as EquationStep;
        applyToEq(nextStep);
        return { ...prev, step: nextStep, varNameInput: fav.variableName };
      });
    } else {
      updateEquation(applyToEq);
    }
    notify(t('methods:processing.equationEditor.loadedFavoriteToast', { name: fav.name }), 'info');
  };

  const requestApplyFavorite = (fav: FavoriteEquation) => {
    if (p.content.trim().length > 0 && !p.favoriteId) {
      setPendingFavorite(fav);
      return;
    }
    applyFavoriteImmediate(fav);
  };

  const detachFavorite = () => {
    updateEquation((eq) => {
      eq.params.favoriteId = null;
    });
    notify(t('methods:processing.equationEditor.detachedFavoriteToast'), 'info');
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
    pendingSelectionRef.current = { start: caret, end: caret };
    setRange({ start: caret, end: caret });
    setCompleting(false);
    setCheckFeedback(null);
    onMarkInteracted?.();
    updateEquation((eq) => {
      const updated =
        eq.params.content.slice(0, next.start) + next.text + eq.params.content.slice(next.end);
      eq.params.content = updated;
      eq.params.spectra = pruneUnusedBindings(updated, eq.params.spectra);
    });
  };

  const insertToken = (text: string, caretOffsetFromEnd = 0, closeInsertMenu = false) => {
    const cur = closeInsertMenu ? range : getCurrentRange();
    if (closeInsertMenu) {
      setInsertAnchor(null);
      setPendingFavorite(null);
    }
    replaceExpressionRange({
      ...cur,
      text,
      caret: cur.start + text.length - caretOffsetFromEnd,
    });
  };

  const handleOperatorClick = (token: string, closeInsertMenu = false) => {
    const cur = closeInsertMenu ? range : getCurrentRange();
    if (closeInsertMenu) {
      setInsertAnchor(null);
      setPendingFavorite(null);
    }
    const pair = bracketEdit(token, p.content, cur);
    if (pair) {
      replaceExpressionRange(pair);
    } else {
      const spaced = ['And', 'Or', 'Not'].includes(token) ? ` ${token} ` : token;
      replaceExpressionRange({
        ...cur,
        text: spaced,
        caret: cur.start + spaced.length,
      });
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

  const selectDiagnosticSpan = (start?: number, length?: number) => {
    const el = activeTextarea.current;
    if (!el) return;
    const s = Math.max(0, Math.min(el.value.length, start ?? 0));
    const e = Math.max(s, Math.min(el.value.length, s + Math.max(1, length ?? 1)));
    el.focus();
    el.setSelectionRange(s, e);
    setRange({ start: s, end: e });
  };

  const handleCheckSyntax = () => {
    onMarkInteracted?.();
    if (!p.content.trim()) {
      setCheckFeedback({ tone: 'warning', text: t('methods:processing.equationEditor.enterFormulaToValidate') });
      const el = activeTextarea.current;
      el?.focus();
      return;
    }
    if (diagnostics.length === 0) {
      setCheckFeedback({ tone: 'success', text: t('methods:processing.equationEditor.syntaxValid') });
    } else {
      const first = diagnostics[0];
      setCheckFeedback({ tone: 'error', text: first.message });
      selectDiagnosticSpan(first.start, first.length);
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

  const closeStudioAndRestoreFocus = () => {
    setPendingFavorite(null);
    setYvalOpen(false);
    setCompleting(false);
    setDiscardConfirmOpen(false);
    setStudioApplyError(null);
    setStudioDraft(null);
    setStudioOpen(false);
    requestAnimationFrame(() => {
      expandBtnRef.current?.focus();
    });
  };

  const handleOpenStudio = () => {
    const cur = getCurrentRange();
    setRange(cur);
    setInsertAnchor(null);
    setPendingFavorite(null);
    setStudioApplyError(null);
    setDiscardConfirmOpen(false);
    if (activeTab === 'conditional') {
      setStudioRightTab('conditional');
    } else {
      setStudioRightTab('column');
    }
    const clonedStep = JSON.parse(JSON.stringify(step)) as EquationStep;
    const varNameInput = activeStoreDraft ? activeStoreDraft.draft : step.params.variableName;
    const varOrigin = activeStoreDraft ? activeStoreDraft.origin : step.params.variableName;
    const initialSnapshot = JSON.stringify({ step: clonedStep, varNameInput });
    setStudioDraft({
      step: clonedStep,
      varNameInput,
      varOrigin,
      initialSnapshot,
    });
    pendingSelectionRef.current = cur;
    setStudioOpen(true);
  };

  const handleRequestCloseStudio = () => {
    if (refDialogOpen) {
      setRefDialogOpen(false);
      return;
    }
    if (discardConfirmOpen) {
      setDiscardConfirmOpen(false);
      return;
    }
    if (completing && completions.length > 0) {
      setCompleting(false);
      return;
    }
    if (yvalOpen) {
      setYvalOpen(false);
      return;
    }
    if (pendingFavorite) {
      setPendingFavorite(null);
      return;
    }
    if (readOnly || !isStudioDirty) {
      closeStudioAndRestoreFocus();
      return;
    }
    setDiscardConfirmOpen(true);
  };

  const handleCancelStudio = () => {
    closeStudioAndRestoreFocus();
  };

  const focusStudioIssueField = (issue: {
    fieldId: string;
    equationSubTab?: 'formula' | 'column' | 'conditional';
    selectionStart?: number;
    selectionLength?: number;
  }) => {
    if (issue.equationSubTab === 'column' || issue.equationSubTab === 'conditional') {
      setStudioRightOpen(true);
      setStudioResultsExpanded(false);
      setStudioRightTab(issue.equationSubTab);
    }
    requestAnimationFrame(() => {
      if (issue.fieldId === `proc-${step.id}-content` && issue.selectionStart !== undefined) {
        selectDiagnosticSpan(issue.selectionStart, issue.selectionLength);
        return;
      }
      const el = document.getElementById(`studio-${issue.fieldId}`);
      if (el instanceof HTMLElement) {
        el.focus();
      }
    });
  };

  const handleApplyStudio = () => {
    if (readOnly || !studioDraft || !studioShadow) {
      closeStudioAndRestoreFocus();
      return;
    }

    onMarkInteracted?.();

    if (activeStep.enabled && studioShadow.variableError) {
      setStudioApplyError(studioShadow.variableError);
      focusStudioIssueField({ fieldId: `proc-${step.id}-variableName`, equationSubTab: 'formula' });
      return;
    }

    const validation = validateEquationStudioApply(
      method,
      studioShadow.shadowMethod,
      chain,
      step.id,
      referenceSpectra
    );

    if (!validation.ok) {
      const first = validation.blockingIssues[0];
      setStudioApplyError(first.message);
      if (validation.selfIssues.length > 0) {
        focusStudioIssueField(validation.selfIssues[0]);
      }
      return;
    }

    if (!isStudioDirty && !activeStoreDraft) {
      closeStudioAndRestoreFocus();
      return;
    }

    const cleanVar = studioDraft.varNameInput.trim();
    const origin = studioDraft.varOrigin.trim();
    const appliedStep = JSON.parse(JSON.stringify(studioDraft.step)) as EquationStep;
    let appliedRenameCount = 0;

    clearEquationVarDraft(method.id, chain, step.id);
    mutateActiveMethod(
      (m) => {
        const idx = m[chain].findIndex((s) => s.id === step.id);
        if (idx === -1) return;
        const nextEq = JSON.parse(JSON.stringify(appliedStep)) as EquationStep;
        if (cleanVar && !studioShadow.variableError) {
          nextEq.params.variableName = cleanVar;
        }
        m[chain][idx] = nextEq;
        if (cleanVar && !studioShadow.variableError && origin && cleanVar !== origin) {
          appliedRenameCount = renameEquationReferences(m, origin, cleanVar, chain, step.id);
        }
      },
      { recordUndo: true }
    );

    if (appliedRenameCount > 0) {
      setRenameNotice(t('methods:processing.equationEditor.updatedRefs', { count: appliedRenameCount }));
    }
    const label = appliedStep.params.name.trim() || cleanVar || t('methods:processing.preview.equationFallback');
    notify(
      appliedRenameCount > 0
        ? t('methods:processing.equationEditor.appliedWithRefsToast', { label, count: appliedRenameCount })
        : t('methods:processing.equationEditor.appliedToast', { label }),
      'success'
    );
    closeStudioAndRestoreFocus();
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

  const groupedVariables = useMemo(() => {
    const byGroup = new Map<string, EquationVariableDef[]>();
    for (const v of filteredVariables) {
      const list = byGroup.get(v.group);
      if (list) list.push(v);
      else byGroup.set(v.group, [v]);
    }
    const groups = Array.from(byGroup.entries());
    groups.sort(([a], [b]) => {
      const ia = VARIABLE_GROUP_ORDER.indexOf(a);
      const ib = VARIABLE_GROUP_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return groups;
  }, [filteredVariables]);

  const filteredFunctions = useMemo(
    () =>
      EQUATION_FUNCTIONS.filter((fn) => {
        if (functionCategory !== 'All' && fn.category !== functionCategory) return false;
        if (!fnQuery) return true;
        return (
          fn.name.toLowerCase().includes(fnQuery) ||
          fn.category.toLowerCase().includes(fnQuery) ||
          fn.description.toLowerCase().includes(fnQuery)
        );
      }),
    [fnQuery, functionCategory]
  );

  const firstDiag = diagnostics[0];
  const hasEmptyError = !pristineEmpty && !p.content.trim() && !p.condition.condition.trim();
  const showFormulaError = Boolean(firstDiag) || hasEmptyError;
  const xShort = ABSCISSA_SHORT_UNIT[ctx.xUnit];

  const toggleVarGroup = (group: string) => {
    setCollapsedVarGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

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
        <FormField label={t('methods:processing.equationEditor.equationNameLabel')} htmlFor={`${idPrefix}proc-${step.id}-name`} required disabled={readOnly}>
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
                  applyFavoriteImmediate(fav);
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
                  placeholder={t('methods:processing.equationEditor.equationNamePlaceholder')}
                  sx={{ '& .MuiOutlinedInput-root': { height: 'var(--wb-control)', py: '0 !important' } }}
                />
              )}
            />
            <Tooltip
              title={
                p.favoriteId
                  ? t('methods:processing.equationEditor.detachFavoriteTooltip')
                  : t('methods:processing.equationEditor.saveToFavoritesTooltip')
              }
            >
              <span>
                <IconButton
                  size="small"
                  aria-label={
                    p.favoriteId
                      ? t('methods:processing.equationEditor.detachFavoriteTooltip')
                      : t('methods:processing.equationEditor.saveToFavoritesAria')
                  }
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
          label={t('methods:processing.equationEditor.variableNameLabel')}
          required
          mono
          disabled={formulaLocked}
          value={displayedVarName}
          error={displayedVarError ?? false}
          hint={displayedVarHint}
          onFocus={() => {
            if (!studioOpen && !activeStoreDraft) {
              varOriginRef.current = step.params.variableName;
            }
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (studioOpen) {
              setStudioApplyError(null);
              setStudioDraft((prev) => (prev ? { ...prev, varNameInput: nextVal } : prev));
              return;
            }
            const err = validateEquationVariableName(method, step.id, nextVal);
            setRenameNotice('');
            if (nextVal === step.params.variableName && !err) {
              clearEquationVarDraft(method.id, chain, step.id);
            } else {
              setEquationVarDraft({
                methodId: method.id,
                chain,
                stepId: step.id,
                draft: nextVal,
                origin: varOriginRef.current || step.params.variableName,
                error: err,
              });
            }
          }}
          onBlur={commitVariableRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.currentTarget as HTMLInputElement).blur();
            } else if (e.key === 'Escape' && !studioOpen) {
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
            {t('methods:processing.equationEditor.linkedFavoriteNotice')}
          </Typography>
          <Button size="small" variant="text" onClick={detachFavorite} sx={{ minHeight: 20, py: 0, fontSize: typography.labelSm.fontSize }}>
            {t('methods:processing.equationEditor.detachToCustomize')}
          </Button>
        </Stack>
      )}
    </Box>
  );

  const renderVariableGroups = (maxHeight: number, closeInsertMenu = false) => (
    <Box sx={{ maxHeight, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      {groupedVariables.map(([group, items]) => {
        const isCollapsed = !varQuery && collapsedVarGroups.has(group);
        return (
          <Box key={group} sx={{ display: 'flex', flexDirection: 'column', gap: 0.35 }}>
            <Box
              component="button"
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggleVarGroup(group)}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 0.5,
                py: 0.25,
                border: 'none',
                borderRadius: 'var(--wb-radius)',
                bgcolor: 'transparent',
                color: 'var(--wb-muted)',
                cursor: 'pointer',
                textAlign: 'left',
                '&:hover': { bgcolor: 'var(--wb-subtle)', color: 'var(--wb-text)' },
              }}
            >
              <Stack direction="row" spacing={0.4} sx={{ alignItems: 'center' }}>
                {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <Typography variant="caption" sx={{ fontWeight: 600, color: 'inherit' }}>
                  {group}
                </Typography>
              </Stack>
              <Typography variant="caption" className="tabular-nums" sx={{ color: 'inherit', fontSize: 11 }}>
                {items.length}
              </Typography>
            </Box>

            {!isCollapsed &&
              items.map((v) => {
                const unavailTag =
                  v.unavailableReason === 'disabled'
                    ? t('methods:processing.equationEditor.unavailableDisabled')
                    : v.unavailableReason === 'later'
                      ? t('methods:processing.equationEditor.unavailableLater')
                      : null;
                return (
                  <Box
                    key={v.name}
                    component="button"
                    type="button"
                    disabled={formulaLocked || !v.available}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertToken(`[${v.name}]`, 0, closeInsertMenu)}
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) auto',
                      gap: '1px 6px',
                      alignItems: 'center',
                      textAlign: 'left',
                      px: 0.75,
                      py: 0.45,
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
                        <Tooltip title={t('methods:processing.equationEditor.previewReplicateTooltip')}>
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
                            {t('methods:processing.equationEditor.previewNa')}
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
          </Box>
        );
      })}
      {groupedVariables.length === 0 && (
        <Typography variant="caption" color="text.secondary">
          {t('methods:processing.equationEditor.noMatchingVariables')}
        </Typography>
      )}
    </Box>
  );

  const renderFunctionCategoryBar = () => (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {FUNCTION_CATEGORIES.map((cat) => {
        const active = functionCategory === cat;
        return (
          <Button
            key={cat}
            size="small"
            variant={active ? 'contained' : 'outlined'}
            color={active ? 'primary' : 'inherit'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setFunctionCategory(cat)}
            sx={{ minHeight: 22, px: 0.75, py: 0, fontSize: typography.labelSm.fontSize }}
          >
            {cat}
          </Button>
        );
      })}
    </Stack>
  );

  const renderFunctionList = (maxHeight: number, closeInsertMenu = false) => (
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
              onClick={() => insertToken(fn.insertTemplate, fn.caretOffsetFromEnd, closeInsertMenu)}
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
      {filteredFunctions.length === 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>
          {t('methods:processing.equationEditor.noMatchingFunctions')}
        </Typography>
      )}
    </Box>
  );

  const renderFavoriteConfirmBanner = () =>
    pendingFavorite && (
      <Paper
        variant="outlined"
        sx={{
          p: 0.75,
          borderColor: 'var(--wb-warn)',
          bgcolor: 'var(--wb-warn-bg)',
          display: 'flex',
          flexDirection: 'column',
          gap: 0.5,
        }}
      >
        <Typography variant="caption" sx={{ color: 'var(--wb-warn)', fontWeight: 600 }}>
          {t('methods:processing.equationEditor.replaceFavoritePrompt', { name: pendingFavorite.name })}
        </Typography>
        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
          <Button size="small" variant="outlined" color="inherit" onClick={() => setPendingFavorite(null)} sx={{ minHeight: 22, py: 0 }}>
            {t('common:actions.cancel')}
          </Button>
          <Button size="small" variant="contained" onClick={() => applyFavoriteImmediate(pendingFavorite)} sx={{ minHeight: 22, py: 0 }}>
            {t('methods:processing.equationEditor.replaceAction')}
          </Button>
        </Stack>
      </Paper>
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
          sx={{ px: 0.75, minWidth: 0 }}
        >
          {t('methods:processing.equationEditor.yvalButton')}
        </Button>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={formulaLocked}
          startIcon={<FolderSearch size={13} />}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setRange(getCurrentRange());
            setRefDialogOpen(true);
          }}
          sx={{ px: 0.75, minWidth: 0 }}
        >
          {t('methods:processing.equationEditor.spectrumButton')}
        </Button>

        {!isStudioMode ? (
          <Button
            size="small"
            variant={insertAnchor ? 'contained' : 'outlined'}
            color={insertAnchor ? 'primary' : 'inherit'}
            disabled={formulaLocked}
            endIcon={<ChevronDown size={13} />}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              setRange(getCurrentRange());
              setPendingFavorite(null);
              setInsertAnchor(insertAnchor ? null : e.currentTarget);
            }}
            sx={{ px: 0.75, minWidth: 0 }}
          >
            {t('methods:processing.equationEditor.insertButton')}
          </Button>
        ) : (
          <>
            <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />
            {QUICK_OPERATORS.map((tok) => (
              <Button
                key={tok}
                size="small"
                variant="outlined"
                color="inherit"
                disabled={formulaLocked}
                aria-label={t('methods:processing.equationEditor.insertOperatorAria', { token: tok })}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleOperatorClick(tok)}
                sx={{ minWidth: 26, px: 0.5, fontFamily: 'var(--wb-mono-font)' }}
              >
                {tok === '-' ? '−' : tok === '*' ? '×' : tok === '/' ? '÷' : tok}
              </Button>
            ))}
          </>
        )}

        <Box sx={{ flex: 1, minWidth: 4 }} />

        <Tooltip title={t('methods:processing.equationEditor.shortcutsTooltip')}>
          <IconButton size="small" aria-label={t('methods:processing.equationEditor.shortcutsAria')} sx={{ p: 0.35, color: 'var(--wb-muted)' }}>
            <HelpCircle size={14} />
          </IconButton>
        </Tooltip>

        <Tooltip title={t('methods:processing.equationEditor.validateSyntaxTooltip')}>
          <span>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={readOnly}
              startIcon={<CheckCircle2 size={13} />}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCheckSyntax}
              sx={{ px: 0.75, minWidth: 0 }}
            >
              {t('methods:processing.equationEditor.checkButton')}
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
                label={t('methods:processing.equationEditor.yvalTargetLabel')}
                value={yvalTarget}
                options={['All', 'Sample', 'Blank', 'Control'].map((v) => ({ value: v, label: `[${v}]` }))}
                onChange={setYvalTarget}
              />
            </Box>
            <Box sx={{ flex: 1, minWidth: 110 }}>
              <FormInput
                label={t('methods:processing.equationEditor.yvalPositionLabel', { unit: xShort })}
                placeholder={t('methods:processing.equationEditor.yvalPositionPlaceholder', {
                  value: Math.round((ctx.xRange[0] + ctx.xRange[1]) / 2),
                })}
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
              {t('methods:processing.equationEditor.insertButton')}
            </Button>
            <Button size="small" variant="outlined" color="inherit" onClick={() => setYvalOpen(false)}>
              {t('common:actions.cancel')}
            </Button>
          </Stack>

          {ctx.isDiscrete && method.dataCollection.wavelengths.length > 0 ? (
            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Typography variant="caption" color="text.secondary">
                {t('methods:processing.equationEditor.methodWavelengths')}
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
              {t('methods:processing.equationEditor.rangeLabel', {
                start: ctx.xRange[0],
                end: ctx.xRange[1],
                unit: xShort,
              })}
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
        aria-label={t('methods:processing.equationEditor.formulaAria')}
        aria-expanded={formulaLocked ? undefined : completions.length > 0}
        aria-controls={completions.length > 0 ? `${idPrefix}${listboxId}` : undefined}
        aria-invalid={showFormulaError}
        placeholder={t('methods:processing.equationEditor.formulaPlaceholder')}
        onSelect={() => setRange(getCurrentRange())}
        onKeyDown={handleTextareaKeyDown}
        onBlur={() => {
          setCompleting(false);
          onMarkInteracted?.();
        }}
        onChange={(e) => {
          const val = e.target.value;
          setCheckFeedback(null);
          onMarkInteracted?.();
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
          borderColor: showFormulaError ? 'var(--wb-danger)' : 'var(--wb-rule-strong)',
          borderRadius: 'var(--wb-radius)',
          outline: 'none',
          '&:focus': {
            borderColor: showFormulaError ? 'var(--wb-danger)' : 'var(--wb-accent)',
            boxShadow: '0 0 0 2px color-mix(in srgb, var(--wb-accent) 18%, transparent)',
          },
        }}
      />

      {completions.length > 0 && (
        <Paper
          variant="outlined"
          sx={{ borderColor: 'var(--wb-rule-strong)', maxHeight: 168, overflowY: 'auto' }}
        >
          <List id={`${idPrefix}${listboxId}`} role="listbox" aria-label={t('methods:processing.equationEditor.completionsAria')} dense disablePadding>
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
                <IconButton size="small" aria-label={t('methods:processing.equationEditor.functionHelpAria', { name: activeHint.fn.name })} sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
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

      {/* Single concise inline diagnostic line (never duplicates the whole formula in a second box) */}
      {firstDiag ? (
        <Stack
          direction="row"
          spacing={0.75}
          sx={{
            px: 1,
            py: 0.55,
            borderRadius: 'var(--wb-radius)',
            bgcolor: 'var(--wb-danger-bg)',
            border: '1px solid var(--wb-danger)',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography variant="caption" sx={{ color: 'var(--wb-danger)', fontWeight: 600 }}>
            {firstDiag.message}
          </Typography>
          {firstDiag.start !== undefined && (
            <Button
              size="small"
              variant="text"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectDiagnosticSpan(firstDiag.start, firstDiag.length)}
              sx={{
                minHeight: 20,
                py: 0,
                px: 0.5,
                flexShrink: 0,
                color: 'var(--wb-danger)',
                fontSize: typography.labelSm.fontSize,
              }}
            >
              {t('methods:processing.equationEditor.locateAction')}
            </Button>
          )}
        </Stack>
      ) : hasEmptyError ? (
        <Typography variant="caption" sx={{ color: 'var(--wb-danger)', fontWeight: 500 }}>
          {t('methods:processing.equationEditor.emptyFormulaError')}
        </Typography>
      ) : checkFeedback ? (
        <Typography
          variant="caption"
          sx={{
            color:
              checkFeedback.tone === 'success'
                ? 'var(--wb-good)'
                : checkFeedback.tone === 'warning'
                  ? 'var(--wb-warn)'
                  : 'var(--wb-danger)',
            fontWeight: 500,
          }}
        >
          {checkFeedback.text}
        </Typography>
      ) : p.content.trim() ? (
        <Typography variant="caption" sx={{ color: 'var(--wb-good)', fontWeight: 500 }}>
          {t('methods:processing.equationEditor.syntaxValid')}
        </Typography>
      ) : null}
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
          label={t('methods:processing.equationEditor.columnTab.columnNameLabel')}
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
          label={t('methods:processing.equationEditor.columnTab.unitsLabel')}
          placeholder={t('methods:processing.equationEditor.columnTab.unitsPlaceholder')}
          disabled={readOnly}
          value={res.unit}
          onChange={(e) =>
            updateEquation((eq) => {
              eq.params.equationResult.unit = e.target.value;
            })
          }
        />

        <FormField label={t('methods:processing.equationEditor.columnTab.textColorLabel')} disabled={readOnly}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {TEXT_SWATCHES.map((sw) => {
              const selected = res.color === sw.value;
              return (
                <Tooltip key={sw.label} title={sw.label}>
                  <Box
                    component="button"
                    type="button"
                    disabled={readOnly}
                    aria-label={t('methods:processing.equationEditor.columnTab.setTextColorAria', { label: sw.label })}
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
          label={t('methods:processing.equationEditor.columnTab.numberPrecisionLabel')}
          disabled={readOnly}
          value={ds.mode}
          options={[
            { value: 'SignificantFigure', label: t('methods:processing.equationEditor.columnTab.sigFigs') },
            { value: 'DecimalPlace', label: t('methods:processing.equationEditor.columnTab.decPlaces') },
          ]}
          onChange={(mode) => updateDecimal({ mode })}
        />

        <FormSelect<number>
          label={
            ds.mode === 'SignificantFigure'
              ? t('methods:processing.equationEditor.columnTab.sigFigs')
              : t('methods:processing.equationEditor.columnTab.decPlaces')
          }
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
            {t('methods:processing.equationEditor.columnTab.targetTablePrefix')}{' '}
            <strong>
              {p.targetTable === 'Pending'
                ? t('methods:processing.equationEditor.columnTab.pendingResolution')
                : p.targetTable}
            </strong>
          </Typography>
          {p.targetTable === 'Pending' && (
            <Tooltip title={t('methods:processing.equationEditor.columnTab.targetTableTooltip')}>
              <Box component="span" sx={{ display: 'inline-flex', color: 'var(--wb-muted)', cursor: 'help' }}>
                <HelpCircle size={13} aria-label={t('methods:processing.equationEditor.columnTab.targetTableAria')} />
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
          label={t('methods:processing.equationEditor.conditionalTab.actionLabel')}
          disabled={readOnly}
          value={action.actionType}
          options={ACTION_TYPE_OPTIONS.map((opt) => ({
            value: opt.value,
            label: t(`methods:processing.equationEditor.conditionalTab.actions.${opt.value}`),
          }))}
          onChange={(val) => patchAction({ actionType: val })}
        />

        {!textDisabled && (
          <FormInput
            label={
              action.actionType === 'ReplaceWithText'
                ? t('methods:processing.equationEditor.conditionalTab.replacementText')
                : t('methods:processing.equationEditor.conditionalTab.appendedText')
            }
            placeholder={t('methods:processing.equationEditor.conditionalTab.extraPlaceholder')}
            disabled={readOnly}
            value={action.extra}
            onChange={(e) => patchAction({ extra: e.target.value })}
          />
        )}

        {action.actionType !== 'None' && (
          <>
            <FormField label={t('methods:processing.equationEditor.conditionalTab.semanticHighlight')} disabled={readOnly}>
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
                        aria-label={t('methods:processing.equationEditor.conditionalTab.branchFillAria', {
                          title,
                          label: sw.label,
                        })}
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
              label={t('methods:processing.equationEditor.conditionalTab.applyToRow')}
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
      return validLower.has(trimmed.toLowerCase())
        ? false
        : t('methods:processing.equationEditor.conditionalTab.unknownVariable', { name: trimmed, label });
    };
    const condOpLabels: Record<ConditionOperator, string> = {
      '<>': t('methods:processing.equationEditor.conditionalTab.operators.neq'),
      '<=': t('methods:processing.equationEditor.conditionalTab.operators.lte'),
      '>=': t('methods:processing.equationEditor.conditionalTab.operators.gte'),
      '<': t('methods:processing.equationEditor.conditionalTab.operators.lt'),
      '>': t('methods:processing.equationEditor.conditionalTab.operators.gt'),
      '=': t('methods:processing.equationEditor.conditionalTab.operators.eq'),
      Between: t('methods:processing.equationEditor.conditionalTab.operators.Between'),
      NotBetween: t('methods:processing.equationEditor.conditionalTab.operators.NotBetween'),
    };
    const targetVarLabel = t('methods:processing.equationEditor.conditionalTab.targetVariable');
    const criterion1Label = needsSecond
      ? t('methods:processing.equationEditor.conditionalTab.criterion1')
      : t('methods:processing.equationEditor.conditionalTab.criterion');
    const criterion2Label = t('methods:processing.equationEditor.conditionalTab.criterion2');

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {t('methods:processing.equationEditor.conditionalTab.ifCondition')}
          </Typography>

          <ConditionOperandField
            id={`${idPrefix}proc-${step.id}-condition`}
            label={targetVarLabel}
            disabled={readOnly}
            value={cond.condition}
            options={numericVarNames}
            error={operandErr(cond.condition, targetVarLabel)}
            onChange={(v) => patchCond({ condition: v })}
          />

          <FormSelect<ConditionOperator>
            label={t('methods:processing.equationEditor.conditionalTab.operator')}
            disabled={readOnly}
            value={cond.operator}
            options={CONDITION_OPERATORS.map((op) => ({ value: op.value, label: condOpLabels[op.value] }))}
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
              label={criterion1Label}
              disabled={readOnly}
              value={cond.value1}
              options={numericVarNames}
              placeholder="e.g., 1.80"
              error={operandErr(cond.value1, criterion1Label)}
              onChange={(v) => patchCond({ value1: v })}
            />

            {needsSecond && (
              <ConditionOperandField
                id={`${idPrefix}proc-${step.id}-condition-v2`}
                label={criterion2Label}
                disabled={readOnly}
                value={cond.value2}
                options={numericVarNames}
                placeholder="e.g., 2.00"
                error={operandErr(cond.value2, criterion2Label)}
                onChange={(v) => patchCond({ value2: v })}
              />
            )}
          </Box>
        </Paper>

        {renderActionEditor('trueAction', t('methods:processing.equationEditor.conditionalTab.thenTitle'))}
        {renderActionEditor('falseAction', t('methods:processing.equationEditor.conditionalTab.elseTitle'))}
      </Box>
    );
  };

  const renderStudioLiveResults = () => {
    const unitLabel = p.equationResult.unit.trim();
    const userColor =
      themeMode === 'dark' && p.equationResult.color.toLowerCase() === colors.light.onSurface.toLowerCase()
        ? 'var(--wb-text)'
        : p.equationResult.color || 'var(--wb-text)';
    const hasImportedRef = p.spectra.some((b) => {
      const rec = referenceSpectra.find((r) => r.id === b.spectrumId);
      return (rec?.source ?? b.source) === 'ImportedFile';
    });
    const downstreamDeps = studioShadow?.downstreamDependents ?? [];

    return (
      <Box
        sx={{
          borderTop: '1px solid var(--wb-rule)',
          bgcolor: 'var(--wb-subtle)',
          display: 'flex',
          flexDirection: 'column',
          flex: studioResultsExpanded ? '1 1 auto' : '0 0 auto',
          maxHeight: studioResultsExpanded ? '100%' : 220,
          minHeight: 132,
          overflow: 'hidden',
        }}
      >
        <Stack
          direction="row"
          sx={{
            px: 1.5,
            py: 0.6,
            borderBottom: '1px solid var(--wb-rule)',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 0.75,
          }}
        >
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0, flexWrap: 'wrap' }}>
            <Typography variant="caption" sx={{ fontWeight: 600 }} noWrap>
              {t('methods:processing.equationEditor.studio.liveResultsHeading')}{unitLabel ? ` (${unitLabel})` : ''}
            </Typography>
            <span className="wb-pill">{t('methods:processing.equationEditor.studio.pillSynthetic')}</span>
            {hasImportedRef && <span className="wb-pill">{t('methods:processing.equationEditor.studio.pillImportedRef')}</span>}
          </Stack>
          <Tooltip
            title={
              studioResultsExpanded
                ? t('methods:processing.equationEditor.studio.restoreResultsTooltip')
                : t('methods:processing.equationEditor.studio.expandResultsTooltip')
            }
          >
            <IconButton
              size="small"
              aria-label={
                studioResultsExpanded
                  ? t('methods:processing.equationEditor.studio.restoreResultsAria')
                  : t('methods:processing.equationEditor.studio.expandResultsTooltip')
              }
              onClick={() => setStudioResultsExpanded((v) => !v)}
              sx={{ p: 0.25, color: 'var(--wb-muted)' }}
            >
              {studioResultsExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </IconButton>
          </Tooltip>
        </Stack>

        <Box sx={{ p: 1, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {!activeStep.enabled ? (
            <Typography variant="caption" color="text.secondary">
              {t('methods:processing.equationEditor.studio.stepDisabledNotice')}
            </Typography>
          ) : firstDiag ? (
            <Typography variant="caption" sx={{ color: 'var(--wb-danger)' }}>
              {t('methods:processing.equationEditor.studio.invalidFormula', { message: firstDiag.message })}
            </Typography>
          ) : previewRows.length === 0 ? (
            <Typography variant="caption" color="text.secondary">
              {t('methods:processing.equationEditor.studio.noSampleRows')}
            </Typography>
          ) : (
            <>
              {previewRows.slice(0, 8).map((row) => {
                const cell = row.equations.find((e) => e.stepId === step.id);
                const tone = cell?.format.fillTone ?? '';
                const toneAccent = resolveConditionAccent(tone, themeMode);
                const valColor = cell?.format.active && toneAccent ? toneAccent : userColor;
                return (
                  <Paper
                    key={row.sampleId}
                    variant="outlined"
                    sx={{
                      px: 1,
                      py: 0.45,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                      borderColor: 'var(--wb-rule)',
                      bgcolor: resolveConditionSurface(tone, themeMode) || 'var(--wb-surface)',
                    }}
                  >
                    <Typography variant="body2" noWrap sx={{ fontWeight: 500, fontSize: typography.bodySm.fontSize }}>
                      {row.sampleId}
                    </Typography>
                    <Tooltip
                      title={cell?.rawNumber === null && cell.errorReason ? cell.errorReason : ''}
                      disableHoverListener={!(cell?.rawNumber === null && cell.errorReason)}
                    >
                      <Stack
                        direction="row"
                        spacing={0.4}
                        sx={{
                          alignItems: 'center',
                          flexShrink: 0,
                          cursor: cell?.rawNumber === null && cell.errorReason ? 'help' : undefined,
                        }}
                      >
                        {cell?.format.active && <ResultToneIcon tone={tone} mode={themeMode} />}
                        <Typography
                          variant="body2"
                          className="tabular-nums"
                          sx={{
                            fontWeight: 600,
                            fontSize: typography.bodySm.fontSize,
                            color: valColor,
                          }}
                        >
                          {cell?.displayText ?? 'N/A'}
                        </Typography>
                      </Stack>
                    </Tooltip>
                  </Paper>
                );
              })}
              {previewRows.length > 8 && (
                <Typography variant="caption" color="text.secondary" className="tabular-nums">
                  {t('methods:processing.equationEditor.studio.showingSubset', { total: previewRows.length })}
                </Typography>
              )}
              {downstreamDeps.length > 0 && (
                <Box
                  sx={{
                    mt: 0.5,
                    pt: 0.6,
                    borderTop: '1px dashed var(--wb-rule)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.35,
                  }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    {t('methods:processing.equationEditor.studio.downstreamImpact', { count: downstreamDeps.length })}
                  </Typography>
                  {downstreamDeps.map((dep) => {
                    const firstRow = previewRows[0];
                    const depCell = firstRow?.equations.find((e) => e.stepId === dep.id);
                    const depError = depCell?.rawNumber === null && depCell.errorReason;
                    return (
                      <Stack
                        key={dep.id}
                        direction="row"
                        spacing={0.75}
                        sx={{ alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}
                      >
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {dep.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          className="tabular-nums"
                          sx={{
                            fontWeight: 600,
                            flexShrink: 0,
                            color: depError ? 'var(--wb-danger)' : 'var(--wb-text)',
                          }}
                        >
                          {depError ? t('methods:processing.equationEditor.studio.invalidValue') : depCell?.displayText ?? '—'}
                        </Typography>
                      </Stack>
                    );
                  })}
                </Box>
              )}
            </>
          )}
        </Box>
      </Box>
    );
  };

  const studioGridColumns =
    studioLeftOpen && studioRightOpen
      ? 'minmax(185px, 235px) minmax(280px, 1.35fr) minmax(250px, 320px)'
      : studioLeftOpen && !studioRightOpen
        ? 'minmax(185px, 235px) minmax(0, 1fr)'
        : !studioLeftOpen && studioRightOpen
          ? 'minmax(0, 1fr) minmax(250px, 320px)'
          : 'minmax(0, 1fr)';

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
          <Tab value="formula" label={t('methods:processing.equationEditor.tabs.formula')} />
          <Tab value="column" label={t('methods:processing.equationEditor.tabs.column')} />
          <Tab value="conditional" label={t('methods:processing.equationEditor.tabs.conditional')} />
        </Tabs>

        <Tooltip title={t('methods:processing.equationEditor.expandStudioTooltip')}>
          <Button
            ref={expandBtnRef}
            size="small"
            variant="text"
            color="inherit"
            startIcon={<Maximize2 size={12} />}
            onClick={handleOpenStudio}
            sx={{
              fontSize: typography.labelSm.fontSize,
              minHeight: 24,
              px: 0.75,
              flexShrink: 0,
              whiteSpace: 'nowrap',
            }}
          >
            {t('methods:processing.equationEditor.expandButton')}
          </Button>
        </Tooltip>
      </Stack>

      {/* Suspend inline form inputs while wide studio is open to guarantee globally unique DOM IDs */}
      {!studioOpen ? (
        <>
          {activeTab === 'formula' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {renderIdentityFields('')}
              {renderFormulaEditorCore(4, inlineTextareaRef, '', false)}
            </Box>
          )}

          {activeTab === 'column' && renderColumnTab('')}
          {activeTab === 'conditional' && renderConditionalTab('')}
        </>
      ) : (
        <Typography variant="body2" color="text.secondary">
          {t('methods:processing.equationEditor.editingInStudio')}
        </Typography>
      )}

      {/* Inline On-Demand Insert Popover (Variables, Functions, Operators, Favorites) */}
      <Popover
        open={Boolean(insertAnchor) && !studioOpen}
        anchorEl={insertAnchor}
        onClose={() => {
          setInsertAnchor(null);
          setPendingFavorite(null);
          requestAnimationFrame(() => inlineTextareaRef.current?.focus());
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              width: 'min(360px, 90vw)',
              p: 1,
              display: 'flex',
              flexDirection: 'column',
              gap: 0.75,
              border: '1px solid var(--wb-rule-strong)',
            },
          },
        }}
      >
        <Tabs
          value={insertTab}
          variant="fullWidth"
          onChange={(_, v: 'variables' | 'functions' | 'operators' | 'favorites') => {
            setInsertTab(v);
            setPendingFavorite(null);
          }}
          sx={{
            minHeight: 28,
            borderBottom: '1px solid var(--wb-rule)',
            '& .MuiTab-root': { minHeight: 28, minWidth: 0, py: 0.25, px: 0.5, fontSize: typography.labelSm.fontSize },
          }}
        >
          <Tab value="variables" label={t('methods:processing.equationEditor.insertTabs.variables')} />
          <Tab value="functions" label={t('methods:processing.equationEditor.insertTabs.functions')} />
          <Tab value="operators" label={t('methods:processing.equationEditor.insertTabs.operators')} />
          <Tab value="favorites" label={t('methods:processing.equationEditor.insertTabs.favorites')} />
        </Tabs>

        {insertTab === 'variables' && (
          <>
            <FormInput
              ariaLabel={t('methods:processing.equationEditor.searchVariablesAria')}
              placeholder={t('methods:processing.equationEditor.searchVariablesPlaceholder')}
              value={variableSearch}
              onChange={(e) => setVariableSearch(e.target.value)}
            />
            {renderVariableGroups(240, true)}
          </>
        )}

        {insertTab === 'functions' && (
          <>
            <FormInput
              ariaLabel={t('methods:processing.equationEditor.searchFunctionsAria')}
              placeholder={t('methods:processing.equationEditor.searchFunctionsPlaceholder')}
              value={functionSearch}
              onChange={(e) => setFunctionSearch(e.target.value)}
            />
            {renderFunctionCategoryBar()}
            {renderFunctionList(210, true)}
          </>
        )}

        {insertTab === 'operators' && (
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
                    onClick={() => handleOperatorClick(op.token, true)}
                    sx={{ minWidth: 34, px: 0.75, fontFamily: 'var(--wb-mono-font)', fontSize: typography.code.fontSize }}
                  >
                    {op.display}
                  </Button>
                </span>
              </Tooltip>
            ))}
          </Stack>
        )}

        {insertTab === 'favorites' && (
          <Stack spacing={0.5} sx={{ maxHeight: 240, overflowY: 'auto' }}>
            {renderFavoriteConfirmBanner()}
            {favoriteEquations.length === 0 ? (
              <Typography variant="caption" color="text.secondary">
                {t('methods:processing.equationEditor.noFavoriteTemplates')}
              </Typography>
            ) : (
              favoriteEquations.map((fav) => (
                <Button
                  key={fav.id}
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={readOnly}
                  onClick={() => requestApplyFavorite(fav)}
                  sx={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: typography.labelSm.fontSize }}
                >
                  {fav.name}
                </Button>
              ))
            )}
          </Stack>
        )}
      </Popover>

      {/* Expanded 3-Column Equation Studio Dialog */}
      <Dialog
        open={studioOpen}
        onClose={handleRequestCloseStudio}
        maxWidth={false}
        slotProps={{
          paper: {
            sx: studioMaximized
              ? {
                  width: '100vw',
                  height: '100vh',
                  maxHeight: '100vh',
                  m: 0,
                  borderRadius: 0,
                  display: 'flex',
                  flexDirection: 'column',
                }
              : {
                  width: 'min(1200px, 96vw)',
                  height: 'min(780px, 92vh)',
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
            gap: 1,
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Typography variant="h3" component="span" noWrap>
              {t('methods:processing.equationEditor.studio.title', { name: p.name || p.variableName })}
            </Typography>
            <span className="wb-pill">
              {chain === 'preProcessChain'
                ? t('methods:processing.equationEditor.studio.preProcessing')
                : t('methods:processing.equationEditor.studio.postProcessing')}
            </span>
          </Stack>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
            <Tooltip
              title={
                studioLeftOpen
                  ? t('methods:processing.equationEditor.studio.hideVars')
                  : t('methods:processing.equationEditor.studio.showVars')
              }
            >
              <IconButton
                size="small"
                aria-label={
                  studioLeftOpen
                    ? t('methods:processing.equationEditor.studio.hideVars')
                    : t('methods:processing.equationEditor.studio.showVars')
                }
                onClick={() => setStudioLeftOpen((v) => !v)}
              >
                {studioLeftOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
              </IconButton>
            </Tooltip>
            <Tooltip
              title={
                studioRightOpen
                  ? t('methods:processing.equationEditor.studio.hideRight')
                  : t('methods:processing.equationEditor.studio.showRight')
              }
            >
              <IconButton
                size="small"
                aria-label={
                  studioRightOpen
                    ? t('methods:processing.equationEditor.studio.hideRight')
                    : t('methods:processing.equationEditor.studio.showRight')
                }
                onClick={() => setStudioRightOpen((v) => !v)}
              >
                {studioRightOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
              </IconButton>
            </Tooltip>
            <Tooltip
              title={
                studioMaximized
                  ? t('methods:processing.equationEditor.studio.restoreWindowTooltip')
                  : t('methods:processing.equationEditor.studio.maximizeTooltip')
              }
            >
              <IconButton
                size="small"
                aria-label={
                  studioMaximized
                    ? t('methods:processing.equationEditor.studio.restoreWindowAria')
                    : t('methods:processing.equationEditor.studio.maximizeTooltip')
                }
                onClick={() => setStudioMaximized((v) => !v)}
              >
                {studioMaximized ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </IconButton>
            </Tooltip>
            <IconButton
              size="small"
              aria-label={t('methods:processing.equationEditor.studio.closeAria')}
              onClick={handleRequestCloseStudio}
            >
              <X size={16} />
            </IconButton>
          </Stack>
        </DialogTitle>

        <DialogContent
          sx={{
            p: 0,
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: studioGridColumns,
            overflow: 'hidden',
          }}
        >
          {studioLeftOpen && (
            <Box
              sx={{
                p: 1.5,
                borderRight: '1px solid var(--wb-rule)',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                minHeight: 0,
              }}
            >
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('methods:processing.equationEditor.studio.variablesHeading')}
              </Typography>
              <FormInput
                ariaLabel={t('methods:processing.equationEditor.searchVariablesAria')}
                placeholder={t('methods:processing.equationEditor.searchVariablesPlaceholder')}
                value={variableSearch}
                onChange={(e) => setVariableSearch(e.target.value)}
              />
              {renderVariableGroups(380)}

              <Divider />

              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('methods:processing.equationEditor.studio.favoritesHeading', { count: favoriteEquations.length })}
              </Typography>
              {renderFavoriteConfirmBanner()}
              <Stack spacing={0.5}>
                {favoriteEquations.map((fav) => (
                  <Button
                    key={fav.id}
                    size="small"
                    variant="outlined"
                    color="inherit"
                    disabled={readOnly}
                    onClick={() => requestApplyFavorite(fav)}
                    sx={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: typography.labelSm.fontSize }}
                  >
                    {fav.name}
                  </Button>
                ))}
              </Stack>
            </Box>
          )}

          <Box sx={{ containerType: 'inline-size', p: 1.5, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.25, minHeight: 0 }}>
            {renderIdentityFields('studio-')}
            {renderFormulaEditorCore(6, studioTextareaRef, 'studio-', true)}
            <Divider />
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('methods:processing.equationEditor.studio.functionLibraryHeading', {
                  filtered: filteredFunctions.length,
                  total: EQUATION_FUNCTIONS.length,
                })}
              </Typography>
              <Box sx={{ width: 165 }}>
                <FormInput
                  ariaLabel={t('methods:processing.equationEditor.searchFunctionsAria')}
                  placeholder={t('methods:processing.equationEditor.searchFunctionsPlaceholder')}
                  value={functionSearch}
                  onChange={(e) => setFunctionSearch(e.target.value)}
                />
              </Box>
            </Stack>
            {renderFunctionCategoryBar()}
            {renderFunctionList(210)}
          </Box>

          {studioRightOpen && (
            <Box
              sx={{
                containerType: 'inline-size',
                borderLeft: '1px solid var(--wb-rule)',
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                overflow: 'hidden',
              }}
            >
              {!studioResultsExpanded && (
                <Box sx={{ p: 1.5, flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                  <FormSegmented<'column' | 'conditional'>
                    label={t('methods:processing.equationEditor.studio.outputSettingsLabel')}
                    value={studioRightTab}
                    options={[
                      { value: 'column', label: t('methods:processing.equationEditor.tabs.column') },
                      { value: 'conditional', label: t('methods:processing.equationEditor.tabs.conditional') },
                    ]}
                    onChange={setStudioRightTab}
                  />

                  {studioRightTab === 'column' && renderColumnTab('studio-')}
                  {studioRightTab === 'conditional' && renderConditionalTab('studio-')}
                </Box>
              )}

              {renderStudioLiveResults()}
            </Box>
          )}
        </DialogContent>

        <DialogActions
          sx={{
            px: 2,
            py: 1,
            borderTop: '1px solid var(--wb-rule)',
            bgcolor: 'var(--wb-subtle)',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Box sx={{ minWidth: 0, flex: 1 }}>
            {studioApplyError ? (
              <Typography variant="caption" role="alert" sx={{ color: 'var(--wb-danger)', fontWeight: 600 }}>
                {studioApplyError}
              </Typography>
            ) : readOnly ? (
              <Typography variant="caption" color="text.secondary">
                {t('methods:processing.equationEditor.studio.readOnlyMethod')}
              </Typography>
            ) : isStudioDirty ? (
              <Typography variant="caption" color="text.secondary">
                {t('methods:processing.equationEditor.studio.unappliedChanges')}
                {studioShadow && studioShadow.renamedCount > 0
                  ? t('methods:processing.equationEditor.studio.refsWillUpdateSuffix', {
                      count: studioShadow.renamedCount,
                    })
                  : ''}
              </Typography>
            ) : (
              <Typography variant="caption" color="text.secondary">
                {t('methods:processing.equationEditor.studio.editsStayHint')}
              </Typography>
            )}
          </Box>
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
            {readOnly ? (
              <Button variant="contained" onClick={closeStudioAndRestoreFocus}>
                {t('common:actions.close')}
              </Button>
            ) : (
              <>
                <Button variant="outlined" color="inherit" onClick={handleCancelStudio}>
                  {t('common:actions.cancel')}
                </Button>
                <Button variant="contained" onClick={handleApplyStudio}>
                  {t('methods:processing.equationEditor.studio.apply')}
                </Button>
              </>
            )}
          </Stack>
        </DialogActions>
      </Dialog>

      {/* Unsaved Studio changes confirmation dialog */}
      <Dialog
        open={discardConfirmOpen}
        onClose={() => setDiscardConfirmOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>{t('methods:processing.equationEditor.studio.discardDialog.title')}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {t('methods:processing.equationEditor.studio.discardDialog.body')}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 2, py: 1 }}>
          <Button variant="outlined" color="inherit" autoFocus onClick={() => setDiscardConfirmOpen(false)}>
            {t('methods:processing.equationEditor.studio.discardDialog.keepEditing')}
          </Button>
          <Button variant="contained" color="error" onClick={closeStudioAndRestoreFocus}>
            {t('methods:processing.equationEditor.studio.discardDialog.discardChanges')}
          </Button>
        </DialogActions>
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
          const cur = range;
          const caret = cur.start + names.length;
          pendingSelectionRef.current = { start: caret, end: caret };
          setRange({ start: caret, end: caret });
          setCompleting(false);
          setCheckFeedback(null);
          onMarkInteracted?.();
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
