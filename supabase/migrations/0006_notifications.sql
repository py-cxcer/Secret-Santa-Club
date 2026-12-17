-- The notification bell: unread tracking, and a notice when registration closes.
alter table public.notifications add column read_at timestamptz;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('question','answer','draw','joined','closed'));

-- Only what happened and when. Never who caused it, so asking stays anonymous.
create function public.get_notifications(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  return jsonb_build_object(
    'unread', (select count(*) from public.notifications where participant_id = m.id and read_at is null),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'created_at', created_at, 'read', read_at is not null)
                order by created_at desc), '[]'::jsonb)
              from (select * from public.notifications where participant_id = m.id order by created_at desc limit 30) n));
end $$;

create function public.mark_notifications_read(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  update public.notifications set read_at = now() where participant_id = m.id and read_at is null;
end $$;

revoke execute on function public.get_notifications(uuid), public.mark_notifications_read(uuid) from public, anon;
grant execute on function public.get_notifications(uuid), public.mark_notifications_read(uuid) to authenticated;

-- Same as 0002, plus telling everyone else when registration closes.
create or replace function public.set_event_status(p_event uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events := private.organizer_event(p_event);
begin
  if not ( (e.status = 'draft' and p_status = 'registration_open')
        or (e.status = 'registration_open' and p_status = 'registration_closed')
        or (e.status = 'registration_closed' and p_status = 'registration_open')
        or (e.status = 'draw_completed' and p_status = 'completed') ) then
    raise exception 'That change is not allowed right now.';
  end if;
  if p_status = 'registration_open' and e.registration_deadline <= now() then
    raise exception 'Move the registration deadline into the future first.';
  end if;
  update public.events set status = p_status where id = p_event;
  if p_status = 'registration_closed' then
    insert into public.notifications (event_id, participant_id, kind)
      select p_event, id, 'closed' from public.participants where event_id = p_event and not is_organizer;
  end if;
end $$;
