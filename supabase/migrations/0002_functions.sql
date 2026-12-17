-- The application API. Every function checks who is calling.

---------------------------------------------------------------- helpers
create function private.uid() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  return auth.uid();
end $$;

-- the caller's participant row; identical error for "no event" and "not a member"
create function private.me(p_event uuid) returns public.participants
language plpgsql stable set search_path = '' as $$
declare r public.participants;
begin
  select * into r from public.participants where event_id = p_event and auth_user_id = private.uid();
  if r.id is null then raise exception 'Event not found.'; end if;
  return r;
end $$;

create function private.organizer_event(p_event uuid) returns public.events
language plpgsql set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event and organizer_id = private.uid() for update;
  if e.id is null then raise exception 'Only the organizer can do that.'; end if;
  return e;
end $$;

create function private.require_before_draw(e public.events) returns void
language plpgsql set search_path = '' as $$
begin
  if e.status in ('draw_completed','completed') then
    raise exception 'The draw has already happened, so this can no longer change.';
  end if;
end $$;

create function private.rate_limit(p_action text, p_max int, p_window interval) returns void
language plpgsql set search_path = '' as $$
declare u uuid := private.uid();
begin
  delete from private.rate_limits where user_id = u and action = p_action and at < now() - p_window;
  if (select count(*) from private.rate_limits where user_id = u and action = p_action) >= p_max then
    raise exception 'Too many attempts. Please wait a while and try again.';
  end if;
  insert into private.rate_limits (user_id, action) values (u, p_action);
end $$;

create function private.clean(t text) returns text
language sql immutable set search_path = '' as $$ select nullif(btrim(t), '') $$;

create function private.check_avatar(p_url text) returns void
language plpgsql set search_path = '' as $$
begin
  if p_url is not null and p_url !~ ('^https?://[^?#]+/storage/v1/object/public/avatars/' || private.uid() || '/[A-Za-z0-9._-]+$') then
    raise exception 'That picture could not be used.';
  end if;
end $$;

---------------------------------------------------------------- events
create function public.create_event(
  p_name text, p_description text, p_exchange_date date, p_deadline timestamptz,
  p_min numeric, p_max numeric, p_limit int,
  p_display_name text, p_nickname text default null, p_open boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_code text; v_bytes bytea;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  perform private.rate_limit('create_event', 10, interval '1 hour');
  if private.clean(p_name) is null then raise exception 'Give your event a name.'; end if;
  if private.clean(p_display_name) is null then raise exception 'Enter your name.'; end if;
  if p_deadline is null or p_deadline <= now() then raise exception 'The registration deadline must be in the future.'; end if;
  if p_exchange_date is null or p_exchange_date < p_deadline::date then
    raise exception 'The exchange date cannot be before the registration deadline.';
  end if;
  -- bytes 0..5 and 10..13 of a v4 uuid are fully random
  v_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  select string_agg(substr(alphabet, (get_byte(v_bytes, i) % 32) + 1, 1), '' order by i)
    into v_code from unnest(array[0,1,2,3,4,5,10,11,12,13]) as i;

  insert into public.events (name, description, join_code, exchange_date, registration_deadline,
    minimum_budget, maximum_budget, participant_limit, organizer_id, status)
  values (btrim(p_name), private.clean(p_description), v_code, p_exchange_date, p_deadline,
    p_min, p_max, p_limit, private.uid(), case when p_open then 'registration_open' else 'draft' end)
  returning id into v_event;

  insert into public.participants (event_id, auth_user_id, display_name, nickname, is_organizer)
  values (v_event, private.uid(), btrim(p_display_name), private.clean(p_nickname), true);
  return v_event;
end $$;

create function public.update_event(
  p_event uuid, p_name text, p_description text, p_exchange_date date, p_deadline timestamptz,
  p_min numeric, p_max numeric, p_limit int
) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events := private.organizer_event(p_event);
begin
  perform private.require_before_draw(e);
  if private.clean(p_name) is null then raise exception 'Give your event a name.'; end if;
  if p_exchange_date < p_deadline::date then
    raise exception 'The exchange date cannot be before the registration deadline.';
  end if;
  if p_limit < (select count(*) from public.participants where event_id = p_event) then
    raise exception 'The limit is lower than the number of people who already joined.';
  end if;
  update public.events set name = btrim(p_name), description = private.clean(p_description),
    exchange_date = p_exchange_date, registration_deadline = p_deadline,
    minimum_budget = p_min, maximum_budget = p_max, participant_limit = p_limit
  where id = p_event;
end $$;

create function public.set_event_status(p_event uuid, p_status text) returns void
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
end $$;

create function public.get_event(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  return jsonb_build_object(
    'event', (select to_jsonb(e) - 'organizer_id' from public.events e where id = p_event),
    'me', to_jsonb(m) - 'auth_user_id',
    'participants', (select jsonb_agg(to_jsonb(p) - 'auth_user_id' - 'event_id' order by p.joined_at, p.id)
                     from public.participants p where event_id = p_event));
end $$;

create function public.my_events() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'name', e.name, 'exchange_date', e.exchange_date, 'status', e.status,
    'is_organizer', p.is_organizer) order by e.exchange_date, e.created_at), '[]'::jsonb)
  from public.participants p join public.events e on e.id = p.event_id
  where p.auth_user_id = auth.uid()
