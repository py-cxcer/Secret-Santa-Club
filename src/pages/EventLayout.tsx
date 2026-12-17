import { CalendarDays, Gift, Heart, Home, ListChecks, MessageCircleQuestion, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom';
import NotificationBell from '../components/NotificationBell';
import { Card, Loading } from '../components/ui';
import { useLoad } from '../lib/hooks';
import { rpc, supabase } from '../lib/supabase';
import { isDrawn, type EventData } from '../lib/types';

export interface EventContext extends EventData {
  reload: () => void;
  /** bumps whenever something changed on the server */
  version: number;
}
export const useEvent = () => useOutletContext<EventContext>();

export default function EventLayout() {
  const { eventId = '' } = useParams();
  const [version, setVersion] = useState(0);
  const { data, error, reload } = useLoad(() => rpc<EventData>('get_event', { p_event: eventId }), [eventId, version]);
  const myId = data?.me.id;

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener('focus', bump);
    return () => window.removeEventListener('focus', bump);
  }, []);

  useEffect(() => {
    if (!myId) return;
    const channel = supabase
      .channel(`notifications:${myId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `participant_id=eq.${myId}` },
        () => setVersion((v) => v + 1))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [myId]);

  if (!data || data.event.id !== eventId) {
    if (!error) return <Loading />;
    return (
      <Card title="We couldn’t open that event">
        <p>{error} If you joined on another device, <Link className="underline" to="/recover">use your recovery code</Link>.</p>
      </Card>
    );
  }

  const links = [
    ['', 'Home', Home],
    ['reveal', 'Secret Santa', Gift],
    ['wishlist', 'My Wishlist', Heart],
    // the recipient's list only exists once names are drawn
    ...(isDrawn(data.event.status) ? [['recipient', 'Their list', ListChecks] as const] : []),
    ['questions', 'Questions', MessageCircleQuestion],
    ['details', 'Event Details', CalendarDays],
    ...(data.me.is_organizer ? [['organize', 'Organize', Settings2] as const] : []),
  ] as const;

  return (
    <>
      <div className="relative min-h-11 px-12 text-center">
        <span className="gift-tag hand">{data.event.name}</span>
        <NotificationBell eventId={eventId} version={version} />
      </div>
      <nav aria-label="Event" className="menu mb-5 mt-3">
        {links.map(([to, label, Icon]) => (
          <NavLink
            key={label}
            to={`/events/${eventId}${to && `/${to}`}`}
            end={to === ''}
            className={({ isActive }) => `${isActive ? 'bg-forest text-white' : 'bg-paper'}`}
          >
            <Icon size={18} aria-hidden /> {label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={{ ...data, reload, version } satisfies EventContext} />
    </>
  );
}
