-- Each person chooses how their shopping list looks to their Santa.
alter table public.wishlists
  add column design text not null default 'list' check (design in ('list','receipt','tag','airmail')),
  add column colour text not null default 'cream' check (colour in ('cream','holly','berry','midnight','blush'));

-- Same as 0002 plus design and colour. A client that sends neither keeps the saved style.
create or replace function public.save_wishlist(p_event uuid, p_fields jsonb, p_items jsonb) returns void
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
  update public.wishlists set design = coalesce(p_fields->>'design', design), colour = coalesce(p_fields->>'colour', colour)
  where id = w;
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
