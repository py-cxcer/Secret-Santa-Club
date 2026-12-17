import { Bell, CheckCheck, Gift, HelpCircle, MessageCircleReply, PartyPopper, UserPlus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState, type ElementType } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLoad } from '../lib/hooks';
import PhoneAlerts from './PhoneAlerts';
import { rpc } from '../lib/supabase';

type Kind = 'question' | 'answer' | 'draw' | 'joined' | 'closed';
interface Item { id: string; kind: Kind; created_at: string; read: boolean }
interface Feed { unread: number; items: Item[] }

// what each kind says, where it leads, and its icon; none of them name a person
const KINDS: Record<Kind, { text: string; to: string; icon: ElementType }> = {
  question: { text: 'Your Secret Santa asked you a question', to: 'questions', icon: HelpCircle },
  answer: { text: 'Your recipient answered your question', to: 'questions', icon: MessageCircleReply },
  draw: { text: 'Names are drawn! Time to open your present', to: 'reveal', icon: Gift },
  closed: { text: 'Registration is closed. The draw comes next', to: '', icon: PartyPopper },
  joined: { text: 'Someone new joined the event', to: 'organize/participants', icon: UserPlus },
};

function ago(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} d ago`;
}

export default function NotificationBell({ eventId, version }: { eventId: string; version: number }) {
  const feed = useLoad(() => rpc<Feed>('get_notifications', { p_event: eventId }), [eventId, version]);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [seenAtOpen, setSeenAtOpen] = useState<Set<string>>(new Set());
  const [toast, setToast] = useState<Item>();
  const root = useRef<HTMLDivElement>(null);
  const last = useRef<number | undefined>(undefined);
  const unread = feed.data?.unread ?? 0;

  // a pop-up when something arrives while the page is open (not for what was already waiting)
  useEffect(() => {
    if (!feed.data) return;
    if (last.current !== undefined && feed.data.unread > last.current && !open) setToast(feed.data.items.find((i) => !i.read));
    last.current = feed.data.unread;
  }, [feed.data, open]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => { document.title = `${unread ? `(${unread}) ` : ''}The Secret Santa Club`; return () => { document.title = 'The Secret Santa Club'; }; }, [unread]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  const toggle = async () => {
    if (open) return setOpen(false);
    setToast(undefined);
    setSeenAtOpen(new Set(feed.data?.items.filter((i) => !i.read).map((i) => i.id)));
    setOpen(true);
    if (unread) { await rpc('mark_notifications_read', { p_event: eventId }).catch(() => {}); feed.reload(); }
  };
  const go = (kind: Kind) => { setOpen(false); setToast(undefined); navigate(`/events/${eventId}${KINDS[kind].to && `/${KINDS[kind].to}`}`); };

  return (
    <div ref={root} className="absolute right-0 top-0">
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="touch relative grid size-11 place-items-center rounded-full text-forest hover:bg-paper">
        <Bell size={22} aria-hidden className={unread ? 'bell-ring' : ''} />
        {unread > 0 && (
          <span aria-hidden className="absolute right-0.5 top-0.5 grid min-w-5 place-items-center rounded-full bg-brick px-1 text-xs font-medium leading-5 text-white">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>

      {open && (
        <div role="region" aria-label="Notifications" className="absolute right-0 top-full z-40 mt-1 w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-gold/70 bg-[#fffdf8] p-2 shadow-[0_10px_30px_rgb(40_40_35/0.22)]">
          <h2 className="px-2 pb-1 pt-1 text-lg">Notifications</h2>
          {!feed.data?.items.length ? (
            <p className="px-2 py-4 text-center text-sm text-ink/70">Nothing yet. Questions, answers and the draw will show up here.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {feed.data.items.map((i) => {
                const { icon: Icon, text } = KINDS[i.kind];
                return (
                  <li key={i.id}>
                    <button type="button" onClick={() => go(i.kind)} className="flex w-full min-h-11 items-start gap-3 rounded-lg px-2 py-2 text-left hover:bg-paper">
                      <Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-forest" />
                      <span className="min-w-0 flex-1 text-sm">
                        {text}
                        <span className="block text-xs text-ink/60">{ago(i.created_at)}</span>
                      </span>
                      {(seenAtOpen.has(i.id) || !i.read) && <span aria-label="new" className="mt-1.5 size-2 shrink-0 rounded-full bg-brick" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {feed.data?.items.length ? <p className="flex items-center justify-center gap-1 px-2 pt-1 text-xs text-ink/60"><CheckCheck size={14} aria-hidden /> Marked as read</p> : null}
          <div className="mt-2 border-t border-dashed border-gold px-2 pt-2"><PhoneAlerts compact /></div>
        </div>
      )}

      <AnimatePresence>
        {toast && (
          <motion.button
            type="button" role="status" onClick={() => go(toast.kind)}
            initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
            className="fixed bottom-4 left-1/2 z-50 flex w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-gold bg-forest px-4 py-3 text-left text-white shadow-lg"
            style={{ translate: '-50% 0' }}
          >
            {(() => { const Icon = KINDS[toast.kind].icon; return <Icon size={20} aria-hidden className="shrink-0 text-[#f0cd8c]" />; })()}
            <span className="text-sm">{KINDS[toast.kind].text}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
