import { rpc, supabase } from './supabase';

const KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export type PushState =
  | 'hidden' // alerts are not set up on this site
  | 'install-first' // iPhone, not yet added to the Home Screen
  | 'unsupported'
  | 'denied' // the person said no in the browser
  | 'off'
  | 'on';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export async function pushState(): Promise<PushState> {
  if (!KEY) return 'hidden';
  if (isIos() && !isInstalled()) return 'install-first';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const registration = await navigator.serviceWorker.getRegistration('/');
  const existing = await registration?.pushManager.getSubscription();
  return existing && Notification.permission === 'granted' ? 'on' : 'off';
}

const toBytes = (base64url: string) => {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

/** Must be called from a tap. Asks permission, subscribes this device and tells the server. */
export async function enablePush() {
  if (!KEY) throw new Error('Phone alerts are not available right now.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Alerts were blocked. You can allow them in your browser settings.');
  const registration = await navigator.serviceWorker.ready;
  const subscription = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(KEY) }));
  const json = subscription.toJSON();
  await rpc('save_push_subscription', { p_endpoint: json.endpoint, p_p256dh: json.keys?.p256dh, p_auth: json.keys?.auth });
}

export async function disablePush() {
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await rpc('remove_push_subscription', { p_endpoint: subscription.endpoint }).catch(() => {});
  await subscription.unsubscribe();
}

/** After something that notifies other people: ask the server to deliver the alerts. Never blocks or fails the action. */
export function pushSoon(eventId: string) {
  if (!KEY) return;
  supabase.functions.invoke('push', { body: { eventId } }).catch(() => {});
}
