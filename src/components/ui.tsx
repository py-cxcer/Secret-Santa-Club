import type { ReactNode } from 'react';
import type { Person } from '../lib/types';

export const Card = ({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) => (
  <section className={`card ${className}`}>
    {title && <h2 className="mb-3">{title}</h2>}
    {children}
  </section>
);

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block">
    <span className="mb-1 block text-sm font-medium">
      {label} {hint && <span className="font-normal text-ink/60">({hint})</span>}
    </span>
    {children}
  </label>
);

export function Feedback({ error, done }: { error?: string; done?: string }) {
  if (error) return <p role="alert" className="rounded-md border border-brick bg-pink/30 p-3 text-sm">{error}</p>;
  if (done) return <p role="status" className="rounded-md border border-forest/50 bg-forest/10 p-3 text-sm">{done}</p>;
  return null;
}

export const Loading = () => (
  <div role="status" className="flex flex-col items-center gap-2 py-16">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcSet="/assets/characters/santa-cat-still.png" />
      <img src="/assets/characters/santa-cat-happy.webp" alt="" width={437} height={385} className="h-auto w-28" />
    </picture>
    <p className="hand">Fetching the sleigh…</p>
  </div>
);

export const Avatar = ({ person }: { person: Pick<Person, 'display_name' | 'avatar_url'> }) =>
  person.avatar_url ? (
    <img src={person.avatar_url} alt="" loading="lazy" className="size-10 shrink-0 rounded-full border-2 border-gold object-cover" />
  ) : (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-gold bg-paper font-display text-xl font-bold text-forest">
      {person.display_name.charAt(0).toUpperCase()}
    </span>
  );

export const PersonName = ({ person }: { person: Person }) => (
  <span className="min-w-0">
    {person.display_name}
    {person.nickname && <span className="text-ink/60"> “{person.nickname}”</span>}
    {person.is_organizer && <span className="ml-2 rounded bg-gold/30 px-1.5 py-0.5 text-xs">Organizer</span>}
  </span>
);
