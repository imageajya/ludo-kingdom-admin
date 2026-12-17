create type public.app_role as enum ('admin', 'user');
create type public.game_status as enum ('waiting', 'playing', 'finished', 'cancelled');

-- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  coins integer not null default 0 check (coins >= 0),
  games_played integer not null default 0,
  games_won integer not null default 0,
  is_blocked boolean not null default false,
  created_at timestamptz not null default now()
);
create index profiles_games_won_idx on public.profiles (games_won desc, id);
create index profiles_created_at_idx on public.profiles (created_at desc, id);
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Signed-in users can view profiles" on public.profiles
  for select to authenticated using (true);
create policy "Users can rename themselves" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- roles
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles where user_id = _user_id and role = _role
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Users see own roles, admins see all" on public.user_roles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), 'admin'))
  );

-- settings (single row)
create table public.app_settings (
  id boolean primary key default true check (id),
  signup_bonus integer not null default 1000 check (signup_bonus >= 0),
  entry_fees integer[] not null default '{0,50,100,500}',
  house_cut_percent integer not null default 0 check (house_cut_percent between 0 and 50),
  announcement text not null default '',
  updated_at timestamptz not null default now()
);
grant select on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
alter table public.app_settings enable row level security;
create policy "Signed-in users can read settings" on public.app_settings
  for select to authenticated using (true);
insert into public.app_settings (id) values (true);

-- games
create table public.games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  status public.game_status not null default 'waiting',
  entry_fee integer not null default 0 check (entry_fee >= 0),
  max_players integer not null check (max_players between 2 and 4),
  pot integer not null default 0 check (pot >= 0),
  host_id uuid not null references public.profiles(id) on delete cascade,
  winner_id uuid references public.profiles(id) on delete set null,
  state jsonb,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);
create index games_status_created_idx on public.games (status, created_at desc);
create index games_created_idx on public.games (created_at desc, id);
create index games_host_idx on public.games (host_id);
create index games_winner_idx on public.games (winner_id);
grant select on public.games to authenticated;
grant all on public.games to service_role;
alter table public.games enable row level security;
create policy "Signed-in users can view games" on public.games
  for select to authenticated using (true);

create table public.game_players (
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (game_id, user_id)
);
create index game_players_user_idx on public.game_players (user_id, joined_at desc);
grant select on public.game_players to authenticated;
grant all on public.game_players to service_role;
alter table public.game_players enable row level security;
create policy "Signed-in users can view seats" on public.game_players
  for select to authenticated using (true);

-- coin ledger
create table public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  balance_after integer not null,
  reason text not null,
  note text,
  game_id uuid references public.games(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index coin_transactions_user_idx on public.coin_transactions (user_id, created_at desc);
create index coin_transactions_created_idx on public.coin_transactions (created_at desc, id);
create index coin_transactions_game_idx on public.coin_transactions (game_id);
grant select on public.coin_transactions to authenticated;
grant all on public.coin_transactions to service_role;
alter table public.coin_transactions enable row level security;
create policy "Users see own coin history, admins see all" on public.coin_transactions
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), 'admin'))
  );

