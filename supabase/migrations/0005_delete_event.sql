-- The organizer can delete their event. Everything belonging to it goes with it.
create function public.delete_event(p_event uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events := private.organizer_event(p_event);
begin
  if btrim(p_name) is distinct from e.name then
    raise exception 'The name does not match. Nothing was deleted.';
  end if;
  delete from public.events where id = p_event;
end $$;

revoke execute on function public.delete_event(uuid, text) from public, anon;
grant execute on function public.delete_event(uuid, text) to authenticated;
