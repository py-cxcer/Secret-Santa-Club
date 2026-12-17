import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AvatarPicker from '../components/AvatarPicker';
import { Card, Feedback, Field, Loading } from '../components/ui';
import type { AvatarChoice } from '../lib/avatars';
import { day } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { pushSoon } from '../lib/push';
import { ensureSession, resolveAvatar, rpc } from '../lib/supabase';

interface Invitation {
  name: string;
  description: string | null;
  exchange_date: string;
  registration_deadline: string;
  organizer_name: string;
  participant_count: number;
  accepting: boolean;
  member_event_id: string | null;
}

export default function Join() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { data: invite, loading, error: loadError } = useLoad(() => rpc<Invitation | null>('get_invitation', { p_code: code }), [code]);
  const [avatar, setAvatar] = useState<AvatarChoice>({});
  const { busy, error, run } = useAction();

  if (loading) return <Loading />;
  if (loadError) return <Feedback error={loadError} />;
  if (!invite) return <Card title="Invitation not found"><p>Check the link with your organizer. <Link className="underline" to="/">Go home</Link></p></Card>;

  return (
    <div className="space-y-5">
      <Card className="relative text-center">
        <img src="/assets/decorations/wax-seal.svg" alt="" className="seal" />
        <img src="/assets/decorations/postage-stamp.svg" alt="" className="stamp" />
        <picture className="block">
          <source media="(prefers-reduced-motion: reduce)" srcSet="/assets/characters/santa-cat-still.png" />
          <img src="/assets/characters/santa-cat-happy.webp" alt="" width={437} height={385} className="mx-auto block h-auto w-40 max-w-full" />
        </picture>
        <p className="hand">You’re invited!</p>
        <h1>{invite.name}</h1>
        {invite.description && <p className="mt-2 whitespace-pre-wrap">{invite.description}</p>}
        <span aria-hidden className="divider mt-4" />
        <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
          {[
            ['Organizer', invite.organizer_name],
            ['Exchange date', day(invite.exchange_date)],
            ['Joined so far', String(invite.participant_count)],
          ].map(([term, value]) => (
            <div key={term}><dt className="text-ink/60">{term}</dt><dd className="font-medium">{value}</dd></div>
          ))}
        </dl>
      </Card>

      {invite.member_event_id ? (
        <Card className="text-center">
          <p className="mb-3">You’re already in.</p>
          <Link className="btn" to={`/events/${invite.member_event_id}`}>Go to the event</Link>
        </Card>
      ) : !invite.accepting ? (
        <Card><p>This event is no longer accepting new participants.</p></Card>
      ) : (
        <Card title="Join the club">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              run(async () => {
                await ensureSession();
                const id = await rpc<string>('join_event', {
                  p_code: code,
                  p_display_name: form.get('display_name'),
                  p_nickname: form.get('nickname'),
                  p_avatar: await resolveAvatar(avatar, null),
                });
                pushSoon(id);
                navigate(`/events/${id}`, { state: { joined: true } });
              });
            }}
          >
            <Field label="Your name"><input className="input" name="display_name" required maxLength={40} autoComplete="name" /></Field>
            <Field label="Nickname" hint="optional"><input className="input" name="nickname" maxLength={40} /></Field>
            <AvatarPicker onChange={setAvatar} />
            <Feedback error={error} />
            <button className="btn w-full" disabled={busy}>{busy ? 'Joining…' : 'Join'}</button>
          </form>
        </Card>
      )}
    </div>
  );
}
