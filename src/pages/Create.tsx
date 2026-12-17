import Sticker from '../components/Sticker';
import { useNavigate } from 'react-router-dom';
import { Card, Field } from '../components/ui';
import { ensureSession, rpc } from '../lib/supabase';
import EventForm from './EventForm';

export default function Create() {
  const navigate = useNavigate();
  return (
    <Card>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1>Create your event</h1>
        <Sticker name="tree" effect="sway" className="w-16" />
      </div>
      <EventForm
        submitLabel="Create event"
        onSubmit={async (values, form) => {
          await ensureSession();
          const id = await rpc<string>('create_event', {
            ...values,
            p_display_name: form.get('display_name'),
            p_nickname: form.get('nickname'),
          });
          navigate(`/events/${id}/organize`);
        }}
      >
        <div className="grid gap-4 border-t border-dashed border-gold pt-4 sm:grid-cols-2">
          <Field label="Your name"><input className="input" name="display_name" required maxLength={40} autoComplete="name" /></Field>
          <Field label="Nickname" hint="optional"><input className="input" name="nickname" maxLength={40} /></Field>
        </div>
      </EventForm>
    </Card>
  );
}