-- coin movement (server only)
create or replace function public.apply_coin_change(
  _user uuid, _amount integer, _reason text, _game uuid, _by uuid, _note text default null
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare _balance integer;
begin
  update public.profiles set coins = coins + _amount
    where id = _user and coins + _amount >= 0
    returning coins into _balance;
  if not found then
    raise exception 'Not enough coins';
  end if;
  insert into public.coin_transactions (user_id, amount, balance_after, reason, note, game_id, created_by)
    values (_user, _amount, _balance, _reason, _note, _game, _by);
  return _balance;
end $$;
revoke execute on function public.apply_coin_change(uuid, integer, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.apply_coin_change(uuid, integer, text, uuid, uuid, text) to service_role;

-- rooms (server only)
create or replace function public.create_room(_user uuid, _max_players integer, _entry_fee integer)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare _id uuid; _code text; _tries integer := 0;
begin
  if exists (select 1 from public.profiles where id = _user and is_blocked) then
    raise exception 'Your account is blocked';
  end if;
  if _max_players < 2 or _max_players > 4 then
    raise exception 'A room needs 2 to 4 players';
  end if;
  if not exists (select 1 from public.app_settings where _entry_fee = any(entry_fees)) then
    raise exception 'That entry fee is not available';
  end if;
  loop
    _code := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.games where code = _code);
    _tries := _tries + 1;
    if _tries > 20 then raise exception 'Could not create a room, try again'; end if;
  end loop;
  insert into public.games (code, entry_fee, max_players, host_id, pot)
    values (_code, _entry_fee, _max_players, _user, _entry_fee)
    returning id into _id;
  if _entry_fee > 0 then
    perform public.apply_coin_change(_user, -_entry_fee, 'entry_fee', _id, _user);
  end if;
  insert into public.game_players (game_id, user_id) values (_id, _user);
  return _id;
end $$;

create or replace function public.join_room(_user uuid, _code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare _game public.games; _count integer;
begin
  select * into _game from public.games where code = upper(trim(_code)) for update;
  if not found then raise exception 'Room not found'; end if;
  if exists (select 1 from public.game_players where game_id = _game.id and user_id = _user) then
    return _game.id;
  end if;
  if _game.status <> 'waiting' then raise exception 'This room has already started'; end if;
  if exists (select 1 from public.profiles where id = _user and is_blocked) then
    raise exception 'Your account is blocked';
  end if;
  select count(*) into _count from public.game_players where game_id = _game.id;
  if _count >= _game.max_players then raise exception 'This room is full'; end if;
  if _game.entry_fee > 0 then
    perform public.apply_coin_change(_user, -_game.entry_fee, 'entry_fee', _game.id, _user);
  end if;
  insert into public.game_players (game_id, user_id) values (_game.id, _user);
  update public.games set pot = pot + entry_fee, updated_at = now() where id = _game.id;
  return _game.id;
end $$;

create or replace function public.cancel_room(_game uuid, _by uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _g public.games; _p record;
begin
  select * into _g from public.games where id = _game for update;
  if not found then raise exception 'Room not found'; end if;
  if _g.status not in ('waiting', 'playing') then raise exception 'This game is already over'; end if;
  if _g.entry_fee > 0 then
    for _p in select user_id from public.game_players where game_id = _game loop
      perform public.apply_coin_change(_p.user_id, _g.entry_fee, 'refund', _game, _by);
    end loop;
  end if;
  update public.games set status = 'cancelled', pot = 0, finished_at = now(), updated_at = now(),
    version = version + 1 where id = _game;
end $$;

create or replace function public.leave_room(_user uuid, _game uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _g public.games;
begin
  select * into _g from public.games where id = _game for update;
  if not found then raise exception 'Room not found'; end if;
  if _g.status <> 'waiting' then raise exception 'The game has already started'; end if;
  if not exists (select 1 from public.game_players where game_id = _game and user_id = _user) then
    return;
  end if;
  if _g.host_id = _user then
    perform public.cancel_room(_game, _user);
    return;
  end if;
  delete from public.game_players where game_id = _game and user_id = _user;
  if _g.entry_fee > 0 then
    perform public.apply_coin_change(_user, _g.entry_fee, 'refund', _game, _user);
  end if;
  update public.games set pot = pot - entry_fee, updated_at = now() where id = _game;
end $$;

create or replace function public.finish_game(_game uuid, _winner uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare _g public.games; _cut integer; _payout integer;
begin
  select * into _g from public.games where id = _game for update;
  if not found or _g.status <> 'playing' then return 0; end if;
  if not exists (select 1 from public.game_players where game_id = _game and user_id = _winner) then
    raise exception 'Winner is not in this game';
  end if;
  select house_cut_percent into _cut from public.app_settings limit 1;
  _payout := _g.pot - floor(_g.pot * coalesce(_cut, 0) / 100.0)::integer;
  if _payout > 0 then
    perform public.apply_coin_change(_winner, _payout, 'winnings', _game, null);
  end if;
  update public.profiles set games_played = games_played + 1
    where id in (select user_id from public.game_players where game_id = _game);
  update public.profiles set games_won = games_won + 1 where id = _winner;
  update public.games set status = 'finished', winner_id = _winner, finished_at = now(),
    updated_at = now(), version = version + 1 where id = _game;
  return _payout;
end $$;

revoke execute on function public.create_room(uuid, integer, integer) from public, anon, authenticated;
revoke execute on function public.join_room(uuid, text) from public, anon, authenticated;
revoke execute on function public.cancel_room(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.leave_room(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.finish_game(uuid, uuid) from public, anon, authenticated;
grant execute on function public.create_room(uuid, integer, integer) to service_role;
grant execute on function public.join_room(uuid, text) to service_role;
grant execute on function public.cancel_room(uuid, uuid) to service_role;
grant execute on function public.leave_room(uuid, uuid) to service_role;
grant execute on function public.finish_game(uuid, uuid) to service_role;

-- admin dashboard numbers
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Admins only';
  end if;
  return jsonb_build_object(
    'players', (select count(*) from public.profiles),
    'new_players_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'blocked', (select count(*) from public.profiles where is_blocked),
    'coins', (select coalesce(sum(coins), 0) from public.profiles),
    'games_total', (select count(*) from public.games),
    'games_waiting', (select count(*) from public.games where status = 'waiting'),
    'games_playing', (select count(*) from public.games where status = 'playing'),
    'games_finished', (select count(*) from public.games where status = 'finished'),
    'house_earnings', (
      select coalesce(sum(g.pot), 0) - coalesce((select sum(amount) from public.coin_transactions where reason = 'winnings'), 0)
      from public.games g where g.status = 'finished'
    ),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d, 'Mon DD'), 'games', c) order by d), '[]'::jsonb)
      from (
        select day::date as d,
          (select count(*) from public.games g where g.created_at::date = day::date) as c
        from generate_series(now() - interval '6 days', now(), interval '1 day') as day
      ) s
    )
  );
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated, service_role;

-- new player setup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare _name text; _bonus integer;
begin
  _name := left(coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Player'
  ), 24);
  select signup_bonus into _bonus from public.app_settings limit 1;
  _bonus := coalesce(_bonus, 0);
  insert into public.profiles (id, display_name, coins) values (new.id, _name, _bonus);
  if _bonus > 0 then
    insert into public.coin_transactions (user_id, amount, balance_after, reason)
      values (new.id, _bonus, _bonus, 'signup_bonus');
  end if;
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter publication supabase_realtime add table public.games;