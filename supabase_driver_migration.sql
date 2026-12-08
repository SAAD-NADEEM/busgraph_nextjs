-- Driver Portal & Live Bus Telemetry Migration
-- Run this in Supabase SQL Editor.

-- 1. Drivers Table (One-time setup after Auth user creation; locked against client-side updates)
create table if not exists public.drivers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  assigned_route_id text not null,
  is_active boolean default true not null,
  created_at timestamptz default now() not null
);

alter table public.drivers enable row level security;

drop policy if exists "Drivers can view own profile" on public.drivers;
create policy "Drivers can view own profile"
  on public.drivers for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Drivers can complete initial setup once" on public.drivers;
create policy "Drivers can complete initial setup once"
  on public.drivers for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (auth.jwt() -> 'app_metadata' ->> 'provider') = 'email'
  );

-- Note: No UPDATE or DELETE policies are granted to authenticated users so drivers
-- cannot reassign their own bus route after initial setup.

-- 2. Live Buses Table (Real-time driver GPS telemetry)
create table if not exists public.live_buses (
  driver_id uuid primary key references public.drivers(user_id) on delete cascade,
  route_id text not null,
  driver_name text not null,
  lat double precision not null,
  lng double precision not null,
  heading double precision default 0,
  speed_kmh double precision default 0,
  is_moving boolean default false not null,
  trip_started_at timestamptz,
  updated_at timestamptz default now() not null
);

alter table public.live_buses enable row level security;

drop policy if exists "Public can view moving buses" on public.live_buses;
create policy "Public can view moving buses"
  on public.live_buses for select
  using (is_moving = true or auth.uid() = driver_id);

drop policy if exists "Drivers can insert own live bus row" on public.live_buses;
create policy "Drivers can insert own live bus row"
  on public.live_buses for insert
  to authenticated
  with check (auth.uid() = driver_id);

drop policy if exists "Drivers can update own live bus row" on public.live_buses;
create policy "Drivers can update own live bus row"
  on public.live_buses for update
  to authenticated
  using (auth.uid() = driver_id)
  with check (auth.uid() = driver_id);

-- 3. Enable Supabase Realtime for live_buses
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'live_buses'
  ) then
    alter publication supabase_realtime add table public.live_buses;
  end if;
end
$$;
