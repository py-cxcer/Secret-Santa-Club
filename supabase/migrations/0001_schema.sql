-- The Secret Santa Club: tables, constraints, row level security.
-- Design: browsers never read or write tables directly. Everything goes through
-- the security definer functions in 0002. The only exception is `notifications`,
-- which members may read (their own rows) so Realtime can deliver updates.

create schema if not exists private;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 1000),
  join_code text not null unique,
  exchange_date date not null,
  registration_deadline timestamptz not null,
  minimum_budget numeric(10,2) check (minimum_budget >= 0),
  maximum_budget numeric(10,2) check (maximum_budget >= 0),
  participant_limit int check (participant_limit between 3 and 200),
  organizer_id uuid not null,
  status text not null default 'registration_open'
    check (status in ('draft','registration_open','registration_closed','draw_completed','completed')),
  created_at timestamptz not null default now(),
  check (minimum_budget is null or maximum_budget is null or minimum_budget <= maximum_budget)
);

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  auth_user_id uuid not null,
  display_name text not null check (char_length(display_name) between 1 and 40),
  nickname text check (char_length(nickname) <= 40),
  avatar_url text check (char_length(avatar_url) <= 500),
  is_organizer boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (event_id, auth_user_id),
  unique (event_id, id)
);
create index on public.participants (auth_user_id);

create table public.exclusions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  giver_id uuid not null,
  receiver_id uuid not null,
  unique (event_id, giver_id, receiver_id),
  check (giver_id <> receiver_id),
  foreign key (event_id, giver_id) references public.participants (event_id, id) on delete cascade,
  foreign key (event_id, receiver_id) references public.participants (event_id, id) on delete cascade
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  giver_id uuid not null,
  receiver_id uuid not null,
  created_at timestamptz not null default now(),
  unique (event_id, giver_id),
  unique (event_id, receiver_id),
  unique (event_id, giver_id, receiver_id),
  check (giver_id <> receiver_id),
  foreign key (event_id, giver_id) references public.participants (event_id, id),
  foreign key (event_id, receiver_id) references public.participants (event_id, id)
);

create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  participant_id uuid not null,
  favorite_things text not null default '' check (char_length(favorite_things) <= 1000),
  hobbies text not null default '' check (char_length(hobbies) <= 1000),
  favorite_colors text not null default '' check (char_length(favorite_colors) <= 300),
  things_to_avoid text not null default '' check (char_length(things_to_avoid) <= 1000),
  additional_notes text not null default '' check (char_length(additional_notes) <= 1000),
  updated_at timestamptz not null default now(),
  unique (event_id, participant_id),
  foreign key (event_id, participant_id) references public.participants (event_id, id) on delete cascade
);

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  wishlist_id uuid not null references public.wishlists on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  -- only web links, so a stored "javascript:" URL can never be clicked
  reference_url text check (char_length(reference_url) <= 500 and reference_url ~* '^https?://'),
  created_at timestamptz not null default now()
);
create index on public.wishlist_items (wishlist_id);

create table public.santa_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  giver_id uuid not null,
  receiver_id uuid not null,
  question text not null check (char_length(question) between 1 and 500),
  answer text check (char_length(answer) between 1 and 1000),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  -- a question can only exist along a real assignment
  foreign key (event_id, giver_id, receiver_id)
    references public.assignments (event_id, giver_id, receiver_id) on delete cascade
);
create index on public.santa_questions (event_id, giver_id);
create index on public.santa_questions (event_id, receiver_id);

create table public.gift_status (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  participant_id uuid not null,
  status text not null default 'not_started'
    check (status in ('not_started','shopping','purchased','wrapped','delivered')),
  updated_at timestamptz not null default now(),
  unique (event_id, participant_id),
  foreign key (event_id, participant_id) references public.participants (event_id, id) on delete cascade
);

-- Carries no sender information, so it is safe to stream over Realtime.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  participant_id uuid not null,
  kind text not null check (kind in ('question','answer','draw','joined')),
  created_at timestamptz not null default now(),
  foreign key (event_id, participant_id) references public.participants (event_id, id) on delete cascade
);
create index on public.notifications (participant_id, created_at);

create table public.recovery_credentials (
  user_id uuid primary key,
  token_hash bytea not null unique,
  created_at timestamptz not null default now()
);

create table private.rate_limits (
  user_id uuid not null,
  action text not null,
  at timestamptz not null default now()
);
create index on private.rate_limits (user_id, action, at);

alter table public.events enable row level security;
alter table public.participants enable row level security;
alter table public.exclusions enable row level security;
alter table public.assignments enable row level security;
alter table public.wishlists enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.santa_questions enable row level security;
alter table public.gift_status enable row level security;
alter table public.notifications enable row level security;
alter table public.recovery_credentials enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.notifications to authenticated;

create function private.my_participant_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.participants where auth_user_id = auth.uid()
$$;
grant usage on schema private to authenticated;
revoke all on function private.my_participant_ids() from public;
grant execute on function private.my_participant_ids() to authenticated;

create policy "read own notifications" on public.notifications
  for select to authenticated
  using (participant_id in (select private.my_participant_ids()));
