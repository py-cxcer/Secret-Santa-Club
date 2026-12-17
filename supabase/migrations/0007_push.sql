-- Phone alerts: where to send them, and a safe way to send each notification once.
alter table public.notifications add column pushed_at timestamptz;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint ~ '^https://'),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid();
begin
  perform private.rate_limit('push_subscribe', 20, interval '1 hour');
  -- a browser that changes hands simply moves the subscription to the new person
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (u, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = u, p256dh = excluded.p256dh, auth = excluded.auth;
  -- keep at most the 10 newest devices per person
  delete from public.push_subscriptions where user_id = u and id not in
    (select id from public.push_subscriptions where user_id = u order by created_at desc limit 10);
end $$;

create function public.remove_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- Used only by the `push` Edge Function. Takes each fresh notification of an event exactly once
-- and returns where to send it. A second call returns nothing, so nothing is sent twice.
create function public.push_claim(p_event uuid, p_caller uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not exists (select 1 from public.participants where event_id = p_event and auth_user_id = p_caller) then
    raise exception 'Event not found.';
  end if;
  with claimed as (
    update public.notifications n set pushed_at = now()
     where n.event_id = p_event and n.pushed_at is null and n.created_at > now() - interval '15 minutes'
    returning n.participant_id, n.kind),
  targets as (select c.kind, p.auth_user_id from claimed c join public.participants p on p.id = c.participant_id)
  select coalesce(jsonb_agg(jsonb_build_object('kind', t.kind, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
    into r from targets t join public.push_subscriptions s on s.user_id = t.auth_user_id;
  return r;
end $$;

create function public.push_forget(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = any (p_endpoints)
$$;

revoke execute on function public.save_push_subscription(text, text, text), public.remove_push_subscription(text),
  public.push_claim(uuid, uuid), public.push_forget(text[]) from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text), public.remove_push_subscription(text) to authenticated;
grant execute on function public.push_claim(uuid, uuid), public.push_forget(text[]) to service_role;
