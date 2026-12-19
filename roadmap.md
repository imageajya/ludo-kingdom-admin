# Roadmap

- [x] Sign-in, wallet with free coins, coin history
- [x] Create a 1v1 bet (min 50 coins, room code), accept a bet, report result
- [x] Admin panel: dashboard, players, bets and disputes, coin changes, settings

- [ ] Owner admin access — waiting for the owner to identify and verify their phone-login account; the previously chosen Google email was manvishgpt@gmail.com
- [x] Replace Google and email sign-in with phone registration (name + number) and SMS OTP login
- [ ] End-to-end BlackSMS registration/login — waiting for a supported way to turn verified phone ownership into an app authentication session; current BlackSMS endpoints intentionally require an existing session and do not replace login
- [x] BlackSMS protected send/verify endpoints and atomic challenge storage — tested 60-second cooldown, 5 sends/phone/hour, 20 sends/IP/hour, 5 guesses/code, expiry and single-use verification
- [ ] BlackSMS live delivery — waiting for the owner to configure the real API key, approved sender ID and route in admin settings and run a real-phone test
- [x] Admin BlackSMS settings — sender ID, route, and encrypted write-only API key; no saved key is returned to the browser; desktop and phone controls checked with a temporary admin
