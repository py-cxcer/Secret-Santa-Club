export const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export function countdown(date: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(`${date}T00:00`).getTime() - today.getTime()) / 86_400_000);
  if (days > 1) return `${days} days until the exchange`;
  if (days === 1) return 'The exchange is tomorrow!';
  if (days === 0) return 'The exchange is today!';
  return 'The exchange has happened';
}