$$;

---------------------------------------------------------------- joining
-- Public: anyone holding the invitation link may see this summary.
create function public.get_invitation(p_code text) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', e.name, 'description', e.description, 'exchange_date', e.exchange_date,
    'registration_deadline', e.registration_deadline,
    'minimum_budget', e.minimum_budget, 'maximum_budget', e.maximum_budget,
    'organizer_name', (select display_name from public.participants where event_id = e.id and is_organizer),
    'participant_count', (select count(*) from public.participants where event_id = e.id),
    'accepting', e.status = 'registration_open' and e.registration_deadline > now()
       and (e.participant_limit is null
            or (select count(*) from public.participants where event_id = e.id) < e.participant_limit),
    'member_event_id', (select event_id from public.participants where event_id = e.id and auth_user_id = auth.uid()))
  from public.events e where e.join_code = upper(btrim(p_code))
$$;

create function public.join_event(p_code text, p_display_name text, p_nickname text default null, p_avatar text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.events; v_existing uuid; v_count int;
begin
  perform private.rate_limit('join', 20, interval '1 hour');
  -- the row lock makes the participant limit hold under concurrent joins
  select * into e from public.events where join_code = upper(btrim(p_code)) for update;
  if e.id is null then raise exception 'That invitation was not found.'; end if;
  select event_id into v_existing from public.participants where event_id = e.id and auth_user_id = private.uid();
  if v_existing is not null then return e.id; end if;
  if e.status <> 'registration_open' or e.registration_deadline <= now() then
    raise exception 'Registration for this event is closed.';
  end if;
  select count(*) into v_count from public.participants where event_id = e.id;
  if v_count >= coalesce(e.participant_limit, 200) then raise exception 'This event is full.'; end if;
  if private.clean(p_display_name) is null then raise exception 'Enter your name.'; end if;
  perform private.check_avatar(p_avatar);
  insert into public.participants (event_id, auth_user_id, display_name, nickname, avatar_url)
  values (e.id, private.uid(), btrim(p_display_name), private.clean(p_nickname), p_avatar);
  insert into public.notifications (event_id, participant_id, kind)
    select e.id, id, 'joined' from public.participants where event_id = e.id and is_organizer;
  return e.id;
end $$;

create function public.update_profile(p_event uuid, p_display_name text, p_nickname text, p_avatar text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  if private.clean(p_display_name) is null then raise exception 'Enter your name.'; end if;
  if p_avatar is distinct from m.avatar_url then perform private.check_avatar(p_avatar); end if;
  update public.participants set display_name = btrim(p_display_name),
    nickname = private.clean(p_nickname), avatar_url = p_avatar where id = m.id;
end $$;

create function public.remove_participant(p_event uuid, p_participant uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events := private.organizer_event(p_event);
begin
  if e.status not in ('draft','registration_open') then
    raise exception 'People can only be removed while registration is open.';
  end if;
  delete from public.participants where id = p_participant and event_id = p_event and not is_organizer;
  if not found then raise exception 'That person cannot be removed.'; end if;
end $$;

---------------------------------------------------------------- exclusions
create function public.get_exclusions(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.organizer_event(p_event);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'giver_id', giver_id, 'receiver_id', receiver_id)), '[]'::jsonb)
          from public.exclusions where event_id = p_event);
end $$;

