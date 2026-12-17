import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import GrowingTextarea from '../components/GrowingTextarea';
import ShoppingList, { COLOURS, DESIGNS, FIELDS } from '../components/ShoppingList';
import { Card, Feedback, Field, Loading } from '../components/ui';
import { useAction, useLoad } from '../lib/hooks';
import { rpc } from '../lib/supabase';
import type { Item, Wishlist } from '../lib/types';
import { useEvent } from './EventLayout';

export function MyWishlist() {
  const { event } = useEvent();
  const { data, loading, error } = useLoad(() => rpc<Wishlist | null>('get_wishlist', { p_event: event.id }), [event.id]);
  if (loading) return <Loading />;
  if (error) return <Feedback error={error} />;
  return <Editor initial={data ?? null} />;
}

function Editor({ initial }: { initial: Wishlist | null }) {
  const { event } = useEvent();
  const [items, setItems] = useState(() => (initial?.items ?? []).map((i) => ({ ...i, key: crypto.randomUUID() })));
  const { busy, error, done, run } = useAction();
  const [fields, setFields] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, initial?.[k] ?? ''])) as Omit<Wishlist, 'items' | 'design' | 'colour'>);
  const [design, setDesign] = useState<Wishlist['design']>(initial?.design ?? 'list');
  const [colour, setColour] = useState<Wishlist['colour']>(initial?.colour ?? 'cream');
  const written = items.filter((i) => i.title.trim());
  const preview = written.length || Object.values(fields).some((v) => v.trim()) ? { ...fields, items: written } : null;
  const change = (key: string, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
    <form
      className="min-w-0 space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => rpc('save_wishlist', {
          p_event: event.id,
          p_fields: { ...fields, design, colour },
          p_items: items.map(({ key: _, ...item }) => item),
        }), 'Wishlist saved.');
      }}
    >
      <Card>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="mb-1">My wishlist</h2>
            <p className="text-sm text-ink/70">Only you and your Secret Santa can see this.</p>
          </div>
          <img src="/assets/characters/wreath-cat.png" alt="" width={320} height={337} className="h-auto w-28 shrink-0" />
        </div>
        <div className="space-y-3">
          {FIELDS.map(([name, label, max]) => (
            <Field key={name} label={label}>
              <GrowingTextarea name={name} rows={2} maxLength={max} value={fields[name]}
                onChange={(e) => setFields((f) => ({ ...f, [name]: e.target.value }))} />
            </Field>
          ))}
        </div>
      </Card>
      <Card title="Gift ideas">
        <ul className="space-y-4">
          {items.map((item, n) => (
            <li key={item.key} className="space-y-2 border-b border-dashed border-gold pb-4">
              <div className="flex gap-2">
                <input className="input" aria-label={`Idea ${n + 1} title`} placeholder="Gift idea" required maxLength={120}
                  value={item.title} onChange={(e) => change(item.key, { title: e.target.value })} />
                <button type="button" className="btn btn-quiet" aria-label={`Remove idea ${n + 1}`}
                  onClick={() => setItems((list) => list.filter((i) => i.key !== item.key))}><Trash2 size={16} /></button>
              </div>
              <GrowingTextarea rows={1} aria-label={`Idea ${n + 1} details`} placeholder="Details (optional)" maxLength={500}
                value={item.description ?? ''} onChange={(e) => change(item.key, { description: e.target.value })} />
              <input className="input" type="url" pattern="https?://.+" aria-label={`Idea ${n + 1} link`} placeholder="https:// link (optional)" maxLength={500}
                value={item.reference_url ?? ''} onChange={(e) => change(item.key, { reference_url: e.target.value })} />
            </li>
          ))}
        </ul>
        {items.length < 30 && (
          <button type="button" className="btn btn-quiet mt-3"
            onClick={() => setItems((list) => [...list, { key: crypto.randomUUID(), title: '', description: '', reference_url: '' }])}>
            <Plus size={16} /> Add an idea
          </button>
        )}
      </Card>
      <Feedback error={error} done={done} />
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save wishlist'}</button>
    </form>
    <aside aria-label="Preview" className="min-w-0 md:sticky md:top-4">
      <p className="hand mb-3 text-center">How your Santa will see it</p>
      <fieldset className="mb-3 flex flex-wrap justify-center gap-2">
        <legend className="sr-only">Design</legend>
        {DESIGNS.map(([value, label]) => (
          <label key={value} className="choice rounded-full bg-paper px-3 py-1.5 text-sm">
            <input type="radio" name="design" className="sr-only" checked={design === value} onChange={() => setDesign(value)} />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="mb-4 flex justify-center gap-3">
        <legend className="sr-only">Colour</legend>
        {COLOURS.map(([value, label]) => (
          <label key={value} title={label} className={`choice swatch colour-${value}`}>
            <input type="radio" name="colour" className="sr-only" checked={colour === value} onChange={() => setColour(value)} aria-label={label} />
          </label>
        ))}
      </fieldset>
      <ShoppingList data={preview && { ...preview, design, colour }} design={design} colour={colour} empty="Start typing and your list appears here." />
    </aside>
    </div>
  );
}

export function RecipientWishlist() {
  const { event, version } = useEvent();
  const { data, loading, error } = useLoad(() => rpc<Wishlist | null>('get_recipient_wishlist', { p_event: event.id }), [event.id, version]);
  if (loading) return <Loading />;
  if (error) return <Feedback error={error} />;

  return (
    <div className="space-y-6">
      <ShoppingList data={data ?? null} empty="They haven’t written a wishlist yet. Try asking a question." />
      <div className="text-center">
        <Link className="btn btn-green" to={`/events/${event.id}/questions`}>Ask anonymously</Link>
      </div>
    </div>
  );
}
