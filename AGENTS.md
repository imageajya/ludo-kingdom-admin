<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Architecture
- Use TanStack Start with Lovable Cloud; keep protected player and admin pages under the client-gated `_authenticated` layout because Cloud sessions live in the browser.
- The website matches two players for external Ludo matches; the Ludo board is decorative, never an on-site game.
- All bet and coin changes run atomically in server-only PostgreSQL functions; authenticated server handlers supply the verified caller, so clients cannot set winners, debit wallets or grant roles directly.
- Admin handlers verify the caller's protected `user_roles` role before privileged work; no hardcoded credentials or client-side access flags.
- BlackSMS OTP helpers stay server-only and provider responses must not be logged because they may echo sensitive data. Player sign-in is the app's own backend OTP flow, not Cloud phone login: a session token is issued only in `phone-login.server.ts`, after that phone's single-use code is verified, because the owner requires BlackSMS, which Cloud Auth cannot call.
- BlackSMS credentials configured by admins use AES-GCM encryption with an app-only secret; admin reads return configured status, never stored ciphertext or plaintext.

- Admin View as Player is an audited, permission-checked read-only report under the admin session, never an impersonated player token; this prevents financial or match actions being attributed to a player.
