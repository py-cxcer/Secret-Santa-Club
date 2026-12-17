import { BellOff, BellRing, Share } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAction } from '../lib/hooks';
import { disablePush, enablePush, pushState, type PushState } from '../lib/push';
import { Feedback } from './ui';

/** Turns phone alerts on or off for this device, or explains what is needed first. */
export default function PhoneAlerts({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<PushState>('hidden');
  const { busy, error, run } = useAction();
  const refresh = () => pushState().then(setState).catch(() => setState('unsupported'));
  useEffect(() => { refresh(); }, []);

  if (state === 'hidden') return null;
  const small = compact ? 'text-xs' : 'text-sm';

  if (state === 'install-first') {
    return (
      <p className={`${small} flex items-start gap-2 text-ink/80`}>
        <Share size={16} aria-hidden className="mt-0.5 shrink-0" />
        <span>For alerts on iPhone: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>, and open the app from there.</span>
      </p>
    );
  }
  if (state === 'unsupported') return <p className={`${small} text-ink/70`}>This browser can’t send phone alerts.</p>;
  if (state === 'denied') return <p className={`${small} text-ink/70`}>Alerts are blocked. Allow notifications for this site in your browser settings to turn them on.</p>;

  const on = state === 'on';
  return (
    <div className="space-y-2">
      <button type="button" className={`btn ${on ? 'btn-quiet' : 'btn-green'} ${compact ? 'w-full' : ''}`} disabled={busy}
        onClick={() => run(async () => { await (on ? disablePush() : enablePush()); await refresh(); })}>
        {on ? <BellOff size={16} aria-hidden /> : <BellRing size={16} aria-hidden />}
        {on ? 'Turn off phone alerts' : 'Turn on phone alerts'}
      </button>
      <p className={`${small} text-ink/70`}>{on ? 'On for this device. Alerts never say who asked.' : 'Get a ping for questions, answers and the draw.'}</p>
      <Feedback error={error} />
    </div>
  );
}
