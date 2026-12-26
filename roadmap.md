# Roadmap

- [x] Click-to-view Telegram win screenshots with player names and actual upload times; no new image uploads to Cloud storage. Older photos show that their upload time was not recorded. Rule tests and desktop/mobile checks used synthetic proof data; real Telegram delivery remains unchecked.

- [x] Current selected security fixes: protected profile edits, blocked-admin access, proof-based match settlement, private payment encryption and completed-match referral rewards; five findings marked fixed and 52 relevant tests passed. Full suite has an unrelated game-list count failure (19 expected, 14 configured), left unchanged to preserve scope. Home navigation smoke check was incomplete because the existing welcome popup reappeared. Three selected changes (mandatory KYC, generic pre-OTP replies and restricted public match feed) await owner approval as listed below.

- [x] Selected security fixes: gateway-verified payment notifications with atomic duplicate-credit prevention, fixed destinations, admin-only callback logs, scoped roles and authenticated screenshot downloads; 41 relevant tests and running callback checks passed.
- [ ] Three selected security findings await owner approval: mandatory server-side KYC conflicts with the no-KYC rule, generic pre-OTP responses conflict with suspension notices, and restricting recent-match disclosure changes the requested public feed. Variable purchase amount is an intentional, validated feature and its selected finding was dismissed.

- [x] Sign-in, wallet with free coins, coin history
- [x] Create a 1v1 bet (min 50 coins, room code), accept a bet, report result
- [x] Admin panel: dashboard, players, bets and disputes, coin changes, settings

- [ ] Owner admin email/password login — waiting for Email sign-in to be enabled and the owner to set a password through their verified email; chosen account is manvishgpt@gmail.com
- [x] Separate /admin/login page with email/password, password reset, and admin permission checks; player login stays phone-only
- [x] Replace Google and email sign-in with phone registration (name + number) and SMS OTP login
- [ ] Player registration/login through the app's own backend BlackSMS OTP — built and rule-tested; waiting for the owner to try one real login with their own phone, since a real SMS login has not been run
- [x] BlackSMS protected send/verify endpoints and atomic challenge storage — tested 60-second cooldown, 5 sends/phone/hour, 20 sends/IP/hour, 5 guesses/code, expiry and single-use verification
- [ ] BlackSMS live delivery — waiting for the owner to configure the real API key, approved sender ID and route in admin settings and run a real-phone test
- [x] Admin BlackSMS settings — sender ID, route, and encrypted write-only API key; no saved key is returned to the browser; desktop and phone controls checked with a temporary admin

- [x] Reference-style compact home and challenge UI, with six game categories and 20 variants; Team game is list-only and matches stay 1v1
- [x] Select and persist game type during challenge creation; show it in lobby, details and admin lists; keep Team Ludo unavailable for matching

- [x] Screenshot-required wins, automatic win/loss payout, manual dispute/cancellation review
- [x] Recent challenges with public In progress status and private match evidence
- [x] Fair-play notices (50/25 free-coin warnings only, no automatic deductions) and admin-editable WhatsApp contact

- [ ] MXPay coin purchase at ₹1 = 1 coin for existing 1v1 bets — paid-coin use confirmed; waiting for written legal eligibility review or applicable approval. Minimum purchase amount and secure API key are not yet supplied. Provider status-check documentation confirmed; no payment flow enabled or real payment attempted.

- [x] Fix only the four selected broad-read security findings for profiles, settings, legacy games and seats; scoped access tests pass, player/admin screens checked with temporary fixtures, and selected findings resolved by the security re-scan.

- [x] Admin bulk cleanup of failed payment orders and cancelled challenges, preserving active records and wallet history; rule tests and temporary-admin confirmation screens checked

- [x] Admin player detail: profile, existing KYC and protected saved photo previews, paginated credit/debit and win/loss history, plus audited read-only View as Player preserving the admin session. 18 tests and populated temporary-admin desktop/mobile screen checks passed; real KYC photo delivery not exercised.

- [x] Corrected Deposit/Withdrawable wallet split: purchases no longer become withdrawable winnings; ledger-based calculation spends deposits first and restores bet refunds to their original wallets. Rule tests and a read-only check of the affected user's live ledger passed.
