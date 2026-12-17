import { createClient, FunctionsHttpError } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configured = Boolean(url && key);
export const supabase = createClient(url || 'http://localhost:54321', key || 'missing');

const GENERIC = 'Something went wrong. Please check your connection and try again.';

/** Call a database function. Only messages we wrote ourselves reach the user. */
export async function rpc<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.code === 'P0001' ? error.message : GENERIC);
  return data as T;
}

/** Reuse the anonymous session, or create one. */
export async function ensureSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const created = await supabase.auth.signInAnonymously();
  if (created.error || !created.data.user) throw new Error(GENERIC);
  return created.data.user.id;
}

export async function runDraw(eventId: string) {
  const { error } = await supabase.functions.invoke('draw', { body: { eventId } });
  if (!error) return;
  const body = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
  throw new Error(body?.error ?? GENERIC);
}

/** The picture to save: an uploaded file, a built-in avatar, or whatever the person already had. */
export async function resolveAvatar(choice: { file?: File; preset?: string }, current: string | null) {
  if (choice.file) return uploadAvatar(choice.file);
  return choice.preset ?? current;
}

/** Shrinks the picture in the browser before uploading it. */
export async function uploadAvatar(file: File) {
  const uid = await ensureSession();
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a picture we can read.');
  });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/webp', 0.85));
  const path = `${uid}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`;
  const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: blob.type });
  if (error) throw new Error('The picture could not be uploaded.');
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}
