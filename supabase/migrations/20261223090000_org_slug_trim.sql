-- Fix: create_organization cut the slug to 48 characters *after* slugifying, so a name whose slug has a hyphen at
-- position 48 produced a slug ending in '-', which fails organizations_slug_check (e.g. "Northwind Trade Services &
-- Facilities Maintenance Group"). Trim hyphens again after the cut. Body otherwise unchanged; grants are kept by
-- `create or replace`.
create or replace function public.create_organization(p_name text, p_entity_kind public.entity_kind)
returns public.organizations
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_base text := coalesce(nullif(trim(both '-' from left(public.slugify(p_name), 48)), ''), 'org');
  v_slug text := v_base;
  v_n int := 1;
  v_org public.organizations;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  while exists (select 1 from public.organizations o where o.slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.organizations (name, slug, entity_kind, created_by)
  values (trim(p_name), v_slug, p_entity_kind, v_user)
  returning * into v_org;

  insert into public.memberships (org_id, user_id, role) values (v_org.id, v_user, 'owner');
  update public.profiles set last_org_id = v_org.id where id = v_user;
  return v_org;
end;
$$;
