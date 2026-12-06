-- Billing provider: Paddle replaces Stripe (ADR-025), plus a one-month free trial for new organizations.
--
--  * Provider-neutral names: subscriptions.billing_customer_id / billing_subscription_id, billing_events
--    (webhook idempotency). Paddle creates the customer at checkout and reports it in the webhook, so the
--    owner-callable set_stripe_customer() is gone: subscriptions are written by the webhook (service role) only.
--  * Trial: the first organization a user creates gets Pro for one month, no card needed - a `trialing`
--    subscription row that ends at current_period_end. trial_grants remembers who already had one.
--  * org_plan(): a trial counts only until its period ends; afterwards the org is on Free (no job needed).

alter table public.subscriptions rename column stripe_customer_id to billing_customer_id;
alter table public.subscriptions rename column stripe_subscription_id to billing_subscription_id;
alter table public.stripe_events rename to billing_events;
comment on column public.subscriptions.last_event_at is
  'Provider event time of the last applied change (events can arrive out of order).';

drop function public.set_stripe_customer(uuid, text);

create or replace function public.org_plan(p_org uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select s.plan from public.subscriptions s
     where s.org_id = p_org
       and (s.status in ('active', 'past_due')
            or (s.status = 'trialing' and coalesce(s.current_period_end, 'infinity') > now()))),
    'free');
$$;

-- One trial per user, ever (deleting the org doesn't give a new one). No org_id: not a tenant table; no policies.
create table public.trial_grants (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table public.trial_grants enable row level security;
alter table public.trial_grants force row level security;

create function public.start_trial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is null then
    return new;
  end if;
  insert into public.trial_grants (user_id) values (new.created_by) on conflict (user_id) do nothing;
  if found then
    insert into public.subscriptions (org_id, plan, status, current_period_start, current_period_end)
    values (new.id, 'pro', 'trialing', now(), now() + interval '1 month')
    on conflict (org_id) do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function public.start_trial() from public, anon, authenticated;
create trigger start_trial after insert on public.organizations
  for each row execute function public.start_trial();
