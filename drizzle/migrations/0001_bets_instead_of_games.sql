drop function if exists public.create_room(uuid, integer, integer);
drop function if exists public.join_room(uuid, text);
drop function if exists public.cancel_room(uuid, uuid);
drop function if exists public.leave_room(uuid, uuid);
drop function if exists public.finish_game(uuid, uuid);
drop function if exists public.apply_coin_change(uuid, integer, text, uuid, uuid, text);
drop function if exists public.admin_stats();

alter publication supabase_realtime drop table public.games;
comment on table public.games is 'DEPRECATED: on-site games were replaced by challenges';
comment on table public.game_players is 'DEPRECATED: on-site games were replaced by challenges';
comment on column public.coin_transactions.game_id is 'DEPRECATED: replaced by challenge_id';
comment on column public.app_settings.entry_fees is 'DEPRECATED: replaced by min_bet';
comment on column public.profiles.coins is 'DEPRECATED: replaced by wallets.coins';

-- settings
alter table public.app_settings add column min_bet integer not null default 50 check (min_bet >= 50);
alter table public.app_settings alter column signup_bonus set default 0;
update public.app_settings set signup_bonus = 0, house_cut_percent = 5;
alter table public.app_settings alter column house_cut_percent set default 5;

-- wallets (private balance)
create table public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  coins integer not null default 0 check (coins >= 0),
  updated_at timestamptz not null default now()
);
insert into public.wallets (user_id, coins) select id, coins from public.profiles;
update public.profiles set coins = 0;
grant select on public.wallets to authenticated;
grant all on public.wallets to service_role;
alter table public.wallets enable row level security;
create policy "Users see own wallet, admins see all" on public.wallets
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), 'admin'))
  );

-- bets
create type public.challenge_status as enum ('open', 'matched', 'disputed', 'completed', 'cancelled');
create type public.challenge_claim as enum ('won', 'lost', 'cancel');

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  opponent_id uuid references public.profiles(id) on delete cascade,
  amount integer not null check (amount >= 50),
  status public.challenge_status not null default 'open',
  creator_claim public.challenge_claim,
  opponent_claim public.challenge_claim,
  winner_id uuid references public.profiles(id) on delete set null,
  commission integer not null default 0,
  created_at timestamptz not null default now(),
  matched_at timestamptz,
  settled_at timestamptz,
  updated_at timestamptz not null default now()
);
create index challenges_status_created_idx on public.challenges (status, created_at desc, id);
create index challenges_created_idx on public.challenges (created_at desc, id);
create index challenges_creator_idx on public.challenges (creator_id, created_at desc);
create index challenges_opponent_idx on public.challenges (opponent_id, created_at desc);
create index challenges_winner_idx on public.challenges (winner_id);
grant select on public.challenges to authenticated;
grant all on public.challenges to service_role;
alter table public.challenges enable row level security;
create policy "Open bets are visible, others only to their players and admins" on public.challenges
  for select to authenticated
  using (
    status = 'open'
    or creator_id = (select auth.uid())
    or opponent_id = (select auth.uid())
    or (select public.has_role((select auth.uid()), 'admin'))
  );

create table public.challenge_room_codes (
  challenge_id uuid primary key references public.challenges(id) on delete cascade,
  room_code text not null check (room_code ~ '^[0-9]{6,10}$'),
  updated_at timestamptz not null default now()
);
grant select on public.challenge_room_codes to authenticated;
grant all on public.challenge_room_codes to service_role;
alter table public.challenge_room_codes enable row level security;
create policy "Room code is visible to the two players and admins" on public.challenge_room_codes
  for select to authenticated
  using (
    challenge_id in (
      select id from public.challenges
      where creator_id = (select auth.uid()) or opponent_id = (select auth.uid())
    )
    or (select public.has_role((select auth.uid()), 'admin'))
  );

alter table public.coin_transactions
  add column challenge_id uuid references public.challenges(id) on delete set null;
create index coin_transactions_challenge_idx on public.coin_transactions (challenge_id);

