import { useState } from 'react';
import AvatarPicker from '../components/AvatarPicker';
import PhoneAlerts from '../components/PhoneAlerts';
import { Card, Feedback, Field } from '../components/ui';
import type { AvatarChoice } from '../lib/avatars';
import { day } from '../lib/format';
import { useAction } from '../lib/hooks';
import { resolveAvatar, rpc } from '../lib/supabase';
import { useEvent } from './EventLayout';

export default function Details() {
  const { event, me, reload } = useEvent();
  const profile = useAction();
  const recovery = useAction();
  const [avatar, setAvatar] = useState<AvatarChoice>({});
  const [code, setCode] = useState('');

  return (
    <div className="space-y-5">
      <Card title={event.name}>
        {event.description && <p className="mb-3 whitespace-pre-wrap">{event.description}</p>}
        <dl className="grid gap-2 sm:grid-cols-2">
          <div><dt className="text-sm text-ink/60">Exchange date</dt><dd>{day(event.exchange_date)}</dd></div>
          <div><dt className="text-sm text-ink/60">Join by</dt><dd>{new Date(event.registration_deadline).toLocaleString()}</dd></div>
        </dl>
      </Card>

      <Card title="My profile">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            profile.run(async () => {
              await rpc('update_profile', {
                p_event: event.id,
                p_display_name: form.get('display_name'),
                p_nickname: form.get('nickname'),
                p_avatar: await resolveAvatar(avatar, me.avatar_url),
              });
              reload();
            }, 'Profile saved.');
          }}
        >
          <Field label="Your name"><input className="input" name="display_name" required maxLength={40} defaultValue={me.display_name} /></Field>
          <Field label="Nickname" hint="optional"><input className="input" name="nickname" maxLength={40} defaultValue={me.nickname ?? ''} /></Field>
          <AvatarPicker current={me.avatar_url} onChange={setAvatar} />
          <Feedback error={profile.error} done={profile.done} />
          <button className="btn" disabled={profile.busy}>Save profile</button>
        </form>
      </Card>

      <Card title="Phone alerts">
        <PhoneAlerts />
      </Card>

      <Card title="Recovery code">
        <p className="mb-3 text-sm">
          If you clear your browser or switch devices, this code brings back all your events. Keep it private: anyone who has it can take over your place.
          Creating a new code cancels the old one.
        </p>
        {code && <p className="mb-3 select-all break-all rounded bg-paper p-3 font-mono text-sm">{code}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-green" disabled={recovery.busy}
            onClick={() => recovery.run(async () => setCode(await rpc<string>('create_recovery_code')), 'Save it now. It is shown only once.')}>
            Create a new code
          </button>
          <button className="btn btn-quiet" disabled={recovery.busy}
            onClick={() => recovery.run(async () => { await rpc('revoke_recovery_code'); setCode(''); }, 'Any earlier code no longer works.')}>
            Revoke my code
          </button>
        </div>
        <div className="mt-3"><Feedback error={recovery.error} done={recovery.done} /></div>
      </Card>
    </div>
  );
}
