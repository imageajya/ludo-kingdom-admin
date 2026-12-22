REVOKE UPDATE ON public.profiles FROM authenticated;
REVOKE UPDATE (id,display_name,coins,games_played,games_won,is_blocked,created_at) ON public.profiles FROM authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=_user_id AND r.role=_role AND NOT p.is_blocked)
 AND (auth.role()='service_role' OR (_user_id=auth.uid() AND EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND NOT is_blocked)) OR EXISTS(SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=auth.uid() AND r.role='admin'::public.app_role AND NOT p.is_blocked));
$$;
CREATE OR REPLACE FUNCTION public.settle_challenge(_challenge uuid, _winner uuid, _by uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE _c public.challenges; _cut integer; _pot integer; _commission integer;
BEGIN
 SELECT * INTO _c FROM public.challenges WHERE id=_challenge FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Bet not found'; END IF;
 IF _c.status NOT IN ('open','matched','disputed') THEN RAISE EXCEPTION 'This bet is already over'; END IF;
 IF NOT coalesce(public.has_role(_by,'admin'),false) THEN
  IF NOT (
   (_winner IS NULL AND _c.status='open' AND _c.opponent_id IS NULL AND _by=_c.creator_id)
   OR (_c.status='matched' AND (_by IS NULL OR _by IN (_c.creator_id,_c.opponent_id)) AND (
    (_winner=_c.creator_id AND _c.creator_claim='won' AND _c.creator_proof IS NOT NULL AND _c.opponent_claim='lost')
    OR (_winner=_c.opponent_id AND _c.opponent_claim='won' AND _c.opponent_proof IS NOT NULL AND _c.creator_claim='lost')
   ))
  ) IS TRUE THEN RAISE EXCEPTION 'Verified reports or admin review required'; END IF;
 END IF;
 IF _winner IS NULL THEN
  PERFORM public.apply_coin_change(_c.creator_id,_c.amount,'bet_refund',_challenge,_by);
  IF _c.opponent_id IS NOT NULL THEN PERFORM public.apply_coin_change(_c.opponent_id,_c.amount,'bet_refund',_challenge,_by); END IF;
  UPDATE public.challenges SET status='cancelled',settled_at=now(),updated_at=now() WHERE id=_challenge;
  RETURN;
 END IF;
 IF _c.opponent_id IS NULL OR _winner NOT IN (_c.creator_id,_c.opponent_id) THEN RAISE EXCEPTION 'The winner must be one of the two players'; END IF;
 SELECT house_cut_percent INTO _cut FROM public.app_settings LIMIT 1;
 _pot:=_c.amount*2; _commission:=floor(_pot*coalesce(_cut,0)/100.0)::integer;
 PERFORM public.apply_coin_change(_winner,_pot-_commission,'bet_won',_challenge,_by);
 UPDATE public.profiles SET games_played=games_played+1 WHERE id IN (_c.creator_id,_c.opponent_id);
 UPDATE public.profiles SET games_won=games_won+1 WHERE id=_winner;
 UPDATE public.challenges SET status='completed',winner_id=_winner,commission=_commission,settled_at=now(),updated_at=now() WHERE id=_challenge;
END;
$$;
CREATE FUNCTION public.credit_match_referral(_challenge uuid,_winner uuid,_referrer uuid,_by uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.challenges; bonus integer; reward_note text;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
 SELECT * INTO c FROM public.challenges WHERE id=_challenge FOR UPDATE;
 IF NOT FOUND OR c.status<>'completed' OR c.winner_id IS DISTINCT FROM _winner THEN RAISE EXCEPTION 'Completed winner required'; END IF;
 IF _referrer IS NULL OR _referrer=_winner OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_referrer AND NOT is_blocked) THEN RAISE EXCEPTION 'Invalid referral recipient'; END IF;
 bonus:=floor(c.amount*0.01)::integer; reward_note:='1% referral bonus from match ' || _challenge;
 IF bonus<=0 OR EXISTS(SELECT 1 FROM public.coin_transactions WHERE challenge_id=_challenge AND reason='admin_adjustment' AND note=reward_note) THEN RETURN false; END IF;
 PERFORM public.apply_coin_change(_referrer,bonus,'admin_adjustment',_challenge,_by,reward_note);
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.credit_match_referral(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.credit_match_referral(uuid,uuid,uuid,uuid) TO service_role;