-- "Try the demo" (ADR-028): a demo organization is an ordinary organization with an expiry. The web app creates it
-- (service role) for a throwaway demo user, the worker fills it with sample documents and deletes it once expired.
--
-- Guard rails live here so every path is covered (actions, RPCs, direct API calls):
--   * only the service role sets or changes demo_expires_at (owners can't extend or clear it);
--   * no invites from a demo organization (no emails to arbitrary addresses);
--   * at most 12 documents, each at most 10 MB.

alter table public.organizations add column demo_expires_at timestamptz;
create index organizations_demo_expires_idx on public.organizations (demo_expires_at)
  where demo_expires_at is not null;

comment on column public.organizations.demo_expires_at is
  'Set only for demo organizations (service role). The worker deletes the organization after this time.';

/** True when the organization is a demo organization. */
create function public.is_demo_org(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.organizations o where o.id = p_org and o.demo_expires_at is not null);
$$;
revoke execute on function public.is_demo_org(uuid) from public, anon;
grant execute on function public.is_demo_org(uuid) to authenticated, service_role;

/** Users (roles authenticated/anon) can neither set nor change the demo expiry; the service role can. */
create function public.protect_demo_expiry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (
       (tg_op = 'INSERT' and new.demo_expires_at is not null)
    or (tg_op = 'UPDATE' and new.demo_expires_at is distinct from old.demo_expires_at)
  ) then
    raise exception 'demo_expires_at can only be set by the service' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger protect_demo_expiry before insert or update of demo_expires_at on public.organizations
  for each row execute function public.protect_demo_expiry();

/** No invites from demo organizations. */
create function public.block_demo_invites() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_demo_org(new.org_id) then
    raise exception 'Inviting teammates is turned off in the demo.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger block_demo_invites before insert on public.invites
  for each row execute function public.block_demo_invites();

/** Demo organizations hold at most 12 documents of at most 10 MB each. */
create function public.limit_demo_documents() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_demo_org(new.org_id) then
    return new;
  end if;
  if new.size_bytes > 10 * 1024 * 1024 then
    raise exception 'Files in the demo can be up to 10 MB.' using errcode = '23514';
  end if;
  if (select count(*) from public.documents d where d.org_id = new.org_id) >= 12 then
    raise exception 'The demo holds up to 12 documents. Create a free account to upload more.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger limit_demo_documents before insert on public.documents
  for each row execute function public.limit_demo_documents();
