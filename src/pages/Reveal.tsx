import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GiftScene, useStages } from '../components/art';
import { Avatar, Card, Feedback, Loading } from '../components/ui';
import { useAction } from '../lib/hooks';
import { rpc } from '../lib/supabase';
import { isDrawn, type Recipient } from '../lib/types';
import { useEvent } from './EventLayout';

export default function Reveal() {
  const { event, me } = useEvent();
  const reduced = useReducedMotion();
  const seenKey = `revealed:${me.id}`;
  const [stage, setStage] = useStages();
  const [recipient, setRecipient] = useState<Recipient>();
  const [checking, setChecking] = useState(() => localStorage.getItem(seenKey) === '1');
  const { busy, error, run } = useAction();

  const fetchRecipient = async () => {
    const found = await rpc<Recipient | null>('get_assignment', { p_event: event.id });
    if (!found) throw new Error('Names have not been drawn yet.');
    return found;
  };

  // already opened before: keep the name on screen without replaying
  useEffect(() => {
    if (!checking) return;
    run(async () => {
      setRecipient(await fetchRecipient());
      setStage('COMPLETED');
    }).finally(() => setChecking(false));
  }, []);

  const open = () =>
    run(async () => {
      setRecipient(recipient ?? (await fetchRecipient()));
      localStorage.setItem(seenKey, '1');
      setStage(reduced ? 'COMPLETED' : 'SHAKING');
    });

  if (!isDrawn(event.status)) {
    return <Card className="text-center"><GiftScene stage="IDLE" /><p className="hand mt-3">No peeking yet. Names haven’t been drawn.</p></Card>;
  }
  if (checking) return <Loading />;

  const named = stage === 'NAME_REVEAL' || stage === 'COMPLETED';
  return (
    <Card className="relative text-center">
      <img src="/assets/decorations/wax-seal.svg" alt="" className="seal" />
      <GiftScene stage={stage} />
      <div aria-live="polite" className="min-h-28 pt-4">
        {named && recipient && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
            <p className="hand">You’re the Secret Santa for…</p>
            <div className="mt-1 flex items-center justify-center gap-3">
              <Avatar person={recipient} />
              <h1>{recipient.display_name}</h1>
            </div>
            {recipient.nickname && <p>“{recipient.nickname}”</p>}
          </motion.div>
        )}
      </div>
      <Feedback error={error} />
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        {stage === 'IDLE' && <button className="btn" onClick={open} disabled={busy}>Reveal the lucky person</button>}
        {stage === 'COMPLETED' && (
          <>
            <Link className="btn btn-green" to={`/events/${event.id}/recipient`}>View Wishlist</Link>
            {!reduced && <button className="btn btn-quiet" onClick={() => setStage('IDLE')}>Replay</button>}
          </>
        )}
      </div>
    </Card>
  );
}
