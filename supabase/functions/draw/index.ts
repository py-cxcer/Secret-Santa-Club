// Runs the secret draw. The mapping never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';
import { draw } from '../_shared/matching.ts';
import { deliver } from '../_shared/push.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const token = req.headers.get('Authorization')?.replace('Bearer ', '') ?? '';
  const { data: auth } = await db.auth.getUser(token);
  if (!auth.user) return reply({ error: 'Please sign in first.' }, 401);

  const { eventId } = await req.json().catch(() => ({}));
  if (typeof eventId !== 'string') return reply({ error: 'Missing event.' }, 400);

  // only messages we wrote ourselves (P0001) are shown to the user
  const fail = (e: { code?: string; message: string }) => {
    if (e.code === 'P0001') return reply({ error: e.message }, 400);
    console.error('draw failed', e.code);
    return reply({ error: 'The draw could not be completed. Please try again.' }, 500);
  };

  const input = await db.rpc('draw_input', { p_event: eventId, p_user: auth.user.id });
  if (input.error) return fail(input.error);

  const pairs = draw(input.data.participants, input.data.exclusions);
  if (!pairs) {
    return reply({ error: 'No valid draw is possible with these restrictions. Remove some exclusions and try again.' }, 400);
  }

  const commit = await db.rpc('draw_commit', { p_event: eventId, p_user: auth.user.id, p_pairs: pairs });
  if (commit.error) return fail(commit.error);
  // phone alerts are a bonus: a problem here must never undo or fail a finished draw
  try {
    const publicKey = Deno.env.get('VAPID_PUBLIC_KEY'), privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    if (publicKey && privateKey) {
      webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://secret-santa-club-seven.vercel.app', publicKey, privateKey);
      await deliver(db, (a) => webpush.sendNotification(a.subscription, a.payload, { TTL: 60 * 60 * 24, urgency: 'high' }).then(() => {}), eventId, auth.user.id);
    }
  } catch (e) { console.error('alerts failed', (e as Error).message); }
  return reply({ ok: true });
});
