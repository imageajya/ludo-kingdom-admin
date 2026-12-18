create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare _name text; _bonus integer;
begin
  _name := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Player'), 24);
  select signup_bonus into _bonus from public.app_settings limit 1;
  _bonus := coalesce(_bonus, 0);
  insert into public.profiles (id, display_name) values (new.id, _name);
  insert into public.wallets (user_id, coins) values (new.id, _bonus);
  if _bonus > 0 then
    insert into public.coin_transactions (user_id, amount, balance_after, reason) values (new.id, _bonus, _bonus, 'signup_bonus');
  end if;
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;