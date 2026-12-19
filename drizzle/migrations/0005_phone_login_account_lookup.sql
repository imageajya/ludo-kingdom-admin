CREATE FUNCTION public.phone_login_account(_email text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM auth.users WHERE email = lower(_email) LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.phone_login_account(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phone_login_account(text) TO service_role;
COMMENT ON FUNCTION public.phone_login_account(text) IS 'Server-only: finds the account that belongs to a phone-login identifier. Never callable from the browser.';
COMMENT ON TABLE public.blacksms_otp_challenges IS 'Server-only one-time phone codes for player login and admin SMS tests. No plaintext OTPs, phones, IPs, or provider responses.';