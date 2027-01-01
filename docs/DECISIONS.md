# Decisions

Newest first. Add an entry when a choice would be hard to guess from the code.

| Date | Decision | Why |
| --- | --- | --- |
| 2027-01-01 | Every swipe is an answer: right or up is interested, left or down is not | The product owner asked for either hand movement to work. Skip is a button, so it can't be mistaken for an answer. |
| 2027-01-01 | No story counts in Explore | TFN publishes one or two stories a day, so counts make the library look small. |
| 2026-12-31 | AI drafts key points, editors approve | The product owner's choice. Drafts are locked in the database, not only hidden in the app. |
| 2026-12-31 | "Approve all" sends the list on screen | A draft that arrives while an editor is reading is never approved unseen. |
| 2026-12-31 | Phone's own voice for Listen | Free, private and needs no account. How good it sounds depends on the phone. |
| 2026-12-31 | Collections live in the app code | No editor tool exists yet. Move them to the website when editors need to change them often. |
| 2026-12-31 | Home screen widget waits for a phone build | It is native code that can't be checked in a browser or in CI. |
| 2026-12-31 | Light lists, full story on open | Embedding made 40 stories weigh 6.8 MB. Section names now come from the cached section list. |
| 2026-12-31 | Learn on the phone, sync a copy | Works signed out and offline, reacts at once, and is easier to explain to readers than server profiling. |
| 2026-12-31 | Rules, not a trained model | There is no reading data to train on yet. Rules can be explained and tested. The events being saved allow a model later. |
| 2026-12-31 | Separate `news-notifier`, own scoring | `publish-notification` handles one reader per call and does not know learned interests. The deployed functions stay untouched. |
| 2026-12-31 | Alerts off until `NOTIFIER_ENABLED=true` | A mistaken deployment must not message real readers. |
| 2026-12-31 | Add migrations, never edit old ones | Old files may already be applied to the live project. |
| 2026-12-31 | App id `com.thefoundernation.app` | Permanent after the first store release. **Confirm it before then.** |
| 2026-12-31 | Site address in one file | The site is expected to move domain. |
| 2026-12-31 | Pin CI actions to commits | A tag can be moved to different code. |
