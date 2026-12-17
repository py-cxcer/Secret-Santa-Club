import { ExternalLink } from 'lucide-react';
import type { Wishlist } from '../lib/types';

export const FIELDS = [
  ['favorite_things', 'Things I love', 1000],
  ['hobbies', 'Hobbies and interests', 1000],
  ['favorite_colors', 'Favorite colors', 300],
  ['things_to_avoid', 'Things to avoid', 1000],
  ['additional_notes', 'Additional notes', 1000],
] as const;

export const DESIGNS = [['list', 'Shopping list'], ['receipt', 'Till receipt'], ['tag', 'Gift tag'], ['airmail', 'Airmail letter']] as const;
export const COLOURS = [['cream', 'Cream'], ['holly', 'Holly green'], ['berry', 'Berry red'], ['midnight', 'Midnight blue'], ['blush', 'Blush pink']] as const;

const TITLE = { list: 'Santa’s shopping list', receipt: 'North Pole Stores', tag: 'To: Santa', airmail: 'Post to the North Pole' };

export default function ShoppingList({ data, empty, design = 'list', colour = 'cream' }: {
  data: Wishlist | null;
  empty: string;
  /** used for the preview; a saved list carries its own style */
  design?: Wishlist['design'];
  colour?: Wishlist['colour'];
}) {
  const style = data?.design ?? design;
  return (
    <div className={`slip-shadow slip-${style} mx-auto max-w-md`}>
      <article className={`slip colour-${data?.colour ?? colour}`}>
        <header className="relative mb-2 text-center">
          <img src="/assets/characters/santa-shades.png" alt="" width={320} height={348} className="absolute -top-3 -left-1 h-auto w-12 -rotate-6" />
          {(style === 'list' || style === 'airmail') && (
            <img src="/assets/decorations/postage-stamp.svg" alt="" className="absolute -top-2 right-0 w-9 rotate-6" />
          )}
          <h2 className="px-10 text-3xl">{TITLE[style]}</h2>
          <span aria-hidden className="divider mt-2" />
        </header>
        {!data ? <p className="py-4 text-center">{empty}</p> : (
          <>
            <dl>
              {FIELDS.filter(([k]) => data[k]).map(([k, label]) => (
                <div key={k} className="slip-row">
                  <dt className="text-xs uppercase tracking-widest opacity-75">{label}</dt>
                  <dd className="slip-text whitespace-pre-wrap">{data[k]}</dd>
                </div>
              ))}
            </dl>
            {data.items.length > 0 && (
              <>
                <h3 className="mt-5 text-xl">Gift ideas</h3>
                <ul>
                  {data.items.map((i, n) => (
                    <li key={n} className="slip-row flex gap-3">
                      <span aria-hidden className="mt-2 size-4 shrink-0 rounded-sm border-2 border-current" />
                      <span className="min-w-0">
                        <span className="slip-text">{i.title}</span>
                        {i.description && <span className="block text-sm opacity-80">{i.description}</span>}
                        {i.reference_url && /^https?:\/\//i.test(i.reference_url) && (
                          <a className="touch flex w-fit items-center gap-1 text-sm underline" href={i.reference_url} target="_blank" rel="noreferrer noopener">
                            Link <ExternalLink size={13} />
                          </a>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        {style === 'receipt' && <span aria-hidden className="barcode mt-5" />}
        <p className="hand mt-4 text-center">Shh… keep it secret.</p>
      </article>
    </div>
  );
}
