/** Built-in avatars people can pick instead of uploading a photo. File names must match the database rule in migration 0008. */
export const AVATARS = Array.from({ length: 16 }, (_, i) => `/assets/avatars/snoopy-${String(i + 1).padStart(2, '0')}.webp`);

/** What someone picked on a profile form: an uploaded file, a built-in avatar, or nothing new. */
export interface AvatarChoice { file?: File; preset?: string }
