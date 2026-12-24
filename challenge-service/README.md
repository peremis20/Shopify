# Peremis 10 Day Reset service

Ten questions, sign up, email confirmation, daily check ins and invites.

- `index.mjs`, `plan.mjs`: the Neon Function `challenge` (project "Peremis Newsletter", main branch), with its own database `challenge`.
- `schema.sql`: database tables.
- `theme/challenge-app.liquid`: copy of the theme section used by `/pages/challenge-start` and `/pages/my-challenge`. The theme holds the live version.
- `npm test`: runs everything against a local database and a fake email server.

Deploy: bundle with esbuild, upload as `peremis-challenge-app-<hash>.txt` to Shopify Files, and deploy a small loader that checks the file's SHA 256 before running it. Do not delete that file in Shopify.

Secrets live only in the Neon Function: `CHALLENGE_DB_URL`, `RESEND_API_KEY`. Without the email key, sign ups answer "not open yet".

Opening the challenge: turn on "Challenge is open" in the theme editor on the challenge page.

The $50 credit is never paid automatically. Five finished friends add a row with status `pending` to `credits`.
