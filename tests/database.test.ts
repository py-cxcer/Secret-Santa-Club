import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { draw } from '../supabase/functions/_shared/matching';
import { as, createDb } from './harness';

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [org, ann, bob, cat, outsider, newDevice] = [1, 2, 3, 4, 5, 6].map(uid);

let db: PGlite;
let event: string;
let code: string;
const ids: Record<string, string> = {};

const call = async (user: string, fn: string, ...args: unknown[]) => {
  const rows = await as(db, 'authenticated', user, `select public.${fn}(${args.map((_, i) => `$${i + 1}`)}) as r`, args);
  return rows[0].r;
};
const server = async (fn: string, sql: string, args: unknown[]) =>
  (await as(db, 'service_role', null, `select public.${fn}(${sql}) as r`, args))[0].r;
const runDraw = async () => {
  const input = await server('draw_input', '$1,$2', [event, org]);
  const pairs = draw(input.participants, input.exclusions)!;
  await server('draw_commit', '$1,$2,$3::jsonb', [event, org, JSON.stringify(pairs)]);
};

/** the user id of the person `user` is buying for */
const recipientOf = async (user: string) => {
  const name = (await call(user, 'get_assignment', event)).display_name;
  return ({ Org: org, Ann: ann, Bob: bob, Cat: cat } as Record<string, string>)[name];
};

beforeAll(async () => {
  db = await createDb();
  const day = 86_400_000;
  event = await call(org, 'create_event', 'Office', null, new Date(Date.now() + 9 * day).toISOString().slice(0, 10),
    new Date(Date.now() + 2 * day).toISOString(), 5, 20, null, 'Org');
  code = (await call(org, 'get_event', event)).event.join_code;
  for (const [u, n] of [[ann, 'Ann'], [bob, 'Bob'], [cat, 'Cat']]) await call(u, 'join_event', code, n);
  for (const p of (await call(org, 'get_event', event)).participants) ids[p.display_name] = p.id;
});

describe('joining and event management', () => {
  it('shows the invitation to signed-out visitors', async () => {
    const [{ r }] = await as(db, 'anon', null, 'select public.get_invitation($1) as r', [code]);
    expect(r).toMatchObject({ name: 'Office', organizer_name: 'Org', participant_count: 4, accepting: true });
  });

  it('does not duplicate a participant who joins twice', async () => {
    await call(ann, 'join_event', code, 'Ann again');
    expect((await call(org, 'get_event', event)).participants).toHaveLength(4);
  });

  it('blocks non-members and non-organizers', async () => {
    await expect(call(outsider, 'get_event', event)).rejects.toThrow('Event not found');
    await expect(call(ann, 'set_event_status', event, 'registration_closed')).rejects.toThrow('Only the organizer');
    await expect(call(ann, 'remove_participant', event, ids.Bob)).rejects.toThrow('Only the organizer');
    await expect(call(ann, 'add_exclusion', event, ids.Ann, ids.Bob)).rejects.toThrow('Only the organizer');
  });

  it('denies direct table access', async () => {
    for (const t of ['events', 'participants', 'assignments', 'wishlists', 'santa_questions', 'gift_status', 'recovery_credentials']) {
      await expect(as(db, 'authenticated', org, `select * from public.${t}`)).rejects.toThrow('permission denied');
    }
    await expect(as(db, 'authenticated', org, `update public.events set status='draft'`)).rejects.toThrow('permission denied');
  });
});

describe('the draw', () => {
  it('cannot be run from the browser or before registration closes', async () => {
    await expect(call(org, 'draw_input', event, org)).rejects.toThrow('permission denied');
    await expect(server('draw_input', '$1,$2', [event, org])).rejects.toThrow('Close registration');
  });

  it('runs once, respects exclusions, and cannot be repeated or reset', async () => {
    await call(org, 'add_exclusion', event, ids.Org, ids.Ann, true);
    await call(org, 'set_event_status', event, 'registration_closed');
    await expect(call(outsider, 'join_event', code, 'Late')).rejects.toThrow('closed');
    await expect(server('draw_input', '$1,$2', [event, ann])).rejects.toThrow('Only the organizer');
    await runDraw();

    const { rows } = await db.query<any>('select giver_id, receiver_id from public.assignments');
    expect(rows).toHaveLength(4);
    expect(rows.some((r) => r.giver_id === ids.Org && r.receiver_id === ids.Ann)).toBe(false);
    await expect(runDraw()).rejects.toThrow('already happened');
    await expect(call(org, 'set_event_status', event, 'registration_open')).rejects.toThrow('not allowed');
    await expect(call(org, 'remove_participant', event, ids.Bob)).rejects.toThrow();
  });

  it('returns only your own recipient, and nothing to outsiders', async () => {
    const mine = await call(org, 'get_assignment', event);
    expect(Object.keys(mine).sort()).toEqual(['avatar_url', 'display_name', 'nickname']);
    await expect(call(outsider, 'get_assignment', event)).rejects.toThrow('Event not found');
  });
});

