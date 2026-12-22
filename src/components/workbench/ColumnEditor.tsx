import { useState, useRef, useEffect } from 'react';
import { Box, Button, Checkbox, FormControlLabel, IconButton, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, Star, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ColumnSchema, type SampleColumn, type TableFormat } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { activeColumns, columnsError, formatValue, isColumnProtected } from '@/utils/sampleTable';
import { FormInput, FormSelect } from '@/components/form';

const storageKey = 'sample-column-favorites';
function favorites(): SampleColumn[] {
  try {
    return ColumnSchema.array().parse(JSON.parse(localStorage.getItem(storageKey) || '[]')).filter(c => c.kind !== 'System' && c.kind !== 'Equation' && !columnsError([c]));
  } catch {
    return [];
  }
}

interface Props {
  selected: string;
  select: (key: string) => void;
  format: TableFormat;
  changer: boolean;
  readOnly: boolean;
  onChange: (columns: SampleColumn[]) => void;
}

export function ColumnEditor({ selected, select, format, changer, readOnly, onChange }: Props) {
  const { t } = useTranslation('methods');
  const selectedRow = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [saved, setSaved] = useState(favorites);
  const list = activeColumns(format, changer);
  const c = list.find(item => item.key === selected) ?? list[0];
  const index = list.indexOf(c);
  const custom = c.kind !== 'System' && c.kind !== 'Equation';
  const tag = c.kind === 'Sample Tag';
  const hasTag = list.some(item => item.kind === 'Sample Tag');
  const update = (patch: Partial<SampleColumn>) =>
    onChange(format.columns.map(item => item === c ? { ...item, ...patch } : item));
  const move = (from: number, to: number) => {
    if (readOnly || from < 2 || to < 2 || from === to || to >= list.length) return;
    const reordered = [...list];
    reordered.splice(to, 0, ...reordered.splice(from, 1));
    let i = 0;
    onChange(format.columns.map(column => list.includes(column) ? reordered[i++] : column));
    select(list[from].key);
  };
  const add = (item: SampleColumn) => {
    const key = crypto.randomUUID();
    onChange([...format.columns, { ...item, key }]);
    select(key);
    setAnchor(null);
  };
  const normalized = (name: string) => name.trim().toLowerCase();
  const matches = (item: SampleColumn) => normalized(item.name) === normalized(c.name);
  const favorite = saved.some(matches);
  const toggleFavorite = () => {
    const next = favorite ? saved.filter(item => !matches(item)) : [...saved, { ...c, name: c.name.trim() }];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
    } catch {
      useWorkbenchStore.getState().notify(t('columnEditor.saveFavoriteError'), 'error');
    }
  };
  return <>
    <Stack sx={{ minWidth: 0 }}>
      <Stack direction="row" sx={{ mb: 1 }}>
        <Button disabled={readOnly} startIcon={<Plus size={16} />} onClick={e => setAnchor(e.currentTarget)}>{t('columnEditor.addColumn')}</Button>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
          {(['Data Entry', 'Text Selection', 'Sample Tag'] as const).map(kind =>
            <MenuItem key={kind} disabled={kind === 'Sample Tag' && hasTag} onClick={() => add({
              key: '', kind, name: kind === 'Sample Tag' ? kind : '', choices: kind === 'Data Entry' ? undefined : [],
            })}>{kind}</MenuItem>)}
          {saved.map(item => <MenuItem key={item.name} disabled={format.columns.some(col => normalized(col.name) === normalized(item.name))}
            onClick={() => add(item)}><Star size={14} /> {item.name}</MenuItem>)}
        </Menu>
        <IconButton aria-label={t('columnEditor.moveUpAria')} disabled={readOnly || index <= 2} onClick={() => move(index, index - 1)}><ArrowUp size={16} /></IconButton>
        <IconButton aria-label={t('columnEditor.moveDownAria')} disabled={readOnly || index < 2 || index === list.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={16} /></IconButton>
        <IconButton aria-label={t('columnEditor.deleteAria')} disabled={readOnly || !custom} onClick={() => {
          onChange(format.columns.filter(item => item !== c));
          select(list[index - 1].key);
        }}><Trash2 size={16} /></IconButton>
      </Stack>
      <Box sx={{ maxHeight: 245, overflow: 'auto', border: '1px solid var(--wb-rule)' }}>
        {list.map((item, position) => <Stack key={item.key} direction="row" ref={c === item ? selectedRow : undefined}
          draggable={!readOnly && position >= 2}
          onDragStart={e => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('application/x-sample-column', item.key);
          }}
          onDragOver={e => {
            if (readOnly || position < 2 || !e.dataTransfer.types.includes('application/x-sample-column')) return;
            e.preventDefault();
            setTarget(item.key);
          }}
          onDragEnd={() => setTarget(null)}
          onDrop={e => {
            e.preventDefault();
            const key = e.dataTransfer.getData('application/x-sample-column');
            setTarget(null);
            move(list.findIndex(col => col.key === key), position);
          }}
          sx={{ alignItems: 'center', px: 0.5, bgcolor: c === item ? 'var(--wb-selection)' : undefined,
            boxShadow: target === item.key ? 'inset 0 -2px var(--wb-accent)' : undefined }}>
          {position < 2 || readOnly ? <Lock size={13} color="var(--wb-muted)" /> :
            <GripVertical size={14} color="var(--wb-muted)" style={{ cursor: 'grab' }} />}
          <Checkbox size="small" checked={!item.hidden} disabled={readOnly || item.required || item.key === 'concentration'}
            slotProps={{ input: { 'aria-label': t('columnEditor.showColumnAria', { name: item.name }) } }}
            onChange={(_, visible) => onChange(format.columns.map(col => col === item ? { ...item, hidden: !visible } : col))} />
          <Button color={c === item ? 'primary' : 'inherit'} sx={{ flex: 1, justifyContent: 'start', overflowWrap: 'anywhere' }}
            onClick={() => select(item.key)}>{item.name || item.kind}</Button>
        </Stack>)}
      </Box>
    </Stack>
    <Stack sx={{ gap: 'var(--wb-form-gap)', minWidth: 0 }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h3">{t('columnEditor.propertiesHeading')}</Typography>
        <Typography color="text.secondary" variant="body2">{c.kind}</Typography>
      </Stack>
      <FormInput label={t('columnEditor.name')} disabled={readOnly || !custom || tag} value={c.name} onChange={e => update({ name: e.target.value })} />
      {custom && !tag && <FormControlLabel label={t('columnEditor.mandatory')} control={<Checkbox checked={!!c.required} disabled={readOnly}
        onChange={(_, required) => update({ required, hidden: required ? false : c.hidden })} />} />}
      {c.kind === 'Data Entry' && <>
        <FormInput label={t('columnEditor.units')} disabled={readOnly} value={c.unit ?? ''} onChange={e => update({ unit: e.target.value })} />
        <Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap' }}>
          <FormControlLabel label={t('columnEditor.numbersOnly')} control={<Checkbox disabled={readOnly} checked={!!c.numeric}
            onChange={(_, numeric) => update({ numeric, precision: undefined, digits: undefined })} />} />
          <FormControlLabel label={t('columnEditor.dataProtection')} control={<Checkbox disabled={readOnly} checked={isColumnProtected(c)}
            onChange={(_, value) => update({ protected: value, isDataProtection: value })} />} />
        </Stack>
      </>}
      {custom && c.choices && <FormInput label={t('columnEditor.choicesLabel')} multiline rows={4} disabled={readOnly}
        value={c.choices.join('\n')} onChange={e => update({ choices: e.target.value.split('\n') })} />}
      {c.numeric && <>
        <FormSelect label={t('columnEditor.numberFormat')} value={c.precision ?? 'Automatic'} disabled={readOnly}
          options={(['Automatic', 'Decimal places', 'Significant figures'] as const).map(value => ({ value, label: value }))}
          onChange={value => update({ precision: value === 'Automatic' ? undefined : value, digits: 3 })} />
        {c.precision && <FormInput label={c.precision} type="number" min={c.precision === 'Significant figures' ? 1 : 0} max={9}
          disabled={readOnly} value={c.digits ?? ''} onChange={e => update({ digits: e.target.value === '' ? undefined : Number(e.target.value) })} />}
        <FormInput label={t('columnEditor.example')} readOnly value={formatValue(c, '123.45678')} onChange={() => {}} />
      </>}
      {custom && !tag && <Button disabled={readOnly || (!favorite && !!columnsError([c]))} startIcon={<Star size={14} />} onClick={toggleFavorite}>
        {favorite ? t('columnEditor.removeFavorite') : t('columnEditor.addFavorite')}
      </Button>}
    </Stack>
  </>;
}
