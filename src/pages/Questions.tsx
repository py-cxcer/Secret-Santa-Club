import Sticker from '../components/Sticker';
import { Card, Feedback, Loading } from '../components/ui';
import { useAction, useLoad } from '../lib/hooks';
import { pushSoon } from '../lib/push';
import { rpc } from '../lib/supabase';
import { isDrawn, type Question, type Questions as Data } from '../lib/types';
import { useEvent } from './EventLayout';

const EXAMPLES = [
  'Do you prefer practical or sentimental gifts?',
  'What’s your favorite snack?',
  'Are there any colors you dislike?',
  'Would you prefer books or accessories?',
];

export default function Questions() {
  const { event, version } = useEvent();
  const { data, error, reload } = useLoad(() => rpc<Data>('get_questions', { p_event: event.id }), [event.id, version]);
  if (!isDrawn(event.status)) return <Card title="Questions"><p>Questions open once names are drawn.</p></Card>;
  if (!data) return error ? <Feedback error={error} /> : <Loading />;
  const left = 5 - data.sent.length;

  return (
    <div className="space-y-5">
      <Card title="From your Secret Santa">
        {data.received.length === 0 && (
          <div className="flex items-center gap-4">
            <Sticker name="reindeer" className="w-14" />
            <p>No questions yet.</p>
          </div>
        )}
        <ul className="space-y-4">
          {data.received.map((q) => <Incoming key={q.id} q={q} onSent={reload} />)}
        </ul>
      </Card>
      <Card title="Ask your recipient">
        <p className="mb-3 text-sm">You stay anonymous. {left} of 5 questions left.</p>
        <ul className="mb-4 space-y-3">
          {data.sent.map((q) => (
            <li key={q.id} className="border-l-4 border-gold pl-3">
              <p className="font-medium">{q.question}</p>
              <p className={`${q.answer ? '' : 'text-ink/60'}`}>{q.answer ?? 'Waiting for an answer…'}</p>
            </li>
          ))}
        </ul>
        {left > 0 && <Ask onSent={reload} />}
      </Card>
    </div>
  );
}

function Ask({ onSent }: { onSent: () => void }) {
  const { event } = useEvent();
  const { busy, error, run } = useAction();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        run(async () => {
          await rpc('ask_question', { p_event: event.id, p_question: new FormData(form).get('question') });
          pushSoon(event.id);
          form.reset();
          onSent();
        });
      }}
    >
      <label className="block text-sm font-medium">
        Your question
        <input className="input mt-1" name="question" list="examples" required maxLength={500} autoComplete="off" />
      </label>
      <datalist id="examples">{EXAMPLES.map((x) => <option key={x} value={x} />)}</datalist>
      <Feedback error={error} />
      <button className="btn" disabled={busy}>Send anonymously</button>
    </form>
  );
}

function Incoming({ q, onSent }: { q: Question; onSent: () => void }) {
  const { event } = useEvent();
  const { busy, error, run } = useAction();
  return (
    <li className="border-l-4 border-pink pl-3">
      <p className="font-medium">{q.question}</p>
      {q.answer ? <p>{q.answer}</p> : (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const answer = new FormData(e.currentTarget).get('answer');
            run(async () => {
              await rpc('answer_question', { p_question: q.id, p_answer: answer });
              pushSoon(event.id);
              onSent();
            });
          }}
        >
          <input className="input flex-1" name="answer" aria-label={`Answer: ${q.question}`} required maxLength={1000} />
          <button className="btn btn-green" disabled={busy}>Answer</button>
          <Feedback error={error} />
        </form>
      )}
    </li>
  );
}
