export type Status = 'draft' | 'registration_open' | 'registration_closed' | 'draw_completed' | 'completed';

export interface EventInfo {
  id: string;
  name: string;
  description: string | null;
  join_code: string;
  exchange_date: string;
  registration_deadline: string;
  participant_limit: number | null;
  status: Status;
}
export interface Person {
  id: string;
  display_name: string;
  nickname: string | null;
  avatar_url: string | null;
  is_organizer: boolean;
  joined_at: string;
}
export interface EventData { event: EventInfo; me: Person; participants: Person[] }
export interface Item { title: string; description: string | null; reference_url: string | null }
export interface Wishlist {
  favorite_things: string;
  hobbies: string;
  favorite_colors: string;
  things_to_avoid: string;
  additional_notes: string;
  design: 'list' | 'receipt' | 'tag' | 'airmail';
  colour: 'cream' | 'holly' | 'berry' | 'midnight' | 'blush';
  items: Item[];
}
export interface Question { id: string; question: string; answer: string | null }
export interface Questions { sent: Question[]; received: Question[] }
export type Recipient = Pick<Person, 'display_name' | 'nickname' | 'avatar_url'>;

export const STATUS_LABEL: Record<Status, string> = {
  draft: 'Draft',
  registration_open: 'Registration open',
  registration_closed: 'Registration closed',
  draw_completed: 'Names drawn',
  completed: 'Completed',
};
export const GIFT_STEPS = [
  ['not_started', 'Not started'], ['shopping', 'Shopping'], ['purchased', 'Purchased'], ['wrapped', 'Wrapped'], ['delivered', 'Delivered'],
] as const;

export const isDrawn = (s: Status) => s === 'draw_completed' || s === 'completed';
