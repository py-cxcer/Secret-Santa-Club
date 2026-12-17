import Sticker from '../components/Sticker';
import { useNavigate } from 'react-router-dom';
import { Card, Feedback, Field } from '../components/ui';
import { useAction } from '../lib/hooks';
import { ensureSession, rpc } from '../lib/supabase';

export default function Recover() {
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  return (
    <Card title="Restore your events" className="relative">
      <Sticker name="santa" effect="wiggle" className="absolute -top-6 right-3 w-11" />
      <p className="mb-4 text-sm">Enter the recovery code you saved. It works once.</p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const code = new FormData(e.currentTarget).get('code');
          run(async () => {
            await ensureSession();
            const restored = await rpc<number>('recover_account', { p_code: code });
            if (restored < 0) throw new Error('That code is not valid.');
            navigate('/');
          });
        }}
      >
        <Field label="Recovery code"><input className="input font-mono" name="code" required autoComplete="off" spellCheck={false} /></Field>
        <Feedback error={error} />
        <button className="btn" disabled={busy}>Restore</button>
      </form>
    </Card>
  );
}
