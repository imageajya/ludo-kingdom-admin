CREATE TABLE public.admin_player_view_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), admin_id uuid NOT NULL REFERENCES public.profiles(id), player_id uuid NOT NULL REFERENCES public.profiles(id), viewed_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.admin_player_view_logs TO authenticated;
GRANT ALL ON public.admin_player_view_logs TO service_role;
ALTER TABLE public.admin_player_view_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read player-view audit" ON public.admin_player_view_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE INDEX admin_player_view_logs_admin_idx ON public.admin_player_view_logs(admin_id);
CREATE INDEX admin_player_view_logs_player_time_idx ON public.admin_player_view_logs(player_id,viewed_at DESC);
CREATE OR REPLACE FUNCTION public.admin_player_report(_by uuid,_player uuid,_page integer DEFAULT 1,_outcome text DEFAULT 'all',_view boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; skip integer := (greatest(1,least(coalesce(_page,1),100000))-1)*20;
BEGIN
 IF NOT public.has_role(_by,'admin') THEN RAISE EXCEPTION 'Only admins can do this'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_player) THEN RAISE EXCEPTION 'Player not found'; END IF;
 IF _outcome NOT IN ('all','won','lost','other') THEN RAISE EXCEPTION 'Invalid outcome'; END IF;
 IF _view THEN INSERT INTO public.admin_player_view_logs(admin_id,player_id) VALUES(_by,_player); END IF;
 SELECT jsonb_build_object('profile',jsonb_build_object('id',p.id,'name',p.display_name,'phone',coalesce(u.phone,''),'createdAt',p.created_at,'blocked',p.is_blocked,'coins',coalesce(w.coins,0)),
 'totals',(SELECT jsonb_build_object('credits',coalesce(sum(t.amount) FILTER(WHERE t.amount>0),0),'debits',coalesce(-sum(t.amount) FILTER(WHERE t.amount<0),0),'transactions',count(*)) FROM public.coin_transactions t WHERE t.user_id=_player),
 'matches',(SELECT jsonb_build_object('total',count(*),'won',count(*) FILTER(WHERE c.status='completed' AND c.winner_id=_player),'lost',count(*) FILTER(WHERE c.status='completed' AND c.winner_id IS NOT NULL AND c.winner_id<>_player),'cancelled',count(*) FILTER(WHERE c.status='cancelled'),'disputed',count(*) FILTER(WHERE c.status='disputed'),'active',count(*) FILTER(WHERE c.status IN ('open','matched'))) FROM public.challenges c WHERE c.creator_id=_player OR c.opponent_id=_player),
 'transactions',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM (SELECT id,amount,balance_after,reason,note,challenge_id,created_at FROM public.coin_transactions WHERE user_id=_player ORDER BY created_at DESC,id LIMIT 20 OFFSET skip) t),'[]'::jsonb),
 'matchTotal',(SELECT count(*) FROM public.challenges c WHERE (c.creator_id=_player OR c.opponent_id=_player) AND (_outcome='all' OR (_outcome='won' AND c.status='completed' AND c.winner_id=_player) OR (_outcome='lost' AND c.status='completed' AND c.winner_id IS NOT NULL AND c.winner_id<>_player) OR (_outcome='other' AND (c.status<>'completed' OR c.winner_id IS NULL)))),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM (SELECT c.*,a.display_name AS creator_name,b.display_name AS opponent_name,r.room_code,
 coalesce((SELECT sum(t.amount) FROM public.coin_transactions t WHERE t.user_id=_player AND t.challenge_id=c.id),0) AS net_coins
 FROM public.challenges c JOIN public.profiles a ON a.id=c.creator_id LEFT JOIN public.profiles b ON b.id=c.opponent_id LEFT JOIN public.challenge_room_codes r ON r.challenge_id=c.id
 WHERE (c.creator_id=_player OR c.opponent_id=_player) AND (_outcome='all' OR (_outcome='won' AND c.status='completed' AND c.winner_id=_player) OR (_outcome='lost' AND c.status='completed' AND c.winner_id IS NOT NULL AND c.winner_id<>_player) OR (_outcome='other' AND (c.status<>'completed' OR c.winner_id IS NULL))) ORDER BY c.created_at DESC,c.id LIMIT 20 OFFSET skip) m),'[]'::jsonb)) INTO result
 FROM public.profiles p JOIN auth.users u ON u.id=p.id LEFT JOIN public.wallets w ON w.user_id=p.id WHERE p.id=_player;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_player_report(uuid,uuid,integer,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_player_report(uuid,uuid,integer,text,boolean) TO service_role;