describe('wishlists and questions', () => {
  it('shows a wishlist to its owner and their Santa only', async () => {
    const target = await recipientOf(ann);
    await call(target, 'save_wishlist', event, JSON.stringify({ hobbies: 'knitting' }),
      JSON.stringify([{ title: 'Yarn', reference_url: 'https://example.com' }]));
    expect(await call(ann, 'get_recipient_wishlist', event)).toMatchObject({ hobbies: 'knitting', items: [{ title: 'Yarn' }] });
    // every other member only ever gets their own recipient's list
    for (const other of [org, bob, cat].filter((u) => u !== target)) {
      if ((await recipientOf(other)) !== target) expect(await call(other, 'get_recipient_wishlist', event)).toBeNull();
    }
    await expect(call(target, 'save_wishlist', event, '{}',
      JSON.stringify([{ title: 'x', reference_url: 'javascript:alert(1)' }]))).rejects.toThrow('http');
  });

  it('saves a list style, keeps it when not sent, and rejects unknown ones', async () => {
    const save = (fields: object) => call(ann, 'save_wishlist', event, JSON.stringify(fields), '[]');
    await save({ design: 'tag', colour: 'holly' });
    await save({ hobbies: 'chess' });
    expect(await call(ann, 'get_wishlist', event)).toMatchObject({ design: 'tag', colour: 'holly', hobbies: 'chess' });
    await expect(save({ design: 'poster' })).rejects.toThrow('check constraint');
  });

  it('keeps the asker anonymous, allows one answer and five questions', async () => {
    const target = await recipientOf(ann);
    await call(ann, 'ask_question', event, 'Favourite snack?');
    const inbox = (await call(target, 'get_questions', event)).received;
    expect(Object.keys(inbox[0]).sort()).toEqual(['answer', 'id', 'question']);

    const stranger = [org, bob, cat].find((u) => u !== target)!;
    await expect(call(stranger, 'answer_question', inbox[0].id, 'nope')).rejects.toThrow('not found');
    await expect(call(ann, 'answer_question', inbox[0].id, 'nope')).rejects.toThrow('not found');
    await call(target, 'answer_question', inbox[0].id, 'Pretzels');
    await expect(call(target, 'answer_question', inbox[0].id, 'again')).rejects.toThrow('already');
    expect((await call(ann, 'get_questions', event)).sent[0].answer).toBe('Pretzels');

    for (let i = 0; i < 4; i++) await call(ann, 'ask_question', event, `q${i}`);
    await expect(call(ann, 'ask_question', event, 'sixth')).rejects.toThrow('five');
  });

  it('limits notifications to their owner', async () => {
    const rows = await as(db, 'authenticated', ann, 'select participant_id from public.notifications');
    expect(rows.every((r) => r.participant_id === ids.Ann)).toBe(true);
    expect(await as(db, 'authenticated', outsider, 'select * from public.notifications')).toHaveLength(0);
  });

  it('shows the organizer totals only', async () => {
    await call(ann, 'set_gift_status', event, 'purchased');
    expect(await call(org, 'gift_progress', event)).toEqual({ not_started: 3, purchased: 1 });
    await expect(call(ann, 'gift_progress', event)).rejects.toThrow('Only the organizer');
  });
});

describe('recovery', () => {
  it('moves memberships to a new device once, and supports revocation', async () => {
    const first = await call(org, 'create_recovery_code');
    const second = await call(org, 'create_recovery_code');
    expect(await call(newDevice, 'recover_account', first)).toBe(-1);
    expect(await call(newDevice, 'recover_account', second)).toBe(1);
    await expect(call(org, 'get_event', event)).rejects.toThrow('Event not found');
    expect((await call(newDevice, 'get_event', event)).me.is_organizer).toBe(true);
    expect(await call(newDevice, 'gift_progress', event)).toBeTruthy();
    expect(await call(outsider, 'recover_account', second)).toBe(-1);

    const revoked = await call(newDevice, 'create_recovery_code');
    await call(newDevice, 'revoke_recovery_code');
    expect(await call(outsider, 'recover_account', revoked)).toBe(-1);
  });
});

