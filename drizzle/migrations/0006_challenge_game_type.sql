ALTER TABLE public.challenges ADD COLUMN game_type text;
ALTER TABLE public.challenges ADD CONSTRAINT challenges_game_type_allowed CHECK (game_type IS NULL OR game_type = ANY (ARRAY['Classic Snake & Ladder','Classic Snake & Ladder Ulta','Re-Roll Snake & Ladder','Re-Roll Snake & Ladder Ulta','Classic Ludo Full','1 Goti Ludo Classic','2 Goti Ludo Classic','3 Goti Ludo Classic','Classic Ludo Full (No Auto)','Ludo Quick Game','1 Goti Ludo Ulta','2 Goti Ludo Ulta','3 Goti Ludo Ulta','Classic Ulta Ludo','Popular Ludo Full','1 Goti Ludo Popular','2 Goti Ludo Popular','3 Goti Ludo Popular','Popular Ulta Ludo']::text[]));
CREATE FUNCTION public.create_typed_challenge(_user uuid, _amount integer, _room_code text, _game_type text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE _id uuid;
BEGIN
 IF _game_type IS NULL OR NOT (_game_type = ANY (ARRAY['Classic Snake & Ladder','Classic Snake & Ladder Ulta','Re-Roll Snake & Ladder','Re-Roll Snake & Ladder Ulta','Classic Ludo Full','1 Goti Ludo Classic','2 Goti Ludo Classic','3 Goti Ludo Classic','Classic Ludo Full (No Auto)','Ludo Quick Game','1 Goti Ludo Ulta','2 Goti Ludo Ulta','3 Goti Ludo Ulta','Classic Ulta Ludo','Popular Ludo Full','1 Goti Ludo Popular','2 Goti Ludo Popular','3 Goti Ludo Popular','Popular Ulta Ludo']::text[])) THEN
 RAISE EXCEPTION 'Select an available 1v1 game type';
 END IF;
 _id := public.create_challenge(_user, _amount, _room_code);
 UPDATE public.challenges SET game_type = _game_type WHERE id = _id;
 RETURN _id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_typed_challenge(uuid, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_typed_challenge(uuid, integer, text, text) TO service_role;
COMMENT ON COLUMN public.challenges.game_type IS 'Selected external game variant; NULL for older unspecified challenges. Team game remains display-only.';