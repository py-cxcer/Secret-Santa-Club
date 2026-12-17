import Sticker from '../components/Sticker';
import { Copy, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate, useOutletContext } from 'react-router-dom';
import { Avatar, Card, Feedback, Field, PersonName } from '../components/ui';
import { day } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { pushSoon } from '../lib/push';
import { rpc, runDraw } from '../lib/supabase';
import { GIFT_STEPS, isDrawn, STATUS_LABEL, type Status } from '../lib/types';
import EventForm from './EventForm';
import { useEvent, type EventContext } from './EventLayout';

const TABS = [['', 'Overview'], ['participants', 'Participants'], ['settings', 'Event Settings'], ['exclusions', 'Exclusions'], ['draw', 'Draw Management']];

export function OrganizerLayout() {
  const context = useOutletContext<EventContext>();
  if (!context.me.is_organizer) return <Card><p>Only the organizer can open this page.</p></Card>;
  return (
    <>
      <nav aria-label="Organizer" className="mb-4 flex flex-wrap justify-center gap-x-4 gap-y-1 border-b border-dashed border-gold pb-2 text-sm">
        {TABS.map(([to, label]) => (
          <NavLink key={label} to={`/events/${context.event.id}/organize${to && `/${to}`}`} end
            className={({ isActive }) => `touch px-1 ${isActive ? 'font-medium text-brick underline underline-offset-4' : ''}`}>
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={context} />
    </>
  );
}

export function Overview() {
  const { event, participants, version } = useEvent();
  const { busy, done, error, run } = useAction();
  const progress = useLoad(() => rpc<Record<string, number>>('gift_progress', { p_event: event.id }), [event.id, version]);
  const link = `${location.origin}/join/${event.join_code}`;

  return (
    <div className="space-y-5">
      <Card title="Invite your friends" className="relative">
        <Sticker name="elf" effect="wiggle" className="absolute -top-7 right-3 w-14" />
        <div className="flex flex-wrap gap-2">
          <input className="input flex-1" readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.target.select()} />
          <button className="btn" disabled={busy} onClick={() => run(async () => {
            if (navigator.share) await navigator.share({ title: event.name, url: link }).catch(() => {});
            else await navigator.clipboard.writeText(link);
          }, 'Link ready to share.')}><Copy size={16} /> Share</button>
        </div>
        <p className="mt-2 text-sm">Invitation code: <strong className="font-mono">{event.join_code}</strong></p>
        <Feedback error={error} done={done} />
      </Card>
      <Card title="At a glance">
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div><dt className="text-sm text-ink/60">Participants</dt><dd className="font-display text-3xl">{participants.length}</dd></div>
          <div><dt className="text-sm text-ink/60">Status</dt><dd className="font-medium">{STATUS_LABEL[event.status]}</dd></div>
          <div><dt className="text-sm text-ink/60">Exchange</dt><dd className="font-medium">{day(event.exchange_date)}</dd></div>
        </dl>
      </Card>
      {isDrawn(event.status) && (
        <Card title="Gift preparation">
          <ul className="space-y-2">
            {GIFT_STEPS.map(([key, label]) => {
              const n = progress.data?.[key] ?? 0;
              return (
                <li key={key} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-2 text-sm">
                  <span>{label}</span>
                  <span aria-hidden className="h-3 rounded bg-paper"><span className="block h-3 rounded bg-forest" style={{ width: `${(n / participants.length) * 100}%` }} /></span>
                  <span className="text-right">{n}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

export function Participants() {
  const { event, participants, reload } = useEvent();
  const { busy, error, run } = useAction();
  const removable = event.status === 'draft' || event.status === 'registration_open';
  return (
    <Card title={`Participants (${participants.length})`}>
      <Feedback error={error} />
      <ul className="divide-y divide-dashed divide-gold">
        {participants.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-3">
            <Avatar person={p} />
            <span className="min-w-0 flex-1"><PersonName person={p} /><span className="block text-xs text-ink/60">Joined {day(p.joined_at)}</span></span>
            {removable && !p.is_organizer && (
              <button className="btn btn-quiet" disabled={busy} aria-label={`Remove ${p.display_name}`} onClick={() => {
                if (confirm(`Remove ${p.display_name} from this event?`)) {
                  run(async () => { await rpc('remove_participant', { p_event: event.id, p_participant: p.id }); reload(); });
                }
              }}><Trash2 size={16} /></button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Settings() {
  const { event, reload } = useEvent();
  return (
    <div className="space-y-5">
      {isDrawn(event.status) ? <Card><p>Names are drawn, so event details are locked.</p></Card> : (
        <Card title="Event settings">
          <EventForm initial={event} submitLabel="Save changes" success="Saved."
            onSubmit={async (values) => { await rpc('update_event', { p_event: event.id, ...values }); reload(); }} />
        </Card>
      )}
      <DeleteEvent />
    </div>
  );
}

function DeleteEvent() {
  const { event } = useEvent();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const [typed, setTyped] = useState('');
  return (
    <Card title="Delete event">
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          await rpc('delete_event', { p_event: event.id, p_name: typed });
          navigate('/');
        });
      }}>
        <p className="text-sm">
          This removes the event for everyone: participants, the draw, wishlists and questions. It cannot be undone.
        </p>
        <Field label={`Type "${event.name}" to confirm`}>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
        <Feedback error={error} />
        <button className="btn" disabled={busy || typed.trim() !== event.name}>{busy ? 'Deleting…' : 'Delete this event'}</button>
      </form>
    </Card>
  );
}

interface Exclusion { id: string; giver_id: string; receiver_id: string }

export function Exclusions() {
  const { event, participants } = useEvent();
  const list = useLoad(() => rpc<Exclusion[]>('get_exclusions', { p_event: event.id }), [event.id]);
  const { busy, error, run } = useAction();
  const locked = isDrawn(event.status);
  const name = (id: string) => participants.find((p) => p.id === id)?.display_name ?? '?';
  const options = [<option key="" value="">Choose…</option>, ...participants.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)];

  return (
    <Card title="Exclusions">
      {!locked && (
        <form className="mb-5 space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          run(async () => {
            await rpc('add_exclusion', { p_event: event.id, p_giver: form.get('giver'), p_receiver: form.get('receiver'), p_mutual: form.has('mutual') });
            list.reload();
          });
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="This person"><select className="input" name="giver" required>{options}</select></Field>
            <Field label="cannot draw"><select className="input" name="receiver" required>{options}</select></Field>
          </div>
          <label className="touch flex items-center gap-2 text-sm"><input type="checkbox" name="mutual" defaultChecked /> And the other way round</label>
          <button className="btn" disabled={busy}>Add restriction</button>
        </form>
      )}
      <Feedback error={error || list.error} />
      {list.data?.length === 0 && <p>No restrictions. Anyone can draw anyone else.</p>}
      <ul className="divide-y divide-dashed divide-gold">
        {list.data?.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-3 py-2">
            <span><strong>{name(x.giver_id)}</strong> cannot draw <strong>{name(x.receiver_id)}</strong></span>
            {!locked && (
              <button className="btn btn-quiet" disabled={busy} aria-label="Remove restriction" onClick={() =>
                run(async () => { await rpc('remove_exclusion', { p_event: event.id, p_exclusion: x.id }); list.reload(); })}>
                <Trash2 size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function DrawManagement() {
  const { event, participants, reload } = useEvent();
  const { busy, error, run } = useAction();
  const move = (status: Status) => run(async () => {
    await rpc('set_event_status', { p_event: event.id, p_status: status });
    if (status === 'registration_closed') pushSoon(event.id);
    reload();
  });
  const button = (label: string, status: Status, quiet = false) => (
    <button className={`btn ${quiet ? 'btn-quiet' : 'btn-green'}`} disabled={busy} onClick={() => move(status)}>{label}</button>
  );

  return (
    <Card title="Draw management">
      <p className="mb-4">Status: <strong>{STATUS_LABEL[event.status]}</strong></p>
      <div className="flex flex-wrap gap-3">
        {event.status === 'draft' && button('Open registration', 'registration_open')}
        {event.status === 'registration_open' && button('Close registration', 'registration_closed')}
        {event.status === 'registration_closed' && (
          <>
            <button className="btn" disabled={busy || participants.length < 3} onClick={() => {
              if (confirm(`Draw names for ${participants.length} people? This cannot be undone.`)) {
                run(async () => { await runDraw(event.id); reload(); });
              }
            }}>{busy ? 'Drawing…' : 'Draw names'}</button>
            {button('Reopen registration', 'registration_open', true)}
          </>
        )}
        {event.status === 'draw_completed' && button('Mark event completed', 'completed')}
      </div>
      {participants.length < 3 && !isDrawn(event.status) && <p className="mt-3 text-sm">You need at least 3 participants to draw.</p>}
      {isDrawn(event.status) && <p className="mt-3 text-sm">Names are drawn and sealed. Nobody, including you, can see who drew whom.</p>}
      <div className="mt-3"><Feedback error={error} /></div>
    </Card>
  );
}
