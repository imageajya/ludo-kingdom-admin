CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
 AND (auth.role() = 'service_role' OR _user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'::public.app_role));
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated, service_role;
CREATE TABLE public.verified_payment_receipts (
 order_id text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES public.profiles(id),
 coins integer NOT NULL CHECK (coins > 0),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verified_payment_receipts_user_idx ON public.verified_payment_receipts(user_id);
ALTER TABLE public.verified_payment_receipts ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.verified_payment_receipts TO service_role;
CREATE FUNCTION public.credit_verified_payment(_order_id text, _user uuid, _coins integer, _utr text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inserted_order text;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not authorized'; END IF;
 IF _order_id IS NULL OR length(_order_id) NOT BETWEEN 1 AND 200 OR _coins IS NULL OR _coins <= 0 OR _coins > 50000 THEN RAISE EXCEPTION 'Invalid payment'; END IF;
 INSERT INTO public.verified_payment_receipts(order_id,user_id,coins) VALUES (_order_id,_user,_coins) ON CONFLICT (order_id) DO NOTHING RETURNING order_id INTO inserted_order;
 IF inserted_order IS NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.verified_payment_receipts WHERE order_id=_order_id AND user_id=_user AND coins=_coins) THEN RAISE EXCEPTION 'Payment mismatch'; END IF;
  RETURN false;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.coin_transactions WHERE user_id=_user AND reason='admin_adjustment' AND (note='Coin purchase via UPI (' || _order_id || ')' OR left(note,length('Coin purchase via UPI (' || _order_id || ', UTR: '))='Coin purchase via UPI (' || _order_id || ', UTR: ')) THEN
  PERFORM public.apply_coin_change(_user,_coins,'admin_adjustment',NULL,_user,'Coin purchase via UPI (' || _order_id || CASE WHEN nullif(_utr,'') IS NULL THEN '' ELSE ', UTR: ' || left(_utr,100) END || ')');
 END IF;
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.credit_verified_payment(text,uuid,integer,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_verified_payment(text,uuid,integer,text) TO service_role;