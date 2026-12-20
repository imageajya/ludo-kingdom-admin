CREATE OR REPLACE FUNCTION public.admin_search_players(_search text DEFAULT '', _page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  term text := left(trim(coalesce(_search, '')), 100);
  digits text;
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF term ~ '^[+0-9 ()-]+$' THEN digits := regexp_replace(term, '[^0-9]', '', 'g'); END IF;
  WITH matched AS (
    SELECT p.id, p.display_name, p.games_played, p.games_won, p.is_blocked, p.created_at,
           coalesce(u.phone, '') AS phone, jsonb_build_object('coins', coalesce(w.coins, 0)) AS wallets
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.wallets w ON w.user_id = p.id
    WHERE term = '' OR position(lower(term) IN lower(p.display_name)) > 0
       OR (coalesce(digits, '') <> '' AND position(digits IN regexp_replace(coalesce(u.phone, ''), '[^0-9]', '', 'g')) > 0)
  ), page_rows AS (
    SELECT * FROM matched ORDER BY created_at DESC, id
    LIMIT 20 OFFSET ((greatest(1, coalesce(_page, 1))::bigint - 1) * 20)
  )
  SELECT jsonb_build_object(
    'rows', coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC, r.id) FROM page_rows r), '[]'::jsonb),
    'total', (SELECT count(*) FROM matched),
    'adminIds', coalesce((SELECT jsonb_agg(user_id) FROM public.user_roles WHERE role = 'admin'), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_search_players(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_players(text, integer) TO authenticated;
COMMENT ON FUNCTION public.admin_search_players(text, integer) IS 'Admin-only paginated name/mobile search; phone data never exposed through public profiles.';