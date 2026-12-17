import { Gift, KeyRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import SamplePresent from '../components/SamplePresent';
import { Card } from '../components/ui';
import { day } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { rpc, supabase } from '../lib/supabase';
import { STATUS_LABEL, type Status } from '../lib/types';

interface Mine { id: string; name: string; exchange_date: string; status: Status; is_organizer: boolean }

export default function Landing() {
  const { data: events } = useLoad(async () => {
    const { data } = await supabase.auth.getSession();
    return data.session ? rpc<Mine[]>('my_events') : [];
  }, []);

  return (
    <div className="space-y-8">
      <div className="text-center">
        <SamplePresent />
        <h1 className="mt-3">Secret Santa, wrapped with care</h1>
        <p className="hand mt-2">Invite friends, draw names, open your present.</p>
        <span aria-hidden className="divider mx-auto mt-2 max-w-xs" />
        <p className="mx-auto mt-3 max-w-md">No accounts and no emails. Share one link and everyone joins with just their name.</p>
        <Link to="/create" className="btn mt-5"><Gift size={18} /> Create an event</Link>
      </div>

      {events && events.length > 0 && (
        <Card title="Your events">
          <ul className="divide-y divide-dashed divide-gold">
            {events.map((e) => (
              <li key={e.id}>
                <Link to={`/events/${e.id}`} className="flex flex-wrap justify-between gap-1 py-3 hover:underline">
                  <span className="font-medium">{e.name}{e.is_organizer && ' ★'}</span>
                  <span className="text-sm text-ink/70">{day(e.exchange_date)} · {STATUS_LABEL[e.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="text-center">
        <Link to="/recover" className="touch inline-flex items-center gap-1 text-xs text-ink/60 underline hover:text-ink"><KeyRound size={12} aria-hidden /> Lost your events? Restore them</Link>
      </p>
    </div>
  );
}
