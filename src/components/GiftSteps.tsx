import { Gift, Hourglass, PartyPopper, ShoppingBag, Tag } from 'lucide-react';
import { GIFT_STEPS } from '../lib/types';

const ICONS = { not_started: Hourglass, shopping: ShoppingBag, purchased: Tag, wrapped: Gift, delivered: PartyPopper };

export default function GiftSteps({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (status: string) => void }) {
  const current = GIFT_STEPS.findIndex(([v]) => v === value);
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-3 text-sm">Only you can see your status</legend>
      <div className="steps">
        {GIFT_STEPS.map(([step, label], n) => {
          const Icon = ICONS[step];
          return (
            <label key={step} title={label} className={`choice step ${n < current ? 'reached' : ''}`}>
              <input type="radio" name="gift-status" className="sr-only" aria-label={label} checked={value === step} onChange={() => onChange(step)} />
              <Icon size={18} aria-hidden />
            </label>
          );
        })}
      </div>
      <p aria-live="polite" className="hand mt-2 text-center">{GIFT_STEPS[current]?.[1]}</p>
    </fieldset>
  );
}
