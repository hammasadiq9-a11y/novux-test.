-- Atomic API rate limits and generation quota reservations.
-- Apply through the Supabase SQL migration workflow before deploying the API changes.

create table if not exists public.api_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0)
);

alter table public.api_rate_limits enable row level security;
revoke all on table public.api_rate_limits from anon, authenticated;
grant all on table public.api_rate_limits to service_role;

create or replace function public.consume_api_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_started timestamptz;
begin
  if p_key is null or length(p_key) < 1 or length(p_key) > 240
     or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  insert into public.api_rate_limits(rate_key, window_started_at, request_count)
  values (p_key, now(), 1)
  on conflict (rate_key) do update
    set window_started_at = case
          when public.api_rate_limits.window_started_at + make_interval(secs => p_window_seconds) <= now()
          then now() else public.api_rate_limits.window_started_at end,
        request_count = case
          when public.api_rate_limits.window_started_at + make_interval(secs => p_window_seconds) <= now()
          then 1 else least(public.api_rate_limits.request_count + 1, p_limit + 1) end
  returning request_count, window_started_at into v_count, v_started;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_api_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, integer, integer) to service_role;

create or replace function public.reserve_generation_slot(
  p_user_id uuid,
  p_free_limit integer default 3
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  if p_user_id is null or p_free_limit < 1 then
    return false;
  end if;

  update public.profiles
     set generations_used = coalesce(generations_used, 0) + 1
   where id = p_user_id
     and coalesce(plan, 'free') in ('free', 'pro', 'agency')
     and (coalesce(plan, 'free') <> 'free' or coalesce(generations_used, 0) < p_free_limit)
  returning id into v_user_id;

  return v_user_id is not null;
end;
$$;

create or replace function public.release_generation_slot(p_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles
     set generations_used = greatest(coalesce(generations_used, 0) - 1, 0)
   where id = p_user_id;
$$;

revoke all on function public.reserve_generation_slot(uuid, integer) from public, anon, authenticated;
revoke all on function public.release_generation_slot(uuid) from public, anon, authenticated;
grant execute on function public.reserve_generation_slot(uuid, integer) to service_role;
grant execute on function public.release_generation_slot(uuid) to service_role;