create function public.add_exclusion(p_event uuid, p_giver uuid, p_receiver uuid, p_mutual boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events := private.organizer_event(p_event);
begin
  perform private.require_before_draw(e);
  if p_giver = p_receiver then raise exception 'Pick two different people.'; end if;
  if (select count(*) from public.participants where event_id = p_event and id in (p_giver, p_receiver)) <> 2 then
    raise exception 'Those people are not in this event.';
  end if;
  insert into public.exclusions (event_id, giver_id, receiver_id)
  values (p_event, p_giver, p_receiver) on conflict do nothing;
  if p_mutual then
    insert into public.exclusions (event_id, giver_id, receiver_id)
    values (p_event, p_receiver, p_giver) on conflict do nothing;
  end if;
end $$;

create function public.remove_exclusion(p_event uuid, p_exclusion uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events := private.organizer_event(p_event);
begin
  perform private.require_before_draw(e);
  delete from public.exclusions where id = p_exclusion and event_id = p_event;
end $$;

---------------------------------------------------------------- the draw
-- Both functions are callable only by the `draw` Edge Function (service role).
create function public.draw_input(p_event uuid, p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event and organizer_id = p_user;
  if e.id is null then raise exception 'Only the organizer can do that.'; end if;
  if e.status in ('draw_completed','completed') then raise exception 'The draw has already happened.'; end if;
  if e.status <> 'registration_closed' then raise exception 'Close registration before drawing names.'; end if;
  if (select count(*) from public.participants where event_id = p_event) < 3 then
    raise exception 'You need at least 3 participants to draw names.';
  end if;
  return jsonb_build_object(
    'participants', (select jsonb_agg(id) from public.participants where event_id = p_event),
    'exclusions', (select coalesce(jsonb_agg(jsonb_build_array(giver_id, receiver_id)), '[]'::jsonb)
                   from public.exclusions where event_id = p_event));
end $$;

create function public.draw_commit(p_event uuid, p_user uuid, p_pairs jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; n int;
begin
  -- row lock: a second concurrent draw waits here, then sees draw_completed
  select * into e from public.events where id = p_event and organizer_id = p_user for update;
  if e.id is null then raise exception 'Only the organizer can do that.'; end if;
  if e.status <> 'registration_closed' then raise exception 'The draw is not available for this event.'; end if;
  select count(*) into n from public.participants where event_id = p_event;
  if n < 3 or jsonb_array_length(p_pairs) <> n then
    raise exception 'The participant list changed. Please try again.';
  end if;

  -- unique and foreign key constraints guarantee one give and one receive per member
  insert into public.assignments (event_id, giver_id, receiver_id)
  select p_event, (x->>0)::uuid, (x->>1)::uuid from jsonb_array_elements(p_pairs) x;

  if exists (select 1 from public.assignments a join public.exclusions x
             using (event_id, giver_id, receiver_id) where a.event_id = p_event) then
    raise exception 'The restrictions changed. Please try again.';
  end if;

  update public.events set status = 'draw_completed' where id = p_event;
  insert into public.gift_status (event_id, participant_id)
    select p_event, id from public.participants where event_id = p_event;
  insert into public.notifications (event_id, participant_id, kind)
    select p_event, id, 'draw' from public.participants where event_id = p_event;
end $$;

---------------------------------------------------------------- reveal and wishlists
create function public.get_assignment(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  return (select jsonb_build_object('display_name', p.display_name, 'nickname', p.nickname, 'avatar_url', p.avatar_url)
          from public.assignments a join public.participants p on p.id = a.receiver_id
          where a.event_id = p_event and a.giver_id = m.id);
end $$;

create function private.wishlist_of(p_participant uuid) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(w) - 'id' - 'event_id' - 'participant_id' || jsonb_build_object('items',
    (select coalesce(jsonb_agg(jsonb_build_object('title', i.title, 'description', i.description,
       'reference_url', i.reference_url) order by i.created_at, i.id), '[]'::jsonb)
     from public.wishlist_items i where i.wishlist_id = w.id))
  from public.wishlists w where w.participant_id = p_participant
$$;

create function public.get_wishlist(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin return private.wishlist_of(m.id); end $$;

create function public.get_recipient_wishlist(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event); r uuid;
begin
  select receiver_id into r from public.assignments where event_id = p_event and giver_id = m.id;
  if r is null then raise exception 'Names have not been drawn yet.'; end if;
  return private.wishlist_of(r);
end $$;

create function public.save_wishlist(p_event uuid, p_fields jsonb, p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event); w uuid; x jsonb; n int := 0;
begin
  perform private.rate_limit('wishlist', 60, interval '10 minutes');
  if jsonb_array_length(p_items) > 30 then raise exception 'A wishlist can hold up to 30 gift ideas.'; end if;
  insert into public.wishlists (event_id, participant_id, favorite_things, hobbies, favorite_colors, things_to_avoid, additional_notes)
  values (p_event, m.id, coalesce(p_fields->>'favorite_things',''), coalesce(p_fields->>'hobbies',''),
    coalesce(p_fields->>'favorite_colors',''), coalesce(p_fields->>'things_to_avoid',''), coalesce(p_fields->>'additional_notes',''))
  on conflict (event_id, participant_id) do update set
    favorite_things = excluded.favorite_things, hobbies = excluded.hobbies,
    favorite_colors = excluded.favorite_colors, things_to_avoid = excluded.things_to_avoid,
    additional_notes = excluded.additional_notes, updated_at = now()
  returning id into w;
  delete from public.wishlist_items where wishlist_id = w;
  for x in select * from jsonb_array_elements(p_items) loop
    if private.clean(x->>'title') is null then continue; end if;
    if private.clean(x->>'reference_url') !~* '^https?://' then
      raise exception 'Links must start with http:// or https://';
    end if;
    n := n + 1;
    insert into public.wishlist_items (wishlist_id, title, description, reference_url, created_at)
    values (w, btrim(x->>'title'), private.clean(x->>'description'), private.clean(x->>'reference_url'),
      now() + n * interval '1 microsecond');
  end loop;
end $$;

---------------------------------------------------------------- anonymous questions
-- Nothing returned here may identify the sender of a received question.
create function public.get_questions(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  return jsonb_build_object(
    'sent', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'question', question, 'answer', answer) order by created_at, id), '[]'::jsonb)
             from public.santa_questions where event_id = p_event and giver_id = m.id),
    'received', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'question', question, 'answer', answer) order by created_at, id), '[]'::jsonb)
             from public.santa_questions where event_id = p_event and receiver_id = m.id));
