CREATE FUNCTION public.my_legacy_game_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT g.id FROM public.games g WHERE g.host_id = (SELECT auth.uid())
  UNION SELECT gp.game_id FROM public.game_players gp WHERE gp.user_id = (SELECT auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.my_legacy_game_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_legacy_game_ids() TO authenticated, service_role;
ALTER POLICY "Signed-in users can view games" ON public.games TO authenticated USING (id IN (SELECT public.my_legacy_game_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
ALTER POLICY "Signed-in users can view seats" ON public.game_players TO authenticated USING (game_id IN (SELECT public.my_legacy_game_ids()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
ALTER POLICY "Signed-in users can view profiles" ON public.profiles TO authenticated USING (id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
ALTER POLICY "Signed-in users can read settings" ON public.app_settings TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE FUNCTION public.player_settings() RETURNS TABLE(min_bet integer, house_cut_percent integer, signup_bonus integer, announcement text, admin_whatsapp text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT s.min_bet,s.house_cut_percent,s.signup_bonus,s.announcement,s.admin_whatsapp FROM public.app_settings s WHERE s.id = true AND (SELECT auth.uid()) IS NOT NULL
$$;
REVOKE EXECUTE ON FUNCTION public.player_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_settings() TO authenticated, service_role;
CREATE FUNCTION public.player_rankings() RETURNS TABLE(id uuid, display_name text, games_played integer, games_won integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT p.id,p.display_name,p.games_played,p.games_won FROM public.profiles p WHERE p.games_played > 0 AND (SELECT auth.uid()) IS NOT NULL ORDER BY p.games_won DESC,p.id LIMIT 50
$$;
REVOKE EXECUTE ON FUNCTION public.player_rankings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_rankings() TO authenticated, service_role;
CREATE FUNCTION public.challenge_player_names(_challenge_ids uuid[]) RETURNS TABLE(challenge_id uuid,creator_name text,opponent_name text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF (SELECT auth.uid()) IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF cardinality(_challenge_ids) IS NULL OR cardinality(_challenge_ids) > 50 THEN RAISE EXCEPTION 'Request at most 50 challenges'; END IF;
 RETURN QUERY SELECT c.id,p.display_name,o.display_name FROM public.challenges c JOIN public.profiles p ON p.id=c.creator_id LEFT JOIN public.profiles o ON o.id=c.opponent_id WHERE c.id=ANY(_challenge_ids) AND (c.status='open' OR c.creator_id=(SELECT auth.uid()) OR c.opponent_id=(SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()),'admin')));
END $$;
REVOKE EXECUTE ON FUNCTION public.challenge_player_names(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.challenge_player_names(uuid[]) TO authenticated, service_role;