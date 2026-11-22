-- ==============================================================================
-- BusGraph Step 3 & 4: Bus Spottings, Coin Ledger & Realtime Setup
-- ==============================================================================

-- 1. Create the bus_spottings table
create table if not exists public.bus_spottings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  route_id text not null,
  stop_name text not null,
  lat double precision not null,
  lng double precision not null,
  crowd_level text not null check (crowd_level in ('seats', 'standing', 'crowded')),
  reporter_name text not null default 'Passenger',
  photo_url text not null,
  status text not null default 'active' check (status in ('active', 'completed', 'expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '25 minutes')
);

create index if not exists idx_bus_spottings_user_id on public.bus_spottings(user_id);
create index if not exists idx_bus_spottings_active on public.bus_spottings(status, expires_at);

alter table public.bus_spottings enable row level security;

create policy "Anyone can read active bus spottings"
  on public.bus_spottings
  for select
  to authenticated, anon
  using (status = 'active' and expires_at > now());

create policy "Authenticated passengers can insert bus spottings"
  on public.bus_spottings
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- 2. Create the coin_transactions ledger table
create table if not exists public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('earn_spotting', 'redeem_easypaisa', 'earn_alert')),
  coins_delta integer not null,
  description text not null,
  spotting_id uuid references public.bus_spottings(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_coin_transactions_user on public.coin_transactions(user_id, created_at desc);

alter table public.coin_transactions enable row level security;

create policy "Users can view own coin transactions"
  on public.coin_transactions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Create the passenger trips table (for passive transit logging)
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  route_id text not null,
  board_stop_name text not null,
  alight_stop_name text not null,
  boarded_at timestamptz not null default now(),
  alighted_at timestamptz not null default now(),
  bus_distance_km numeric(6,2) not null default 0,
  walk_distance_km numeric(6,2) not null default 0,
  duration_minutes integer not null default 0,
  fare_paid integer not null default 80,
  detection_confidence text default 'confirmed_boarded',
  alight_confirmed_by text default 'auto_geofence',
  created_at timestamptz not null default now()
);

create index if not exists idx_trips_user on public.trips(user_id, created_at desc);

alter table public.trips enable row level security;

create policy "Users can manage own trips"
  on public.trips
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4. Atomic PostgreSQL Trigger: Award +8 Coins & Update Ledger on Spotting
create or replace function public.handle_new_bus_spotting()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Insert ledger entry in coin_transactions (+8 coins)
  insert into public.coin_transactions (
    user_id,
    kind,
    coins_delta,
    description,
    spotting_id,
    created_at
  ) values (
    NEW.user_id,
    'earn_spotting',
    8,
    'Live Bus Spotting: ' || NEW.route_id || ' at ' || NEW.stop_name,
    NEW.id,
    now()
  );

  -- Atomically increment profile coin balance and lifetime earned
  update public.profiles
  set
    coin_balance = coin_balance + 8,
    lifetime_coins_earned = lifetime_coins_earned + 8,
    updated_at = now()
  where id = NEW.user_id;

  return NEW;
end;
$$;

drop trigger if exists on_bus_spotting_created on public.bus_spottings;
create trigger on_bus_spotting_created
  after insert on public.bus_spottings
  for each row
  execute function public.handle_new_bus_spotting();

-- 5. Set up Supabase Storage Bucket 'spotting_photos'
insert into storage.buckets (id, name, public)
values ('spotting_photos', 'spotting_photos', true)
on conflict (id) do update set public = true;

drop policy if exists "Authenticated users can upload spotting photos" on storage.objects;
create policy "Authenticated users can upload spotting photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'spotting_photos');

drop policy if exists "Public can view spotting photos" on storage.objects;
create policy "Public can view spotting photos"
  on storage.objects for select
  to public
  using (bucket_id = 'spotting_photos');

-- 6. Enable Realtime Broadcasting
alter publication supabase_realtime add table public.bus_spottings;
alter publication supabase_realtime add table public.trips;
alter publication supabase_realtime add table public.coin_transactions;
