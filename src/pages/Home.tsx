import Sticker from '../components/Sticker';
import { Link, useLocation } from 'react-router-dom';
import GiftSteps from '../components/GiftSteps';
import { Avatar, Card, Feedback, PersonName } from '../components/ui';
import { countdown, day } from '../lib/format';
import { useAction, useLoad } from '../lib/hooks';
import { rpc } from '../lib/supabase';
import { isDrawn, STATUS_LABEL, type Questions } from '../lib/types';
import { useEvent } from './EventLayout';

export default function Home() {
  const { event, participants, version } = useEvent();
  const joined = useLocation().state?.joined;
  const drawn = isDrawn(event.status);
  const questions = useLoad(() => rpc<Questions>('get_questions', { p_event: event.id }), [event.id, version]);
  const gift = useLoad(() => rpc<string>('get_gift_status', { p_event: event.id }), [event.id, version]);
  const { busy, error, run } = useAction();
  const waiting = questions.data?.received.filter((q) => !q.answer).length ?? 0;

  return (
    <div className="space-y-5">
      <Feedback done={joined ? 'You’re in! Fill out your wishlist so your Santa knows what you like.' : ''} />
      <Card className="relative px-14 text-center">
        <img src="/assets/decorations/postage-stamp.svg" alt="" className="stamp" />
        <Sticker name="decorating" effect="sway" className="absolute -top-7 left-3 w-9" />
        <h1>{countdown(event.exchange_date)}</h1>
        <p className="mt-1 text-sm">{day(event.exchange_date)} · {STATUS_LABEL[event.status]}</p>
      </Card>

      <div className="tiles grid gap-5 sm:grid-cols-2">
        <Card title="Your secret" className="relative">
          <Sticker name="scarf" effect="float" className="absolute -top-7 right-3 w-12" />
          <p className="mb-3">{drawn ? 'Your present is waiting under the tree.' : 'Names have not been drawn yet.'}</p>
          {drawn && <Link className="btn" to="reveal">Go to my present</Link>}
        </Card>
        <Card title="Wishlist" className="relative">
          <Sticker name="bow" className="absolute -top-6 right-3 w-11" />
          <p className="mb-3">Give your Santa a few hints.</p>
          <Link className="btn btn-green" to="wishlist">Edit my wishlist</Link>
        </Card>
        <Card title="Incoming questions" className="relative">
          <Sticker name="holly" effect="sway" className="absolute -top-6 right-3 w-12" />
          <p className="mb-3">{waiting ? `${waiting} waiting for your answer.` : 'Nothing waiting for you.'}</p>
          <Link className="btn btn-quiet" to="questions">Open questions</Link>
        </Card>
        <Card title="Gift progress" className="relative">
          <Sticker name="peek" effect="wiggle" className="absolute -top-6 right-3 w-11" />
          {drawn ? (
            <>
              <GiftSteps
                value={gift.data ?? 'not_started'}
                disabled={busy}
                onChange={(status) => run(async () => {
                  await rpc('set_gift_status', { p_event: event.id, p_status: status });
                  gift.reload();
                })}
              />
              <Feedback error={error} />
            </>
          ) : <p>Available after the draw.</p>}
        </Card>
      </div>

      <Card title={`Participants (${participants.length})`} className="relative">
        <Sticker name="friends" className="absolute -top-7 right-3 w-24" />
        <ul className="grid gap-3 sm:grid-cols-2">
          {participants.map((p) => (
            <li key={p.id} className="flex items-center gap-3"><Avatar person={p} /><PersonName person={p} /></li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
