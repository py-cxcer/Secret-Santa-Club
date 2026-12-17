// What phone alerts say and who gets them. No imports, so it runs in Deno and in tests.
// Alerts are generic on purpose: they never say who asked or answered.

export type Kind = 'question' | 'answer' | 'draw' | 'closed' | 'joined';
export interface Claim { kind: Kind; endpoint: string; p256dh: string; auth: string }
export interface Alert { subscription: { endpoint: string; keys: { p256dh: string; auth: string } }; payload: string }

const TEXT: Record<Kind, string> = {
  question: 'Your Secret Santa asked you a question',
  answer: 'Your recipient answered your question',
  draw: 'Names are drawn! Time to open your present',
  closed: 'Registration is closed. The draw comes next',
  joined: 'Someone new joined the event',
};
const PATH: Record<Kind, string> = { question: 'questions', answer: 'questions', draw: 'reveal', closed: '', joined: 'organize/participants' };

/** One alert per device and kind, however many notices arrived together. */
export function buildAlerts(claims: Claim[], eventId: string): Alert[] {
  const seen = new Set<string>();
  const alerts: Alert[] = [];
  for (const c of claims) {
    if (!(c.kind in TEXT)) continue;
    const key = `${c.endpoint}|${c.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    alerts.push({
      subscription: { endpoint: c.endpoint, keys: { p256dh: c.p256dh, auth: c.auth } },
      payload: JSON.stringify({
        title: 'The Secret Santa Club',
        body: TEXT[c.kind],
        url: `/events/${eventId}${PATH[c.kind] && `/${PATH[c.kind]}`}`,
        tag: `${c.kind}-${eventId}`,
      }),
    });
  }
  return alerts;
}

/** Sends every alert, and returns the devices that no longer exist so they can be forgotten. */
export async function sendAll(alerts: Alert[], send: (a: Alert) => Promise<void>): Promise<string[]> {
  const dead: string[] = [];
  await Promise.all(alerts.map(async (a) => {
    // Logged for troubleshooting: only the push service's host and its answer, never the device address or the message.
    const host = (() => { try { return new URL(a.subscription.endpoint).host; } catch { return 'unknown'; } })();
    try { await send(a); console.log(`push accepted by ${host}`); } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string };
      console.log(`push refused by ${host}: status ${err.statusCode ?? 'none'} ${String(err.body ?? err.message ?? '').slice(0, 200)}`);
      if (err.statusCode === 404 || err.statusCode === 410) dead.push(a.subscription.endpoint);
    }
  }));
  return dead;
}

interface Db { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }> }

/** Claims an event's fresh notices, sends them, and forgets devices that no longer exist. */
export async function deliver(db: Db, send: (a: Alert) => Promise<void>, eventId: string, callerId: string) {
  const claimed = await db.rpc('push_claim', { p_event: eventId, p_caller: callerId });
  if (claimed.error) return { error: claimed.error, sent: 0 };
  const alerts = buildAlerts(claimed.data as Claim[], eventId);
  console.log(`push: ${(claimed.data as Claim[] | null)?.length ?? 0} device notices, ${alerts.length} alerts to send`);
  const dead = await sendAll(alerts, send);
  if (dead.length) await db.rpc('push_forget', { p_endpoints: dead });
  return { sent: alerts.length - dead.length };
}
