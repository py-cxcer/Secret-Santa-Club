// Sends phone alerts for an event's fresh notifications. The caller must be a member of the event,
// but cannot choose what is sent: only real, unsent notices are delivered, each once.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';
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

  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!publicKey || !privateKey) return reply({ sent: 0 }); // alerts are not set up; the in-app bell still works
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'https://secret-santa-club-seven.vercel.app', publicKey, privateKey);

  const result = await deliver(db, (a) => webpush.sendNotification(a.subscription, a.payload, { TTL: 60 * 60 * 24, urgency: 'high' }).then(() => {}), eventId, auth.user.id);
  if (result.error) {
    const ours = result.error.code === 'P0001';
    return reply({ error: ours ? result.error.message : 'Could not send alerts.' }, ours ? 400 : 500);
  }
  return reply({ sent: result.sent });
});
