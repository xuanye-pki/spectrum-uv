import { useId, type ChangeEventHandler, type FocusEventHandler, type KeyboardEventHandler, type ReactNode } from 'react';
import { InputAdornment, OutlinedInput, type SxProps, type Theme } from '@mui/material';
import { FormField } from './FormField';

export interface FormInputProps {
  id?: string;
  name?: string;
  label?: string;
  ariaLabel?: string;
  type?: string;
  value: string | number;
  onChange: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onFocus?: FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onBlur?: FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  autoFocus?: boolean;
  multiline?: boolean;
  rows?: number;
  minRows?: number;
  maxRows?: number;
  numeric?: boolean;
  mono?: boolean;
  unit?: string;
  prefix?: string;
  startIcon?: ReactNode;
  endAction?: ReactNode;
  error?: boolean | string;
  hint?: string;
  tooltip?: string;
  meta?: ReactNode;
  min?: number;
  max?: number;
  maxLength?: number;
  step?: number | 'any';
  autoComplete?: string;
  spellCheck?: boolean;
  autoCorrect?: string;
  autoCapitalize?: string;
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
  fullWidth?: boolean;
  sx?: SxProps<Theme>;
  inputSx?: SxProps<Theme>;
}

export function FormInput({
  id,
  name,
  label,
  ariaLabel,
  type = 'text',
  value,
  onChange,
  onFocus,
  onBlur,
  onKeyDown,
  placeholder,
  disabled,
  readOnly,
  required,
  autoFocus,
  multiline,
  rows,
  minRows,
  maxRows,
  numeric,
  mono,
  unit,
  prefix,
  startIcon,
  endAction,
  error,
  hint,
  tooltip,
  meta,
  min,
  max,
  maxLength,
  step,
  autoComplete,
  spellCheck,
  autoCorrect,
  autoCapitalize,
  enterKeyHint,
  fullWidth = true,
  sx,
  inputSx,
}: FormInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const hasError = Boolean(error);
  const errorMessage = typeof error === 'string' && error.trim() ? error : undefined;
  const isNumeric = numeric ?? type === 'number';
  const describedBy = errorMessage ? errorId : hint ? hintId : undefined;

  const startAdornment = prefix ? (
    <InputAdornment position="start" className="wb-prefix-slot">
      {prefix}
    </InputAdornment>
  ) : startIcon ? (
    <InputAdornment position="start" sx={{ mr: 0.75, color: 'var(--wb-muted)' }}>
      {startIcon}
    </InputAdornment>
  ) : undefined;

  const endAdornment = unit ? (
    <InputAdornment position="end" className="wb-unit-slot">
      {unit}
    </InputAdornment>
  ) : endAction ? (
    <InputAdornment position="end" sx={{ ml: 0.5 }}>
      {endAction}
    </InputAdornment>
  ) : undefined;

  const mergedInputSx = !label && sx
    ? [...(Array.isArray(inputSx) ? inputSx : inputSx ? [inputSx] : []), ...(Array.isArray(sx) ? sx : [sx])]
    : inputSx;

  const control = (
    <OutlinedInput
      id={inputId}
      name={name}
      type={type}
      size="small"
      fullWidth={fullWidth}
      value={value}
      onChange={onChange}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      autoFocus={autoFocus}
      multiline={multiline}
      rows={rows}
      minRows={minRows}
      maxRows={maxRows}
      error={hasError}
      notched={false}
      startAdornment={startAdornment}
      endAdornment={endAdornment}
      className={isNumeric ? 'tabular-nums' : undefined}
      slotProps={{
        input: {
          min,
          max,
          maxLength,
          step,
          autoComplete,
          spellCheck: spellCheck ?? (mono || isNumeric ? false : undefined),
          autoCorrect,
          autoCapitalize,
          enterKeyHint,
          'aria-label': !label ? ariaLabel : undefined,
          'aria-invalid': hasError || undefined,
          'aria-describedby': describedBy,
          style: {
            textAlign: isNumeric ? 'right' : undefined,
            fontFamily: mono ? 'var(--wb-mono-font)' : undefined,
          },
        },
      }}
      sx={mergedInputSx}
    />
  );

  if (!label) {
    return control;
  }

  return (
    <FormField
      label={label}
      htmlFor={inputId}
      required={required}
      disabled={disabled}
      tooltip={tooltip}
      meta={meta}
      error={error}
      errorId={errorId}
      hint={hint}
      hintId={hintId}
      sx={sx}
    >
      {control}
    </FormField>
  );
}
