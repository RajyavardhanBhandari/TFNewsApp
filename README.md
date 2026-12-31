# TFN app

The Founder Nation on iPhone and Android: Indian startup news with a feed that learns what each reader cares about.
Stories come from the TFN WordPress site. Editors publish there as usual and the app follows.

## Run it

Needs Node 22.

```bash
npm ci
npm start          # then press w for web, a for Android, i for iPhone simulator
npm run check      # types and tests
```

To put it on a real phone, see [Try it on a phone](docs/RUNBOOK.md#try-it-on-a-phone).

## Where things are

| Folder | What it holds |
| --- | --- |
| `app/` | Screens. The file path is the route. |
| `src/content/` | Reading WordPress, and turning article HTML into native text |
| `src/intelligence/` | TFN News Intelligence: topics, learning, ranking |
| `src/notifications/` | Daily briefs and their wording |
| `src/ui/`, `src/theme.tsx` | Design system |
| `src/user/`, `src/library/` | Account, preferences, saved stories |
| `supabase/` | Database migrations, server functions and their tests |

## Documents

- [Plan](docs/PLAN.md): what was kept, changed and removed, and what is left
- [Architecture](docs/ARCHITECTURE.md): how it works, including the intelligence layer and design rules
- [Runbook](docs/RUNBOOK.md): phone builds, going live, notifications, moving domain, rollback
- [Decisions](docs/DECISIONS.md): why it is built this way
- [Security](SECURITY.md) and [Changelog](CHANGELOG.md)
- [History](docs/history): handoff notes from the earlier phases
