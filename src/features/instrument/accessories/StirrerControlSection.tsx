import { useEffect, useState } from 'react';
import { Button, Stack } from '@mui/material';
import { Check } from 'lucide-react';
import type { StirrerSpeed } from '@/contracts';
import { FormCardGrid, FormSectionCard, FormSegmented } from '@/components/form';

interface StirrerControlSectionProps {
  speed: StirrerSpeed;
  interlocked?: boolean;
  onApply: (speed: StirrerSpeed) => Promise<void>;
}

const SPEED_LABELS: Record<StirrerSpeed, string> = {
  stop: 'Stopped',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export function StirrerControlSection({
  speed,
  interlocked = false,
  onApply,
}: StirrerControlSectionProps) {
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
          Apply
        </Button>
      </Stack>

      <FormCardGrid>
        <FormSectionCard
          step={1}
          title="Stirrer Speed"
          meta={`Active: ${SPEED_LABELS[speed]}`}
        >
          <FormSegmented<StirrerSpeed>
            label="Speed Level"
            value={draft}
            disabled={disabledAll}
            options={[
              { value: 'stop', label: 'Stop' },
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
            onChange={setDraft}
          />
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
