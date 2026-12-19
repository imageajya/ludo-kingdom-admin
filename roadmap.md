# Roadmap

- [x] Sign-in, wallet with free coins, coin history
- [x] Create a 1v1 bet (min 50 coins, room code), accept a bet, report result
- [x] Admin panel: dashboard, players, bets and disputes, coin changes, settings

- [ ] Owner admin access — waiting for the owner to identify and verify their phone-login account; the previously chosen Google email was manvishgpt@gmail.com
- [x] Replace Google and email sign-in with phone registration (name + number) and SMS OTP login
- [ ] Real SMS delivery and end-to-end phone sign-in — owner must enable Phone sign-in and configure an active SMS provider in Lovable Cloud; live SMS verification remains pending
- [ ] BlackSMS protected send/verify endpoints and atomic challenge storage — implement approved limits: 60-second cooldown, 5 sends/phone/hour, 20 sends/IP/hour, 5 guesses/code
- [ ] BlackSMS live delivery — waiting for the API key and approved sender ID; OTP verification alone must not be reported as a Cloud login session
