CREATE TABLE public.blacksms_otp_challenges (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL,
 phone_digest text NOT NULL CHECK (phone_digest ~ '^[a-f0-9]{64}$'),
 ip_digest text NOT NULL CHECK (ip_digest ~ '^[a-f0-9]{64}$'),
 code_digest text NOT NULL CHECK (code_digest ~ '^[a-f0-9]{64}$'),
 delivery text NOT NULL DEFAULT 'pending' CHECK (delivery IN ('pending','sent','failed')),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now() + interval '5 minutes'),
 consumed_at timestamptz
);
REVOKE ALL ON public.blacksms_otp_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.blacksms_otp_challenges TO service_role;
ALTER TABLE public.blacksms_otp_challenges ENABLE ROW LEVEL SECURITY;
CREATE INDEX blacksms_otp_phone_time_idx ON public.blacksms_otp_challenges(phone_digest, created_at DESC);
CREATE INDEX blacksms_otp_ip_time_idx ON public.blacksms_otp_challenges(ip_digest, created_at DESC);
CREATE INDEX blacksms_otp_owner_phone_idx ON public.blacksms_otp_challenges(owner_id, phone_digest);
CREATE INDEX blacksms_otp_expiry_idx ON public.blacksms_otp_challenges(expires_at);

CREATE FUNCTION public.blacksms_reserve_otp(_id uuid, _owner uuid, _phone text, _ip text, _digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _last timestamptz; _retry integer;
BEGIN
 IF _id IS NULL OR _owner IS NULL OR _phone IS NULL OR _ip IS NULL OR _digest IS NULL
 OR _phone !~ '^[a-f0-9]{64}$' OR _ip !~ '^[a-f0-9]{64}$' OR _digest !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'Invalid OTP reservation';
 END IF;
 -- Serializes the short reservation transaction across workers, including first sends.
 PERFORM pg_advisory_xact_lock(918273645);
 SELECT max(created_at) INTO _last FROM public.blacksms_otp_challenges WHERE phone_digest = _phone;
 IF _last IS NOT NULL AND _last > now() - interval '60 seconds' THEN
  RETURN jsonb_build_object('ok', false, 'retryAfter', greatest(1, ceil(extract(epoch FROM _last + interval '60 seconds' - now()))::integer));
 END IF;
 IF (SELECT count(*) FROM public.blacksms_otp_challenges WHERE phone_digest = _phone AND created_at > now() - interval '1 hour') >= 5 THEN
  SELECT greatest(1, ceil(extract(epoch FROM min(created_at) + interval '1 hour' - now()))::integer) INTO _retry FROM public.blacksms_otp_challenges WHERE phone_digest = _phone AND created_at > now() - interval '1 hour';
  RETURN jsonb_build_object('ok', false, 'retryAfter', _retry);
 END IF;
 IF (SELECT count(*) FROM public.blacksms_otp_challenges WHERE ip_digest = _ip AND created_at > now() - interval '1 hour') >= 20 THEN
  SELECT greatest(1, ceil(extract(epoch FROM min(created_at) + interval '1 hour' - now()))::integer) INTO _retry FROM public.blacksms_otp_challenges WHERE ip_digest = _ip AND created_at > now() - interval '1 hour';
  RETURN jsonb_build_object('ok', false, 'retryAfter', _retry);
 END IF;
 UPDATE public.blacksms_otp_challenges SET consumed_at = now()
 WHERE owner_id = _owner AND phone_digest = _phone AND consumed_at IS NULL;
 INSERT INTO public.blacksms_otp_challenges(id, owner_id, phone_digest, ip_digest, code_digest)
 VALUES (_id, _owner, _phone, _ip, _digest);
 RETURN jsonb_build_object('ok', true, 'expiresIn', 300);
END; $$;

CREATE FUNCTION public.blacksms_finish_delivery(_id uuid, _owner uuid, _sent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.blacksms_otp_challenges SET delivery = CASE WHEN _sent THEN 'sent' ELSE 'failed' END
 WHERE id = _id AND owner_id = _owner AND delivery = 'pending' AND consumed_at IS NULL AND expires_at > now();
 RETURN FOUND;
END; $$;

CREATE FUNCTION public.blacksms_verify_otp(_id uuid, _owner uuid, _phone text, _digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _row public.blacksms_otp_challenges;
BEGIN
 SELECT * INTO _row FROM public.blacksms_otp_challenges
 WHERE id = _id AND owner_id = _owner AND phone_digest = _phone FOR UPDATE;
 IF NOT FOUND OR _row.delivery <> 'sent' OR _row.consumed_at IS NOT NULL OR _row.expires_at <= now() OR _row.attempts >= 5 THEN
  RETURN jsonb_build_object('verified', false);
 END IF;
 -- The handler supplies a keyed digest, never the plaintext code.
 UPDATE public.blacksms_otp_challenges SET attempts = attempts + 1,
 consumed_at = CASE WHEN code_digest = _digest THEN now() ELSE consumed_at END WHERE id = _id;
 RETURN jsonb_build_object('verified', _row.code_digest = _digest);
END; $$;

REVOKE ALL ON FUNCTION public.blacksms_reserve_otp(uuid,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.blacksms_finish_delivery(uuid,uuid,boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.blacksms_verify_otp(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.blacksms_reserve_otp(uuid,uuid,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.blacksms_finish_delivery(uuid,uuid,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.blacksms_verify_otp(uuid,uuid,text,text) TO service_role;
COMMENT ON TABLE public.blacksms_otp_challenges IS 'Server-only phone verification; never an auth session. No plaintext OTPs, phones, IPs, or provider responses.';