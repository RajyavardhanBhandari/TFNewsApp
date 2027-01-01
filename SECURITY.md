# Security

**Report a problem** privately through this repository's Security tab, not in a public issue.

## What protects readers
- **Access:** row level security is on for every table, and each reader can reach only their own rows. CI applies every migration to an empty database and tries to break this.
- **Sign-in:** PKCE, so a stolen link is useless without the phone that asked for it.
- **Stories:** article HTML is turned into plain native text. Scripts never run.
- **AI drafts:** the database shows drafts to editors only. The app cannot make anyone an editor. The model is told to treat a story as material, not instructions, and a person approves every draft.
- **Service calls:** `news-notifier` checks its own secret, and sends nothing unless it is switched on.
- **Deleting an account** removes its rows in every table.

## Keys
| Key | Where it belongs |
| --- | --- |
| Supabase publishable key | In the app. It is public by design. |
| Supabase service role key, `NOTIFIER_SECRET`, `NOTES_SECRET`, `ANTHROPIC_API_KEY`, `EXPO_ACCESS_TOKEN` | Supabase function secrets only |
| Apple, Google and Firebase credentials | Expo and the provider only |

This repository is public. If a secret is ever committed, replace the secret first, then clean up. Deleting the commit is not enough.

## Checks on every pull request
Types, tests, all three app bundles, database access rules, the notification service, secrets in every commit, known package problems and code scanning.

## Known and accepted
- `react-native-svg` pulls in `css-select` with reported slow-parsing problems. The app never gives it outside CSS or SVG.
- Expo's build tools pull in `minimatch`. It is not part of the app readers install.
- The sign-in session is kept in the app's private storage, not the system keychain.

Neither package has a compatible fix yet. CI fails only on critical problems and prints the rest.

## Recommended settings
Protect `main`: require a pull request and the CI checks. Turn on Dependabot security updates.
