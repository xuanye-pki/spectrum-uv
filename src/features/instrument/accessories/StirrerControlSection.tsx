import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@mui/material';
import { Check } from 'lucide-react';
import type { StirrerSpeed } from '@/contracts';
import { FormCardGrid, FormSectionCard, FormSegmented } from '@/components/form';

interface StirrerControlSectionProps {
  speed: StirrerSpeed;
  interlocked?: boolean;
  onApply: (speed: StirrerSpeed) => Promise<void>;
}

export function StirrerControlSection({
  speed,
  interlocked = false,
  onApply,
}: StirrerControlSectionProps) {
  const { t } = useTranslation('instrument');
  const [draft, setDraft] = useState<StirrerSpeed>(speed);
  const [busy, setBusy] = useState(false);
  const disabledAll = busy || interlocked;

  useEffect(() => {
    setDraft(speed);
  }, [speed]);

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <Button
          size="small"
          variant="contained"
          startIcon={<Check size={14} />}
          disabled={disabledAll}
          onClick={async () => {
            setBusy(true);
            try {
              await onApply(draft);
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('common.apply')}
        </Button>
      </Stack>

      <FormCardGrid>
        <FormSectionCard
          step={1}
          title={t('stirrer.title')}
          meta={t('stirrer.activeMeta', { label: t(`stirrer.status.${speed}`) })}
        >
          <FormSegmented<StirrerSpeed>
            label={t('stirrer.speedLevel')}
            value={draft}
            disabled={disabledAll}
            options={[
              { value: 'stop', label: t('stirrer.options.stop') },
              { value: 'low', label: t('stirrer.options.low') },
              { value: 'medium', label: t('stirrer.options.medium') },
              { value: 'high', label: t('stirrer.options.high') },
            ]}
            onChange={setDraft}
          />
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
