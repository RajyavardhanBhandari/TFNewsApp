# Decisions

Newest first. Add an entry when a choice would be hard to guess from the code.

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-31 | Light lists, full story on open | Embedding made 40 stories weigh 6.8 MB. Section names now come from the cached section list. |
| 2026-12-31 | Learn on the phone, sync a copy | Works signed out and offline, reacts at once, and is easier to explain to readers than server profiling. |
| 2026-12-31 | Rules, not a trained model | There is no reading data to train on yet. Rules can be explained and tested. The events being saved allow a model later. |
| 2026-12-31 | Separate `news-notifier`, own scoring | `publish-notification` handles one reader per call and does not know learned interests. The deployed functions stay untouched. |
| 2026-12-31 | Alerts off until `NOTIFIER_ENABLED=true` | A mistaken deployment must not message real readers. |
| 2026-12-31 | Add migrations, never edit old ones | Old files may already be applied to the live project. |
| 2026-12-31 | App id `com.thefoundernation.app` | Permanent after the first store release. **Confirm it before then.** |
| 2026-12-31 | Site address in one file | The site is expected to move domain. |
| 2026-12-31 | Pin CI actions to commits | A tag can be moved to different code. |
