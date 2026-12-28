-- =============================================================================
-- Battle-World — Direct Supabase Database Schema, RLS Policies & RPC Functions
-- =============================================================================
-- ONE-TIME SETUP IN SUPABASE DASHBOARD:
--   1. Open SQL Editor -> New Query -> paste this entire file -> click Run.
--   2. Go to Authentication -> Providers:
--        • Enable "Anonymous sign-ins" (required for instant Guest Play).
--        • Optional: under Email provider, toggle OFF "Confirm email" if you
--          want newly registered players to enter ranked play immediately
--          without waiting for a confirmation link.
--   3. Go to Project Settings -> API (or API Keys) and copy ONLY the PUBLIC:
--        • Project URL           -> Vercel env var: VITE_SUPABASE_URL
--        • anon / publishable key -> Vercel env var: VITE_SUPABASE_ANON_KEY
--      (NEVER put a service_role key or database password in Vercel/client code.)
--   4. Redeploy your Vercel app after adding the environment variables.
-- =============================================================================

-- Note: gen_random_uuid() is built into PostgreSQL 13+ (no extension needed).

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 3 and 16 and username ~ '^[A-Za-z0-9_-]+$'),
  username_lower text not null unique check (char_length(username_lower) between 3 and 16 and username_lower ~ '^[a-z0-9_-]+$'),
  tag text not null default '1000' check (tag ~ '^[0-9]{4}$'),
  avatar_hero text not null default 'ironman' check (avatar_hero in ('ironman','superman','drdoom','thor','batman','spiderman','goku','vegeta','naruto')),
  title text not null default 'Rookie Brawler' check (char_length(title) between 2 and 28),
  banner_color text not null default '#facc15' check (banner_color ~ '^#[0-9a-fA-F]{6}$'),
  rp integer not null default 0 check (rp between 0 and 999999),
  peak_rp integer not null default 0 check (peak_rp between 0 and 999999),
  tier text not null default 'bronze' check (tier in ('bronze','silver','gold','platinum','diamond','master','grandmaster','mythic')),
  wins integer not null default 0 check (wins >= 0),
  matches integer not null default 0 check (matches >= 0),
  kills integer not null default 0 check (kills >= 0),
  deaths integer not null default 0 check (deaths >= 0),
  damage_dealt bigint not null default 0 check (damage_dealt >= 0),
  win_streak integer not null default 0 check (win_streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  favorite_hero text not null default 'ironman' check (favorite_hero in ('ironman','superman','drdoom','thor','batman','spiderman','goku','vegeta','naruto')),
  season integer not null default 1 check (season >= 1),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint profiles_username_lower_matches check (username_lower = lower(username))
);

create index if not exists idx_profiles_rp_desc on public.profiles (rp desc, wins desc);
create index if not exists idx_profiles_username_lower on public.profiles (username_lower);

create table if not exists public.friends (
  owner_uid uuid not null references public.profiles(uid) on delete cascade,
  friend_uid uuid not null references public.profiles(uid) on delete cascade,
  status text not null check (status in ('accepted', 'pending_out', 'pending_in')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_uid, friend_uid),
  check (owner_uid <> friend_uid)
);

create index if not exists idx_friends_owner on public.friends (owner_uid, updated_at desc);

create table if not exists public.match_records (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null references public.profiles(uid) on delete cascade,
  mode text not null check (mode in ('ffa', 'tdm', 'core', 'boss')),
  team_size text not null default 'solo' check (team_size in ('solo', 'duo', 'squad')),
  map_theme text not null check (map_theme in ('stark_tower', 'krypton_ruins', 'hidden_leaf')),
  hero_id text not null check (hero_id in ('ironman','superman','drdoom','thor','batman','spiderman','goku','vegeta','naruto')),
  outcome text not null check (outcome in ('victory', 'defeat')),
  kills integer not null default 0 check (kills between 0 and 500),
  deaths integer not null default 0 check (deaths between 0 and 500),
  damage_dealt integer not null default 0 check (damage_dealt >= 0),
  placement integer not null default 1 check (placement between 1 and 12),
  rp_delta integer not null default 0 check (rp_delta between -200 and 400),
  rp_after integer not null default 0 check (rp_after between 0 and 999999),
  tier_after text not null default 'bronze' check (tier_after in ('bronze','silver','gold','platinum','diamond','master','grandmaster','mythic')),
  lobby_rank_label text not null default 'Bronze III' check (char_length(lobby_rank_label) between 1 and 28),
  created_at timestamptz not null default now()
);

create index if not exists idx_match_records_uid_created on public.match_records (uid, created_at desc);

