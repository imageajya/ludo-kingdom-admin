CREATE TABLE public.blacksms_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id = true),
 sender_id text NOT NULL DEFAULT '',
 route integer NOT NULL DEFAULT 1 CHECK (route BETWEEN 1 AND 9),
 api_key_ciphertext text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.blacksms_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.blacksms_settings TO service_role;
ALTER TABLE public.blacksms_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.blacksms_settings(id) VALUES (true);
COMMENT ON TABLE public.blacksms_settings IS 'Private SMS provider configuration; AES-GCM-encrypted credentials never returned by admin read endpoints.';