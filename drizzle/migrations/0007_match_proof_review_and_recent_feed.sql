ALTER TABLE public.challenges ADD COLUMN creator_proof text, ADD COLUMN opponent_proof text;
ALTER TABLE public.app_settings ADD COLUMN admin_whatsapp text NOT NULL DEFAULT '9999999999';
CREATE POLICY "Players and admins read private match proofs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='match-proofs' AND EXISTS (SELECT 1 FROM public.challenges c WHERE id::text=(storage.foldername(name))[2] AND (c.creator_id=auth.uid() OR c.opponent_id=auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE OR REPLACE FUNCTION public.submit_result_with_proof(_user uuid, _challenge uuid, _claim public.challenge_claim, _proof text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.challenges; mine public.challenge_claim;
BEGIN
 SELECT * INTO c FROM public.challenges WHERE id=_challenge FOR UPDATE;
 IF NOT FOUND OR _user NOT IN (c.creator_id,coalesce(c.opponent_id,c.creator_id)) THEN RAISE EXCEPTION 'Challenge not found'; END IF;
 IF c.status NOT IN ('matched','disputed') THEN RAISE EXCEPTION 'This challenge is not waiting for a result'; END IF;
 IF _claim IS NULL THEN RAISE EXCEPTION 'Choose a result'; END IF;
 mine:=CASE WHEN _user=c.creator_id THEN c.creator_claim ELSE c.opponent_claim END;
 IF mine IS NOT NULL THEN RAISE EXCEPTION 'Your result has already been submitted'; END IF;
 IF _claim='won' THEN
  IF _proof IS NULL OR split_part(_proof,'/',1)<>_user::text OR split_part(_proof,'/',2)<>_challenge::text OR NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='match-proofs' AND name=_proof) THEN RAISE EXCEPTION 'Upload your win screenshot before reporting I won'; END IF;
 END IF;
 IF _user=c.creator_id THEN UPDATE public.challenges SET creator_claim=_claim, creator_proof=CASE WHEN _claim='won' THEN _proof ELSE NULL END,updated_at=now() WHERE id=_challenge;
 ELSE UPDATE public.challenges SET opponent_claim=_claim, opponent_proof=CASE WHEN _claim='won' THEN _proof ELSE NULL END,updated_at=now() WHERE id=_challenge; END IF;
 SELECT * INTO c FROM public.challenges WHERE id=_challenge;
 IF c.status='disputed' OR _claim='cancel' THEN UPDATE public.challenges SET status='disputed',updated_at=now() WHERE id=_challenge;
 ELSIF c.creator_claim='won' AND c.creator_proof IS NOT NULL AND c.opponent_claim='lost' THEN PERFORM public.settle_challenge(_challenge,c.creator_id,NULL);
 ELSIF c.opponent_claim='won' AND c.opponent_proof IS NOT NULL AND c.creator_claim='lost' THEN PERFORM public.settle_challenge(_challenge,c.opponent_id,NULL);
 ELSIF c.creator_claim IS NOT NULL AND c.opponent_claim IS NOT NULL THEN UPDATE public.challenges SET status='disputed',updated_at=now() WHERE id=_challenge;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.submit_result_with_proof(uuid,uuid,public.challenge_claim,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_result_with_proof(uuid,uuid,public.challenge_claim,text) TO service_role;
CREATE OR REPLACE FUNCTION public.submit_result(_user uuid,_challenge uuid,_claim public.challenge_claim) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.submit_result_with_proof(_user,_challenge,_claim,NULL); END $$;
CREATE FUNCTION public.recent_challenges() RETURNS TABLE (id uuid,amount integer,game_type text,status public.challenge_status,created_at timestamptz,creator_name text,opponent_name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT c.id,c.amount,c.game_type,c.status,c.created_at,p.display_name,o.display_name FROM public.challenges c JOIN public.profiles p ON p.id=c.creator_id LEFT JOIN public.profiles o ON o.id=c.opponent_id ORDER BY c.created_at DESC,c.id LIMIT 20 $$;
REVOKE ALL ON FUNCTION public.recent_challenges() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.recent_challenges() TO anon,authenticated,service_role;
CREATE FUNCTION public.public_contact() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT admin_whatsapp FROM public.app_settings WHERE id=true $$;
REVOKE ALL ON FUNCTION public.public_contact() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_contact() TO anon,authenticated,service_role;