end $$;

create function public.ask_question(p_event uuid, p_question text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event); r uuid;
begin
  -- locking the assignment serialises concurrent asks, so the cap of 5 holds
  select receiver_id into r from public.assignments where event_id = p_event and giver_id = m.id for update;
  if r is null then raise exception 'Names have not been drawn yet.'; end if;
  if private.clean(p_question) is null then raise exception 'Write a question first.'; end if;
  if (select count(*) from public.santa_questions where event_id = p_event and giver_id = m.id) >= 5 then
    raise exception 'You have used all five questions.';
  end if;
  insert into public.santa_questions (event_id, giver_id, receiver_id, question)
  values (p_event, m.id, r, btrim(p_question));
  insert into public.notifications (event_id, participant_id, kind) values (p_event, r, 'question');
end $$;

create function public.answer_question(p_question uuid, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.santa_questions;
begin
  select * into q from public.santa_questions
   where id = p_question and receiver_id in (select private.my_participant_ids()) for update;
  if q.id is null then raise exception 'Question not found.'; end if;
  if q.answer is not null then raise exception 'You already answered that one.'; end if;
  if private.clean(p_answer) is null then raise exception 'Write an answer first.'; end if;
  update public.santa_questions set answer = btrim(p_answer), answered_at = now() where id = q.id;
  insert into public.notifications (event_id, participant_id, kind) values (q.event_id, q.giver_id, 'answer');
end $$;

---------------------------------------------------------------- gift progress
create function public.get_gift_status(p_event uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  return coalesce((select status from public.gift_status where participant_id = m.id), 'not_started');
end $$;

create function public.set_gift_status(p_event uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.participants := private.me(p_event);
begin
  if not exists (select 1 from public.assignments where event_id = p_event and giver_id = m.id) then
    raise exception 'Names have not been drawn yet.';
  end if;
  update public.gift_status set status = p_status, updated_at = now() where participant_id = m.id;
end $$;

create function public.gift_progress(p_event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.organizer_event(p_event);
  return (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
          from (select status, count(*) n from public.gift_status where event_id = p_event group by status) s);
end $$;

---------------------------------------------------------------- recovery
-- One code per identity. Only its hash is stored; a new code replaces the old.
create function public.create_recovery_code() returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform private.rate_limit('recovery_create', 10, interval '1 hour');
  insert into public.recovery_credentials (user_id, token_hash)
  values (private.uid(), sha256(convert_to(v_code, 'UTF8')))
  on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now();
  return v_code;
end $$;

create function public.revoke_recovery_code() returns void
language sql security definer set search_path = '' as $$
  delete from public.recovery_credentials where user_id = auth.uid()
$$;

-- Moves every membership of the old identity to the caller, then burns the code.
create function public.recover_account(p_code text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_old uuid; v_new uuid := private.uid(); n int;
begin
  perform private.rate_limit('recover', 10, interval '1 hour');
  select user_id into v_old from public.recovery_credentials
   where token_hash = sha256(convert_to(lower(btrim(p_code)), 'UTF8')) for update;
  -- return rather than raise: an exception would roll back the rate limit record
  if v_old is null then return -1; end if;
  if v_old = v_new then return 0; end if;
  update public.events set organizer_id = v_new where organizer_id = v_old
    and not exists (select 1 from public.participants p where p.event_id = events.id and p.auth_user_id = v_new);
  update public.participants p set auth_user_id = v_new where auth_user_id = v_old
    and not exists (select 1 from public.participants q where q.event_id = p.event_id and q.auth_user_id = v_new);
  get diagnostics n = row_count;
  delete from public.recovery_credentials where user_id = v_old;
  return n;
end $$;

---------------------------------------------------------------- permissions
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to authenticated;
grant execute on function public.get_invitation(text) to anon;
revoke execute on function public.draw_input(uuid, uuid), public.draw_commit(uuid, uuid, jsonb) from authenticated;
grant execute on function public.draw_input(uuid, uuid), public.draw_commit(uuid, uuid, jsonb) to service_role;
