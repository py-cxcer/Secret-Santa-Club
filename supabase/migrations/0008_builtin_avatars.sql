-- Besides their own uploaded picture, people can pick one of the built-in avatars shipped with the site.
-- Only those exact file names are accepted, so a profile can never point at an arbitrary address.
create or replace function private.check_avatar(p_url text) returns void
language plpgsql set search_path = '' as $$
begin
  if p_url is null then return; end if;
  if p_url ~ '^/assets/avatars/snoopy-(0[1-9]|1[0-6])\.webp$' then return; end if;
  if p_url !~ ('^https?://[^?#]+/storage/v1/object/public/avatars/' || private.uid() || '/[A-Za-z0-9._-]+$') then
    raise exception 'That picture could not be used.';
  end if;
end $$;
