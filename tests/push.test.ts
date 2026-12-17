import * as webpushModule from 'web-push';
import { describe, expect, it } from 'vitest';
import { buildAlerts, sendAll, type Claim } from '../supabase/functions/_shared/push';

const webpush: typeof import('web-push') = (webpushModule as any).default ?? webpushModule;
const EVENT = '11111111-1111-4111-8111-111111111111';
const claim = (kind: Claim['kind'], n = 1): Claim => ({ kind, endpoint: `https://push.example/${n}`, p256dh: 'k', auth: 'a' });

describe('phone alert wording', () => {
  it('says what happened without naming anyone, and points to the right page', () => {
    const [q, d, c] = ['question', 'draw', 'closed'].map((k) => JSON.parse(buildAlerts([claim(k as Claim['kind'])], EVENT)[0].payload));
    expect(q).toMatchObject({ body: 'Your Secret Santa asked you a question', url: `/events/${EVENT}/questions` });
    expect(d).toMatchObject({ body: 'Names are drawn! Time to open your present', url: `/events/${EVENT}/reveal` });
    expect(c.url).toBe(`/events/${EVENT}`);
    for (const p of [q, d, c]) expect(Object.keys(p).sort()).toEqual(['body', 'tag', 'title', 'url']);
  });

  it('sends one alert per device and kind', () => {
    const alerts = buildAlerts([claim('question'), claim('question'), claim('answer'), claim('question', 2)], EVENT);
    expect(alerts.length).toBe(3);
  });

  it('ignores kinds it does not know', () => {
    expect(buildAlerts([{ ...claim('question'), kind: 'bogus' as never }], EVENT)).toEqual([]);
  });
});

describe('sending', () => {
  it('reports devices that are gone, and keeps going when one fails', async () => {
    const alerts = buildAlerts([claim('draw', 1), claim('draw', 2), claim('draw', 3)], EVENT);
    const sent: string[] = [];
    const dead = await sendAll(alerts, async (a) => {
      if (a.subscription.endpoint.endsWith('/2')) throw Object.assign(new Error('gone'), { statusCode: 410 });
      if (a.subscription.endpoint.endsWith('/3')) throw Object.assign(new Error('busy'), { statusCode: 500 });
      sent.push(a.subscription.endpoint);
    });
    expect(dead).toEqual(['https://push.example/2']);
    expect(sent).toEqual(['https://push.example/1']);
  });

  it('produces a correctly signed and encrypted push message', async () => {
    const vapid = webpush.generateVAPIDKeys();
    const browser = webpush.generateVAPIDKeys(); // stands in for the phone's own key pair
    const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
    const [alert] = buildAlerts([{ kind: 'question', endpoint: 'https://push.example/abc', p256dh: browser.publicKey, auth }], EVENT);
    const request = webpush.generateRequestDetails(alert.subscription, alert.payload, {
      vapidDetails: { subject: 'https://secret-santa-club-seven.vercel.app', publicKey: vapid.publicKey, privateKey: vapid.privateKey },
      TTL: 60,
    });
    expect(request.headers['Content-Encoding']).toBe('aes128gcm');
    expect(request.headers.Authorization).toMatch(/^vapid t=.+, k=.+$/);
    expect(request.body.toString('latin1')).not.toContain('Secret Santa asked'); // the body is encrypted
    expect(request.endpoint).toBe('https://push.example/abc');
  });
});
