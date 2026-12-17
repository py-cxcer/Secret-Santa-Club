import { useState, type ReactNode } from 'react';
import DatePicker, { isoDay, TimeSelect } from '../components/DatePicker';
import GrowingTextarea from '../components/GrowingTextarea';
import { Feedback, Field } from '../components/ui';
import { useAction } from '../lib/hooks';
import type { EventInfo } from '../lib/types';

export interface EventValues {
  p_name: string;
  p_description: string;
  p_exchange_date: string;
  p_deadline: string;
  p_min: null;
  p_max: null;
  p_limit: number | null;
}

const localDateTime = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export default function EventForm({ initial, submitLabel, success, onSubmit, children }: {
  initial?: EventInfo;
  submitLabel: string;
  success?: string;
  onSubmit: (values: EventValues, form: FormData) => Promise<unknown>;
  children?: ReactNode;
}) {
  const { busy, error, done, run } = useAction();
  const saved = initial && localDateTime(initial.registration_deadline);
  const [deadline, setDeadline] = useState(saved?.slice(0, 10) ?? '');
  const [time, setTime] = useState(saved?.slice(11) ?? '23:59');
  const [exchange, setExchange] = useState(initial?.exchange_date ?? '');
  const today = isoDay(new Date());
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const text = (k: string) => String(form.get(k) ?? '');
        run(async () => {
          if (!deadline || !exchange) throw new Error('Pick both dates first.');
          await onSubmit({
          p_name: text('name'),
          p_description: text('description'),
          p_exchange_date: text('exchange'),
          p_deadline: new Date(`${deadline}T${time}`).toISOString(),
          // budgets were removed from the app; the database still accepts them
          p_min: null,
          p_max: null,
          p_limit: text('limit') === '' ? null : Number(text('limit')),
          }, form);
        }, success);
      }}
    >
      <Field label="Event name"><input className="input" name="name" required maxLength={80} defaultValue={initial?.name} /></Field>
      <Field label="Description" hint="optional">
        <GrowingTextarea name="description" rows={3} maxLength={1000} defaultValue={initial?.description ?? ''} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <DatePicker label="Join by" name="deadline" value={deadline} min={today} onChange={setDeadline} />
        <TimeSelect value={time} onChange={setTime} />
        <DatePicker label="Exchange date" name="exchange" value={exchange} min={deadline > today ? deadline : today} onChange={setExchange} />
        <Field label="Participant limit" hint="optional">
          <input className="input" type="number" name="limit" min={3} max={200} defaultValue={initial?.participant_limit ?? ''} />
        </Field>
      </div>
      {children}
      <Feedback error={error} done={done} />
      <button className="btn" disabled={busy}>{busy ? 'Please wait…' : submitLabel}</button>
    </form>
  );
}
