import { CalendarDays, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

/** A panel that floats over the page and closes on Escape or a tap elsewhere. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return { open, setOpen, root, panel };
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (iso: string) => new Date(`${iso}T00:00`);
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/** A date chosen from a calendar. */
export default function DatePicker({ label, name, value, min, onChange }: {
  label: string;
  name: string;
  /** YYYY-MM-DD, or empty */
  value: string;
  min: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const { open, setOpen, root, panel } = usePopover();
  const [month, setMonth] = useState(() => fromIso(value || min));
  const year = month.getFullYear();
  const m = month.getMonth();
  const blanks = new Date(year, m, 1).getDay();
  const length = new Date(year, m + 1, 0).getDate();
  const today = isoDay(new Date());
  const step = (by: number) => setMonth(new Date(year, m + by, 1));

  return (
    <div ref={root} className="relative">
      <span id={id} className="mb-1 block text-sm font-medium">{label}</span>
      <input type="hidden" name={name} value={value} />
      <button type="button" className="input flex cursor-pointer items-center justify-between gap-2 text-left" aria-labelledby={`${id} ${id}-value`} aria-expanded={open}
        onClick={() => { setMonth(fromIso(value || min)); setOpen(!open); }}>
        <span id={`${id}-value`} className={value ? '' : 'text-ink/50'}>
          {value ? fromIso(value).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : 'Pick a day'}
        </span>
        <CalendarDays size={18} className="shrink-0 text-forest" aria-hidden />
      </button>

      {open && (
        <div ref={panel} role="group" aria-label={`${label} calendar`} className="popover max-w-80">
          <div className="flex items-center justify-between">
            <button type="button" className="day" aria-label="Previous month" disabled={isoDay(new Date(year, m, 0)) < min} onClick={() => step(-1)}><ChevronLeft size={18} /></button>
            <span aria-live="polite" className="font-display text-xl font-bold text-forest">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
            <button type="button" className="day" aria-label="Next month" onClick={() => step(1)}><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 justify-items-center gap-y-1">
            {WEEKDAYS.map((d) => <span key={d} aria-hidden className="py-1 text-xs text-ink/50">{d}</span>)}
            {Array.from({ length: blanks }, (_, i) => <span key={`blank-${i}`} />)}
            {Array.from({ length }, (_, i) => {
              const iso = isoDay(new Date(year, m, i + 1));
              return (
                <button key={iso} type="button" disabled={iso < min} aria-pressed={iso === value}
                  aria-label={fromIso(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
                  className={`day ${iso === today ? 'today' : ''}`}
                  onClick={() => { onChange(iso); setOpen(false); }}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const clock = (time: string) => new Date(`2000-01-01T${time}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
// on the hour from 8 in the morning; earlier deadlines are rarely wanted
const TIMES = Array.from({ length: 16 }, (_, i) => `${pad(i + 8)}:00`);
const END_OF_DAY = '23:59';
const timeName = (t: string) => (t === END_OF_DAY ? 'End of the day' : clock(t));

export function TimeSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const { open, setOpen, root, panel } = usePopover();
  const choose = (t: string) => { onChange(t); setOpen(false); };
  return (
    <div ref={root} className="relative">
      <span id={id} className="mb-1 block text-sm font-medium">Closing time</span>
      <button type="button" className="input flex cursor-pointer items-center justify-between gap-2 text-left" aria-labelledby={`${id} ${id}-value`} aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <span id={`${id}-value`}>{timeName(value)}</span>
        <Clock size={18} className="shrink-0 text-forest" aria-hidden />
      </button>
      {open && (
        <div ref={panel} role="group" aria-label="Closing times" className="popover grid grid-cols-4 gap-1">
          {TIMES.map((t) => (
            <button key={t} type="button" aria-pressed={t === value} className="day wide text-sm" onClick={() => choose(t)}>{clock(t).replace(':00', '')}</button>
          ))}
          <button type="button" aria-pressed={value === END_OF_DAY} className="day wide col-span-4 border border-gold/60 text-sm" onClick={() => choose(END_OF_DAY)}>End of the day</button>
        </div>
      )}
    </div>
  );
}
