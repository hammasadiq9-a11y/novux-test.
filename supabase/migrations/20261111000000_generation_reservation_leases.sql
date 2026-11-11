-- Lease-based generation reservations.
-- Failed or terminated API requests no longer permanently consume a free generation.
create table if not exists public.generation_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'reserved'
    check (status in ('reserved', 'completed', 'released')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists generation_reservations_active_user_idx
  on public.generation_reservations (user_id, expires_at)
  where status = 'reserved';

alter table public.generation_reservations enable row level security;
revoke all on table public.generation_reservations from public, anon, authenticated;
grant all on public.generation_reservations to service_role;

create or replace function public.reserve_generation_slot_v2(
  p_user_id uuid,
  p_free_limit integer default 3
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_used integer;
  v_active integer;
  v_reservation_id uuid;
begin
  if p_user_id is null or p_free_limit < 1 then return null; end if;

  select coalesce(plan, 'free'), coalesce(generations_used, 0)
    into v_plan, v_used
    from public.profiles
   where id = p_user_id
   for update;

  if not found or v_plan not in ('free', 'pro', 'agency') then return null; end if;

  delete from public.generation_reservations
   where (status in ('completed', 'released') and created_at < now() - interval '30 days')
      or (status = 'reserved' and expires_at < now() - interval '1 day');

  select count(*)::integer into v_active
    from public.generation_reservations
   where user_id = p_user_id and status = 'reserved' and expires_at > now();

  if v_plan = 'free' and v_used + v_active >= p_free_limit then return null; end if;

  insert into public.generation_reservations (user_id, expires_at)
  values (p_user_id, now() + interval '15 minutes')
  returning id into v_reservation_id;

  return v_reservation_id;
end;
$$;

create or replace function public.complete_generation_slot_v2(
  p_reservation_id uuid,
  p_user_id uuid
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reservation_id uuid;
begin
  if p_reservation_id is null or p_user_id is null then return false; end if;

  update public.generation_reservations
     set status = 'completed'
   where id = p_reservation_id and user_id = p_user_id and status = 'reserved'
  returning id into v_reservation_id;

  if v_reservation_id is null then return false; end if;

  update public.profiles
     set generations_used = coalesce(generations_used, 0) + 1
   where id = p_user_id;

  if not found then raise exception 'Generation profile not found'; end if;
  return true;
end;
$$;

create or replace function public.release_generation_slot_v2(
  p_reservation_id uuid,
  p_user_id uuid
) returns void
language sql
security definer
set search_path = public
as $$
  update public.generation_reservations
     set status = 'released'
   where id = p_reservation_id and user_id = p_user_id and status = 'reserved';
$$;

revoke all on function public.reserve_generation_slot_v2(uuid, integer) from public, anon, authenticated;
revoke all on function public.complete_generation_slot_v2(uuid, uuid) from public, anon, authenticated;
revoke all on function public.release_generation_slot_v2(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_generation_slot_v2(uuid, integer) to service_role;
grant execute on function public.complete_generation_slot_v2(uuid, uuid) to service_role;
grant execute on function public.release_generation_slot_v2(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
