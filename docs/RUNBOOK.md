# Runbook

## Try it on a phone

### Quick look, no accounts
1. On a computer: `npm ci`, then `npm start`.
2. Install **Expo Go** on the phone and join the same Wi-Fi.
3. Scan the code shown on the computer.

Expo Go is a general viewer, so Google sign-in and news alerts are not reliable in it. It must also support this project's Expo version (SDK 58).

### A real Android app
Needs a free Expo account.
```bash
npx eas-cli@latest login
npx eas-cli@latest init            # adds the project id to app.json. Commit it.
npx eas-cli@latest build --profile preview --platform android
```
Open the link it gives on the phone and install. For iPhone, use `--platform ios`. That needs a paid Apple Developer account.

### What to try
First run, choosing topics, reading a story to the end, "less like this", saving, search, airplane mode, dark mode, large text, and turning notifications on. Signing in needs the database changes first.

## Apply the database changes
**This changes the live project.** Take a backup first (Supabase, Database, Backups).
```bash
npx supabase@latest link --project-ref jxavpdoijxicagrnywrd
npx supabase@latest migration list            # compare with supabase/migrations
npx supabase@latest db push --include-all --dry-run
npx supabase@latest db push --include-all
```
`--include-all` is needed because `20260912080000` repairs an older gap. If the list shows older files as not applied although their tables exist, stop and mark them with `migration repair` first.
Then create a test account and check that it gets a row in `profiles`.

In Supabase, Authentication, URL Configuration, allow `tfn://auth/callback`. For Google and Apple, switch on the providers there.

**Undo:** the new tables can be dropped without affecting the older ones: `news_alerts`, `user_topic_affinity`, `reading_events`, and the functions `most_read` and `push_readers`. The app works without them.

## Turn on news alerts
1. In Expo, add push credentials for Android (Firebase) and iPhone (Apple).
2. Create a long random value. Save it as the function secret `NOTIFIER_SECRET`, and in Vault as `notifier_secret`. Save the project address in Vault as `project_url`.
   ```bash
   npx supabase@latest secrets set NOTIFIER_SECRET=...
   npx supabase@latest functions deploy news-notifier
   ```
3. Dry run between 8 am and 10 pm India time. It writes and sends nothing:
   ```bash
   curl -X POST https://jxavpdoijxicagrnywrd.supabase.co/functions/v1/news-notifier -H "x-notifier-secret: ..." -d '{"dry_run":true}'
   ```
4. **This starts messaging real readers.** Set `NOTIFIER_ENABLED=true`, then enable `pg_cron` and `pg_net` and run:
   ```sql
   select cron.schedule('news-notifier', '*/5 * * * *', $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/news-notifier',
       headers := jsonb_build_object('Content-Type', 'application/json',
         'x-notifier-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notifier_secret')),
       body := '{}'::jsonb)
   $$);
   select cron.schedule('tidy-reading', '15 21 * * *', $$
     delete from public.reading_events where created_at < now() - interval '90 days';
     delete from public.news_alerts where handled_at < now() - interval '90 days';
   $$);
   ```

### Turn on AI key points
This spends money on your Anthropic account for each new story, and needs a yes from the owner first.
1. Apply the migrations. Make each editor an editor: `insert into public.editors (user_id) select id from auth.users where email = '...';`
2. Save the function secrets `NOTES_SECRET` (long and random), `ANTHROPIC_API_KEY` and `NOTES_ENABLED=true`, then run `npx supabase@latest functions deploy story-notes`.
3. Schedule it once an hour, in the same way as `news-notifier`, with the header `x-notes-secret`.
4. To stop, set `NOTES_ENABLED=false`. Approved notes stay visible.

**Stop at once:** set `NOTIFIER_ENABLED=false`, or run `select cron.unschedule('news-notifier');`.

## Move the website to a new domain
1. Change the default address in `src/config.ts`. Keep `thefoundernation.com` in `SITE_HOSTS` so old links still open in the app.
2. Set the `TFN_SITE_URL` secret for `news-notifier`.
3. Release a new version **before** the old domain stops answering. Phones with the old version still use the old address.

## Release
1. CI is green on `main`, and the changelog is updated.
2. `npx eas-cli@latest build --profile production --platform all`, then `eas submit`.
3. Tag the commit, such as `v1.0.0`.

**Undo:** revert the commit on `main` and release again. Stores do not take back an installed version.

## Check the database rules locally
With any empty Postgres running: `PGHOST=localhost PGUSER=postgres npm run test:db`. It creates and deletes its own database. Never point it at the live project.