describe('deleting an event', () => {
  it('needs the organizer and the exact name, and removes everything', async () => {
    // the organizer moved to a new device in the recovery test
    await expect(call(ann, 'delete_event', event, 'Office')).rejects.toThrow('Only the organizer');
    await expect(call(newDevice, 'delete_event', event, 'office party')).rejects.toThrow('does not match');
    await expect(as(db, 'anon', null, 'select public.delete_event($1, $2)', [event, 'Office'])).rejects.toThrow('permission denied');
    await call(newDevice, 'delete_event', event, 'Office');
    for (const table of ['events', 'participants', 'assignments', 'wishlists', 'santa_questions', 'gift_status', 'notifications']) {
      expect((await db.query<any>(`select count(*)::int as n from public.${table}`)).rows[0].n).toBe(0);
    }
  });
});

describe('security', () => {
  const tables = ['push_subscriptions', 'events', 'participants', 'exclusions', 'assignments', 'wishlists', 'wishlist_items', 'santa_questions', 'gift_status', 'notifications', 'recovery_credentials'];

  it('has row level security on every table', async () => {
    const { rows } = await db.query<any>(`select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relkind = 'r'`);
    expect(rows.length).toBe(tables.length);
    for (const r of rows) expect([r.relname, r.relrowsecurity]).toEqual([r.relname, true]);
  });

  it('gives signed-out visitors no table access at all', async () => {
    for (const t of tables) {
      await expect(as(db, 'anon', null, `select * from public.${t}`)).rejects.toThrow('permission denied');
      await expect(as(db, 'anon', null, `delete from public.${t}`)).rejects.toThrow('permission denied');
    }
  });

  it('lets signed-in users write to no table directly', async () => {
    for (const t of tables) {
      await expect(as(db, 'authenticated', ann, `insert into public.${t} default values`)).rejects.toThrow('permission denied');
      await expect(as(db, 'authenticated', ann, `delete from public.${t}`)).rejects.toThrow('permission denied');
    }
  });

  it('lets signed-out visitors call only the invitation lookup', async () => {
    const { rows } = await db.query<any>(`select p.oid::regprocedure::text as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
    expect(rows.length).toBeGreaterThan(20);
    for (const r of rows) {
      const allowed = (await db.query<any>(`select has_function_privilege('anon', $1, 'execute') as ok`, [r.sig])).rows[0].ok;
      expect([r.proname, allowed]).toEqual([r.proname, r.proname === 'get_invitation']);
    }
  });

  it('keeps the draw functions away from every browser role', async () => {
    for (const sig of ['public.draw_input(uuid,uuid)', 'public.draw_commit(uuid,uuid,jsonb)']) {
      for (const role of ['anon', 'authenticated']) {
        expect((await db.query<any>(`select has_function_privilege($1, $2, 'execute') as ok`, [role, sig])).rows[0].ok).toBe(false);
      }
    }
  });

  it('treats hostile text as plain data', async () => {
    const [{ r: none }] = await as(db, 'anon', null, 'select public.get_invitation($1) as r', [`' or '1'='1`]);
    expect(none).toBeNull();
    const [{ r: also }] = await as(db, 'anon', null, 'select public.get_invitation($1) as r', [`x'; drop table public.events; --`]);
    expect(also).toBeNull();
    expect((await db.query<any>('select count(*)::int as n from pg_tables where tablename = $1', ['events'])).rows[0].n).toBe(1);
  });

  it('rejects pictures that are not in the caller\'s own folder', async () => {
    const mine = `https://x.supabase.co/storage/v1/object/public/avatars/${uid(7)}/a.webp`;
    await expect(call(uid(7), 'join_event', 'NOSUCH', 'Eve', null, 'https://evil.example/a.png')).rejects.toThrow();
    await expect(call(uid(7), 'create_event', 'T', null, '2999-01-01', '2999-01-01T00:00:00Z', null, null, null, 'Eve')).resolves.toBeTruthy();
    const eventId = (await call(uid(7), 'my_events'))[0].id;
    await expect(call(uid(7), 'update_profile', eventId, 'Eve', null, `https://x.supabase.co/storage/v1/object/public/avatars/${uid(8)}/a.webp`)).rejects.toThrow('could not be used');
    await expect(call(uid(7), 'update_profile', eventId, 'Eve', null, 'javascript:alert(1)')).rejects.toThrow('could not be used');
    await call(uid(7), 'update_profile', eventId, 'Eve', null, mine); // their own folder is accepted
  });

  it('accepts only the built-in avatars that really exist', async () => {
    await call(uid(7), 'create_event', 'T', null, '2999-01-01', '2999-01-01T00:00:00Z', null, null, null, 'Eve');
    const eventId = (await call(uid(7), 'my_events'))[0].id;
    await call(uid(7), 'update_profile', eventId, 'Eve', null, '/assets/avatars/snoopy-01.webp');
    await call(uid(7), 'update_profile', eventId, 'Eve', null, '/assets/avatars/snoopy-16.webp');
    for (const bad of ['/assets/avatars/snoopy-17.webp', '/assets/avatars/snoopy-00.webp', '/assets/avatars/../x.webp', '//evil.example/assets/avatars/snoopy-01.webp', '/assets/avatars/snoopy-01.webp?x']) {
      await expect(call(uid(7), 'update_profile', eventId, 'Eve', null, bad)).rejects.toThrow('could not be used');
    }
  });

  it('limits repeated attempts', async () => {
    for (let i = 0; i < 10; i++) expect(await call(uid(9), 'recover_account', 'wrong-code')).toBe(-1);
    await expect(call(uid(9), 'recover_account', 'wrong-code')).rejects.toThrow('Too many attempts');
  });
});

describe('notifications', () => {
  const org2 = uid(21), a = uid(22), b = uid(23), c = uid(24);
  let ev: string;
  const feed = async (user: string) => call(user, 'get_notifications', ev);

  it('tells people what happened without saying who did it', async () => {
    ev = await call(org2, 'create_event', 'Bell', null, '2999-01-01', '2999-01-01T00:00:00Z', null, null, null, 'Org');
    const code2 = (await call(org2, 'get_event', ev)).event.join_code;
    for (const [u, n] of [[a, 'A'], [b, 'B'], [c, 'C']]) await call(u, 'join_event', code2, n);
    expect((await feed(org2)).items.map((i: any) => i.kind)).toEqual(['joined', 'joined', 'joined']);
    expect((await feed(a)).unread).toBe(0);

    await call(org2, 'set_event_status', ev, 'registration_closed');
    for (const u of [a, b, c]) expect((await feed(u)).items.map((i: any) => i.kind)).toEqual(['closed']);
    expect((await feed(org2)).items.every((i: any) => i.kind === 'joined')).toBe(true);

    const input = await server('draw_input', '$1,$2', [ev, org2]);
    await server('draw_commit', '$1,$2,$3::jsonb', [ev, org2, JSON.stringify(draw(input.participants, input.exclusions))]);
    for (const u of [org2, a, b, c]) expect((await feed(u)).items[0].kind).toBe('draw');
  });

  it('notifies only the person a question or answer is for', async () => {
    const santa = [org2, a, b, c];
    const names: Record<string, string> = { [org2]: 'Org', [a]: 'A', [b]: 'B', [c]: 'C' };
    const asker = santa[0];
    const recipientName = (await call(asker, 'get_assignment', ev)).display_name;
    const recipient = santa.find((u) => names[u] === recipientName)!;
    const others = santa.filter((u) => u !== asker && u !== recipient);
    const before = Object.fromEntries(await Promise.all(santa.map(async (u) => [u, (await feed(u)).items.length])));

    await call(asker, 'ask_question', ev, 'Snack?');
    expect((await feed(recipient)).items.length).toBe(before[recipient] + 1);
    expect((await feed(recipient)).items[0]).toMatchObject({ kind: 'question', read: false });
    for (const u of [asker, ...others]) expect((await feed(u)).items.length).toBe(before[u]);
    expect(Object.keys((await feed(recipient)).items[0]).sort()).toEqual(['created_at', 'id', 'kind', 'read']);

    const q = (await call(recipient, 'get_questions', ev)).received[0];
    await call(recipient, 'answer_question', q.id, 'Pretzels');
    expect((await feed(asker)).items[0].kind).toBe('answer');
    expect((await feed(recipient)).items[0].kind).toBe('question');
  });

  it('marks only your own notifications as read', async () => {
    expect((await feed(a)).unread).toBeGreaterThan(0);
    const bBefore = (await feed(b)).unread;
    await call(a, 'mark_notifications_read', ev);
    expect((await feed(a)).unread).toBe(0);
    expect((await feed(b)).unread).toBe(bBefore);
    await expect(call(uid(30), 'get_notifications', ev)).rejects.toThrow('Event not found');
    await expect(call(uid(30), 'mark_notifications_read', ev)).rejects.toThrow('Event not found');
  });
});

describe('phone alerts', () => {
  const o = uid(41), a = uid(42), b = uid(43), c = uid(44), outsider2 = uid(45);
  const sub = (n: number) => [`https://push.example/send/${n}`, 'p256-key-' + n, 'auth-' + n];
  const claim = (caller: string, ev2: string) => server('push_claim', '$1,$2', [ev2, caller]);
  let ev2: string;

  it('stores a device only for its owner, over https, and moves it when it changes hands', async () => {
    ev2 = await call(o, 'create_event', 'Push', null, '2999-01-01', '2999-01-01T00:00:00Z', null, null, null, 'O');
    const code2 = (await call(o, 'get_event', ev2)).event.join_code;
    for (const [u, n] of [[a, 'A'], [b, 'B'], [c, 'C']]) await call(u, 'join_event', code2, n);
    await call(a, 'save_push_subscription', ...sub(1));
    await call(b, 'save_push_subscription', ...sub(2));
    await expect(call(a, 'save_push_subscription', 'http://insecure.example/x', 'k', 'a')).rejects.toThrow('check constraint');
    await expect(as(db, 'anon', null, 'select public.save_push_subscription($1,$2,$3)', sub(3))).rejects.toThrow('permission denied');
    await call(c, 'save_push_subscription', ...sub(1)); // the same phone, now used by someone else
    expect((await db.query<any>('select user_id from public.push_subscriptions where endpoint = $1', [sub(1)[0]])).rows[0].user_id).toBe(c);
    await call(c, 'remove_push_subscription', sub(2)[0]); // not theirs: nothing happens
    expect((await db.query<any>('select count(*)::int as n from public.push_subscriptions where endpoint = $1', [sub(2)[0]])).rows[0].n).toBe(1);
    await call(a, 'save_push_subscription', ...sub(1)); // and back again
  });

  it('keeps the sending function away from browsers and strangers', async () => {
    await expect(call(a, 'push_claim', ev2, a)).rejects.toThrow('permission denied');
    await expect(as(db, 'anon', null, 'select public.push_claim($1,$2)', [ev2, a])).rejects.toThrow('permission denied');
    await expect(claim(outsider2, ev2)).rejects.toThrow('Event not found');
  });

  it('hands each fresh notice over once, to the right devices, with no sender in it', async () => {
    await call(o, 'set_event_status', ev2, 'registration_closed');
    const first = await claim(o, ev2);
    // A and B subscribed (C has none, the organizer has none); "closed" goes to A, B and C
    expect(first.map((r: any) => r.kind).sort()).toEqual(['closed', 'closed']);
    expect(first.map((r: any) => r.endpoint).sort()).toEqual([sub(1)[0], sub(2)[0]].sort());
    for (const r of first) expect(Object.keys(r).sort()).toEqual(['auth', 'endpoint', 'kind', 'p256dh']);
    expect(await claim(o, ev2)).toEqual([]); // nothing is sent twice
    expect((await db.query<any>('select count(*)::int as n from public.notifications where pushed_at is null and event_id = $1', [ev2])).rows[0].n).toBe(0);
  });

  it('ignores old notices and forgets dead devices', async () => {
    await db.query("update public.notifications set pushed_at = null, created_at = now() - interval '2 hours' where event_id = $1", [ev2]);
    expect(await claim(o, ev2)).toEqual([]);
    await server('push_forget', '$1::text[]', [[sub(2)[0]]]);
    expect((await db.query<any>('select count(*)::int as n from public.push_subscriptions where endpoint = $1', [sub(2)[0]])).rows[0].n).toBe(0);
  });

  it('keeps at most ten devices per person', async () => {
    for (let i = 10; i < 25; i++) await call(a, 'save_push_subscription', ...sub(i));
    expect((await db.query<any>('select count(*)::int as n from public.push_subscriptions where user_id = $1', [a])).rows[0].n).toBe(10);
  });
});