create table if not exists public.online_rooms (
  room_code text primary key check (room_code ~ '^[A-Z0-9]{4,6}$'),
  host_uid uuid not null references auth.users(id) on delete cascade,
  mode text not null default 'tdm' check (mode in ('ffa', 'tdm', 'core', 'boss')),
  team_size text not null default 'duo' check (team_size in ('solo', 'duo', 'squad')),
  map_theme text not null default 'stark_tower' check (map_theme in ('stark_tower', 'krypton_ruins', 'hidden_leaf')),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  seed integer not null default 1000 check (seed >= 0),
  max_players integer not null default 4 check (max_players between 2 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_online_rooms_updated on public.online_rooms (updated_at desc);

create table if not exists public.room_players (
  room_code text not null references public.online_rooms(room_code) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 2 and 16),
  tag text not null default '1000' check (tag ~ '^[0-9]{4}$'),
  hero_id text not null default 'ironman' check (hero_id in ('ironman','superman','drdoom','thor','batman','spiderman','goku','vegeta','naruto')),
  team smallint not null default 1 check (team in (0, 1, 2)),
  rp integer not null default 0 check (rp between 0 and 999999),
  ready boolean not null default false,
  is_host boolean not null default false,
  x double precision not null default 400,
  y double precision not null default 300,
  vx double precision not null default 0,
  vy double precision not null default 0,
  aim_angle double precision not null default 0,
  facing smallint not null default 1 check (facing in (-1, 1)),
  hp integer not null default 100 check (hp between 0 and 5000),
  max_hp integer not null default 100 check (max_hp between 1 and 5000),
  shield_hp integer not null default 0 check (shield_hp between 0 and 2000),
  alive boolean not null default true,
  pose text not null default 'idle' check (pose in ('idle','run','jump','fly','dash','shoot','ult','hurt')),
  kills integer not null default 0 check (kills between 0 and 500),
  deaths integer not null default 0 check (deaths between 0 and 500),
  primary_held boolean not null default false,
  sig_seq integer not null default 0,
  ult_seq integer not null default 0,
  dash_seq integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (room_code, uid)
);

create index if not exists idx_room_players_room on public.room_players (room_code);

-- -----------------------------------------------------------------------------
-- 2. HELPER FUNCTION: Check if JWT belongs to a registered (non-guest) user
-- -----------------------------------------------------------------------------

create or replace function public.is_registered_user()
returns boolean
language sql
stable
as $$
  select auth.uid() is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- -----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.friends enable row level security;
alter table public.match_records enable row level security;
alter table public.online_rooms enable row level security;
alter table public.room_players enable row level security;

-- profiles: signed-in users can read profiles (friends search & leaderboard);
-- only owner non-anonymous accounts can insert/update/delete their own profile.
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated on public.profiles
  for select to authenticated
  using (true);

drop policy if exists profiles_insert_owner on public.profiles;
create policy profiles_insert_owner on public.profiles
  for insert to authenticated
  with check (public.is_registered_user() and auth.uid() = uid);

drop policy if exists profiles_update_owner on public.profiles;
create policy profiles_update_owner on public.profiles
  for update to authenticated
  using (public.is_registered_user() and auth.uid() = uid)
  with check (public.is_registered_user() and auth.uid() = uid);

drop policy if exists profiles_delete_owner on public.profiles;
create policy profiles_delete_owner on public.profiles
  for delete to authenticated
  using (public.is_registered_user() and auth.uid() = uid);

-- friends: registered users can read only their own friend list;
-- all mutations go through validated SECURITY DEFINER RPC functions below.
drop policy if exists friends_select_owner on public.friends;
create policy friends_select_owner on public.friends
  for select to authenticated
  using (public.is_registered_user() and auth.uid() = owner_uid);

-- match_records: registered users can read and insert only their own matches.
drop policy if exists match_records_select_owner on public.match_records;
create policy match_records_select_owner on public.match_records
  for select to authenticated
  using (public.is_registered_user() and auth.uid() = uid);

drop policy if exists match_records_insert_owner on public.match_records;
create policy match_records_insert_owner on public.match_records
  for insert to authenticated
  with check (public.is_registered_user() and auth.uid() = uid);

-- online_rooms: any authenticated user (including anonymous guests) can view,
-- create rooms they host, and only the host can update/delete the room.
drop policy if exists online_rooms_select_auth on public.online_rooms;
create policy online_rooms_select_auth on public.online_rooms
  for select to authenticated
  using (true);

drop policy if exists online_rooms_insert_host on public.online_rooms;
create policy online_rooms_insert_host on public.online_rooms
  for insert to authenticated
  with check (auth.uid() = host_uid);

drop policy if exists online_rooms_update_host on public.online_rooms;
create policy online_rooms_update_host on public.online_rooms
  for update to authenticated
  using (auth.uid() = host_uid)
  with check (auth.uid() = host_uid);

drop policy if exists online_rooms_delete_host on public.online_rooms;
create policy online_rooms_delete_host on public.online_rooms
  for delete to authenticated
  using (auth.uid() = host_uid);

-- room_players: any authenticated user (including anonymous guests) can view
-- players in rooms and insert/update/delete only their own slot.
drop policy if exists room_players_select_auth on public.room_players;
create policy room_players_select_auth on public.room_players
  for select to authenticated
  using (true);

drop policy if exists room_players_insert_self on public.room_players;
create policy room_players_insert_self on public.room_players
  for insert to authenticated
  with check (
    auth.uid() = uid
    and exists (
      select 1 from public.online_rooms r
      where r.room_code = room_players.room_code
    )
  );

drop policy if exists room_players_update_self on public.room_players;
create policy room_players_update_self on public.room_players
  for update to authenticated
  using (auth.uid() = uid)
  with check (auth.uid() = uid);

drop policy if exists room_players_delete_self on public.room_players;
create policy room_players_delete_self on public.room_players
  for delete to authenticated
  using (
    auth.uid() = uid
    or exists (
      select 1 from public.online_rooms r
      where r.room_code = room_players.room_code
        and r.host_uid = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 4. ATOMIC RPC FUNCTIONS (Friends & Online Rooms)
-- -----------------------------------------------------------------------------

create or replace function public.send_friend_request(p_target_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_target record;
  v_existing text;
begin
  if not public.is_registered_user() then
    raise exception 'Sign in with a permanent account to add friends.';
  end if;
  if v_me = p_target_uid then
    raise exception 'You cannot add yourself as a friend.';
  end if;

  select uid, username, tag, avatar_hero, rp, tier
    into v_target
    from public.profiles
    where uid = p_target_uid;

  if not found then
    raise exception 'Player not found.';
  end if;

  select status into v_existing
    from public.friends
    where owner_uid = v_me and friend_uid = p_target_uid;

  if v_existing = 'accepted' then
    return jsonb_build_object(
      'friendUid', v_target.uid,
      'username', v_target.username,
      'tag', v_target.tag,
      'avatarHero', v_target.avatar_hero,
      'rp', v_target.rp,
      'tier', v_target.tier,
      'status', 'accepted'
    );
  end if;

  if v_existing = 'pending_in' then
    -- Mutual request: accept both immediately
    update public.friends set status = 'accepted', updated_at = now()
      where (owner_uid = v_me and friend_uid = p_target_uid)
         or (owner_uid = p_target_uid and friend_uid = v_me);
    return jsonb_build_object(
      'friendUid', v_target.uid,
      'username', v_target.username,
      'tag', v_target.tag,
      'avatarHero', v_target.avatar_hero,
      'rp', v_target.rp,
      'tier', v_target.tier,
      'status', 'accepted'
    );
  end if;

  insert into public.friends (owner_uid, friend_uid, status)
    values (v_me, p_target_uid, 'pending_out')
    on conflict (owner_uid, friend_uid)
    do update set status = 'pending_out', updated_at = now();

  insert into public.friends (owner_uid, friend_uid, status)
    values (p_target_uid, v_me, 'pending_in')
    on conflict (owner_uid, friend_uid)
    do update set status = 'pending_in', updated_at = now();

  return jsonb_build_object(
    'friendUid', v_target.uid,
    'username', v_target.username,
    'tag', v_target.tag,
    'avatarHero', v_target.avatar_hero,
    'rp', v_target.rp,
    'tier', v_target.tier,
    'status', 'pending_out'
  );
end;
$$;

create or replace function public.accept_friend_request(p_friend_uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if not public.is_registered_user() then
    raise exception 'Sign in with a permanent account to manage friends.';
  end if;

  update public.friends
    set status = 'accepted', updated_at = now()
    where owner_uid = v_me and friend_uid = p_friend_uid and status = 'pending_in';

  if not found then
    raise exception 'No pending friend request found.';
  end if;

  insert into public.friends (owner_uid, friend_uid, status)
    values (p_friend_uid, v_me, 'accepted')
    on conflict (owner_uid, friend_uid)
    do update set status = 'accepted', updated_at = now();
end;
$$;

create or replace function public.remove_friend(p_friend_uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if not public.is_registered_user() then
    raise exception 'Sign in with a permanent account to manage friends.';
  end if;

  delete from public.friends
    where (owner_uid = v_me and friend_uid = p_friend_uid)
       or (owner_uid = p_friend_uid and friend_uid = v_me);
end;
$$;

-- Atomic join room RPC: validates room capacity and auto-balances Blue vs Red
create or replace function public.join_online_room(
  p_room_code text,
  p_username text,
  p_tag text,
  p_hero_id text,
  p_rp integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_room record;
  v_count integer;
  v_team1 integer;
  v_team2 integer;
  v_team smallint;
  v_already boolean;
  v_clean_name text;
begin
  if v_uid is null then
    raise exception 'Tap "Play as Guest" or sign in first.';
  end if;

  select * into v_room from public.online_rooms where room_code = v_code for update;
  if not found then
    raise exception 'Room "%" was not found. Double-check the code with your host.', v_code;
  end if;

  select exists(
    select 1 from public.room_players where room_code = v_code and uid = v_uid
  ) into v_already;

  if not v_already then
    if v_room.status <> 'waiting' then
      raise exception 'Match already started in room "%".', v_code;
    end if;

    select count(*),
           count(*) filter (where team = 1),
           count(*) filter (where team = 2)
      into v_count, v_team1, v_team2
      from public.room_players
      where room_code = v_code;

    if v_count >= v_room.max_players then
      raise exception 'Room "%" is full (%/%).', v_code, v_count, v_room.max_players;
    end if;

    if v_room.mode = 'boss' then
      v_team := 1;
    elsif v_team1 <= v_team2 then
      v_team := 1;
    else
      v_team := 2;
    end if;
  end if;

  v_clean_name := left(regexp_replace(coalesce(p_username, 'Player'), '[^A-Za-z0-9_-]', '', 'g'), 16);
  if char_length(v_clean_name) < 2 then
    v_clean_name := 'Player';
  end if;

  if v_already then
    update public.room_players
      set username = v_clean_name,
          tag = case when p_tag ~ '^[0-9]{4}$' then p_tag else '1000' end,
          hero_id = case when p_hero_id in ('ironman','superman','drdoom','thor','batman','spiderman','goku','vegeta','naruto') then p_hero_id else 'ironman' end,
          rp = greatest(0, least(999999, coalesce(p_rp, 0))),
          updated_at = now()
      where room_code = v_code and uid = v_uid;
  else
    insert into public.room_players (room_code, uid, username, tag, hero_id, team, rp, ready, is_host)
      values (
        v_code,
        v_uid,
        v_clean_name,
        case when p_tag ~ '^[0-9]{4}$' then p_tag else '1000' end,
        case when p_hero_id in ('ironman','superman','drdoom','thor','batman','spiderman','goku','vegeta','naruto') then p_hero_id else 'ironman' end,
        v_team,
        greatest(0, least(999999, coalesce(p_rp, 0))),
        false,
        v_room.host_uid = v_uid
      );
  end if;

  update public.online_rooms set updated_at = now() where room_code = v_code;
end;
$$;

-- Atomic leave room RPC: removes player, transfers host or deletes empty room
create or replace function public.leave_online_room(p_room_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_room_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_next_host uuid;
begin
  if v_uid is null or v_code = '' then
    return;
  end if;

  delete from public.room_players where room_code = v_code and uid = v_uid;

  select uid into v_next_host
    from public.room_players
    where room_code = v_code
    order by is_host desc, updated_at asc
    limit 1;

  if v_next_host is null then
    delete from public.online_rooms where room_code = v_code;
  else
    update public.online_rooms
      set host_uid = v_next_host, updated_at = now()
      where room_code = v_code and host_uid = v_uid;
    update public.room_players
      set is_host = (uid = v_next_host), updated_at = now()
      where room_code = v_code;
  end if;
end;
$$;

-- Explicit grants so authenticated users (and guests) can access RLS-protected tables
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select on table public.friends to authenticated;
grant select, insert on table public.match_records to authenticated;
grant select, insert, update, delete on table public.online_rooms to authenticated;
grant select, insert, update, delete on table public.room_players to authenticated;

grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.accept_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.join_online_room(text, text, text, text, integer) to authenticated;
grant execute on function public.leave_online_room(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. REALTIME PUBLICATION (Optional Backup Alongside Broadcast)
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.online_rooms;
    exception when others then null;
    end;
    begin
      alter publication supabase_realtime add table public.room_players;
    exception when others then null;
    end;
  end if;
end $$;