-- coin movement (server only)
create or replace function public.apply_coin_change(
  _user uuid, _amount integer, _reason text, _challenge uuid, _by uuid, _note text default null
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare _balance integer;
begin
  update public.wallets set coins = coins + _amount, updated_at = now()
    where user_id = _user and coins + _amount >= 0
    returning coins into _balance;
  if not found then
    raise exception 'Not enough coins in the wallet';
  end if;
  insert into public.coin_transactions (user_id, amount, balance_after, reason, note, challenge_id, created_by)
    values (_user, _amount, _balance, _reason, _note, _challenge, _by);
  return _balance;
end $$;

create or replace function public.create_challenge(_user uuid, _amount integer, _room_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare _id uuid; _min integer;
begin
  if exists (select 1 from public.profiles where id = _user and is_blocked) then
    raise exception 'Your account is blocked';
  end if;
  select min_bet into _min from public.app_settings limit 1;
  _min := greatest(coalesce(_min, 50), 50);
  if _amount is null or _amount < _min then
    raise exception 'Minimum bet is % coins', _min;
  end if;
  if _room_code is null or _room_code !~ '^[0-9]{6,10}$' then
    raise exception 'Enter the room code from your Ludo app (6 to 10 digits)';
  end if;
  if (select count(*) from public.challenges where creator_id = _user and status = 'open') >= 3 then
    raise exception 'You already have 3 open bets';
  end if;
  insert into public.challenges (creator_id, amount) values (_user, _amount) returning id into _id;
  insert into public.challenge_room_codes (challenge_id, room_code) values (_id, _room_code);
  perform public.apply_coin_change(_user, -_amount, 'bet_placed', _id, _user);
  return _id;
end $$;

create or replace function public.accept_challenge(_user uuid, _challenge uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _c public.challenges;
begin
  select * into _c from public.challenges where id = _challenge for update;
  if not found then raise exception 'Bet not found'; end if;
  if _c.status <> 'open' then raise exception 'This bet is no longer open'; end if;
  if _c.creator_id = _user then raise exception 'You cannot accept your own bet'; end if;
  if exists (select 1 from public.profiles where id = _user and is_blocked) then
    raise exception 'Your account is blocked';
  end if;
  perform public.apply_coin_change(_user, -_c.amount, 'bet_placed', _challenge, _user);
  update public.challenges set opponent_id = _user, status = 'matched', matched_at = now(),
    updated_at = now() where id = _challenge;
end $$;

create or replace function public.set_room_code(_user uuid, _challenge uuid, _room_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _c public.challenges;
begin
  select * into _c from public.challenges where id = _challenge for update;
  if not found or _c.creator_id <> _user then raise exception 'Bet not found'; end if;
  if _c.status not in ('open', 'matched') then raise exception 'This bet is already over'; end if;
  if _room_code is null or _room_code !~ '^[0-9]{6,10}$' then
    raise exception 'Enter the room code from your Ludo app (6 to 10 digits)';
  end if;
  update public.challenge_room_codes set room_code = _room_code, updated_at = now()
    where challenge_id = _challenge;
  update public.challenges set updated_at = now() where id = _challenge;
end $$;

-- _winner null means cancel and refund both players
create or replace function public.settle_challenge(_challenge uuid, _winner uuid, _by uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _c public.challenges; _cut integer; _pot integer; _commission integer;
begin
  select * into _c from public.challenges where id = _challenge for update;
  if not found then raise exception 'Bet not found'; end if;
  if _c.status not in ('open', 'matched', 'disputed') then
    raise exception 'This bet is already over';
  end if;
  if _winner is null then
    perform public.apply_coin_change(_c.creator_id, _c.amount, 'bet_refund', _challenge, _by);
    if _c.opponent_id is not null then
      perform public.apply_coin_change(_c.opponent_id, _c.amount, 'bet_refund', _challenge, _by);
    end if;
    update public.challenges set status = 'cancelled', settled_at = now(), updated_at = now()
      where id = _challenge;
    return;
  end if;
  if _c.opponent_id is null or _winner not in (_c.creator_id, _c.opponent_id) then
    raise exception 'The winner must be one of the two players';
  end if;
  select house_cut_percent into _cut from public.app_settings limit 1;
  _pot := _c.amount * 2;
  _commission := floor(_pot * coalesce(_cut, 0) / 100.0)::integer;
  perform public.apply_coin_change(_winner, _pot - _commission, 'bet_won', _challenge, _by);
  update public.profiles set games_played = games_played + 1
    where id in (_c.creator_id, _c.opponent_id);
  update public.profiles set games_won = games_won + 1 where id = _winner;
  update public.challenges set status = 'completed', winner_id = _winner, commission = _commission,
    settled_at = now(), updated_at = now() where id = _challenge;
end $$;

create or replace function public.cancel_open_challenge(_user uuid, _challenge uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _c public.challenges;
begin
  select * into _c from public.challenges where id = _challenge for update;
  if not found or _c.creator_id <> _user then raise exception 'Bet not found'; end if;
  if _c.status <> 'open' then raise exception 'This bet has already been accepted'; end if;
  perform public.settle_challenge(_challenge, null, _user);
end $$;

create or replace function public.submit_result(_user uuid, _challenge uuid, _claim public.challenge_claim)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare _c public.challenges; _mine public.challenge_claim; _theirs public.challenge_claim; _other uuid;
begin
  select * into _c from public.challenges where id = _challenge for update;
  if not found then raise exception 'Bet not found'; end if;
  if _c.status <> 'matched' then raise exception 'This bet is not waiting for a result'; end if;
  if _user = _c.creator_id then
    _theirs := _c.opponent_claim; _other := _c.opponent_id;
    update public.challenges set creator_claim = _claim, updated_at = now() where id = _challenge;
  elsif _user = _c.opponent_id then
    _theirs := _c.creator_claim; _other := _c.creator_id;
    update public.challenges set opponent_claim = _claim, updated_at = now() where id = _challenge;
  else
    raise exception 'Bet not found';
  end if;
  _mine := _claim;

  if _mine = 'lost' and (_theirs is null or _theirs = 'won') then
    perform public.settle_challenge(_challenge, _other, null);
  elsif _mine = 'won' and _theirs = 'lost' then
    perform public.settle_challenge(_challenge, _user, null);
  elsif _mine = 'cancel' and _theirs = 'cancel' then
    perform public.settle_challenge(_challenge, null, null);
  elsif _theirs is not null then
    update public.challenges set status = 'disputed', updated_at = now() where id = _challenge;
  end if;
end $$;

do $$
declare _f text;
begin
  foreach _f in array array[
    'public.apply_coin_change(uuid, integer, text, uuid, uuid, text)',
    'public.create_challenge(uuid, integer, text)',
    'public.accept_challenge(uuid, uuid)',
    'public.set_room_code(uuid, uuid, text)',
    'public.settle_challenge(uuid, uuid, uuid)',
    'public.cancel_open_challenge(uuid, uuid)',
    'public.submit_result(uuid, uuid, public.challenge_claim)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', _f);
    execute format('grant execute on function %s to service_role', _f);
  end loop;
end $$;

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
    'coins_in_wallets', (select coalesce(sum(coins), 0) from public.wallets),
    'coins_in_bets', (
      select coalesce(sum(amount * (case when opponent_id is null then 1 else 2 end)), 0)
      from public.challenges where status in ('open', 'matched', 'disputed')
    ),
    'bets_total', (select count(*) from public.challenges),
    'bets_open', (select count(*) from public.challenges where status = 'open'),
    'bets_matched', (select count(*) from public.challenges where status = 'matched'),
    'bets_disputed', (select count(*) from public.challenges where status = 'disputed'),
    'bets_completed', (select count(*) from public.challenges where status = 'completed'),
    'commission', (select coalesce(sum(commission), 0) from public.challenges where status = 'completed'),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d, 'DD Mon'), 'bets', c) order by d), '[]'::jsonb)
      from (
        select day::date as d,
          (select count(*) from public.challenges ch where ch.created_at::date = day::date) as c
        from generate_series(now() - interval '6 days', now(), interval '1 day') as day
      ) s
    )
  );
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated, service_role;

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
  insert into public.profiles (id, display_name) values (new.id, _name);
  insert into public.wallets (user_id, coins) values (new.id, _bonus);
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

alter publication supabase_realtime add table public.challenges;