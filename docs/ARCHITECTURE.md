# Architecture

```
WordPress ──── stories, sections, pages ────► app
                                               │  learns on the phone
Supabase ◄──── account, saved, reading ────────┘
   │
   └─ news-notifier (every 5 min) ◄── new stories from WordPress
          └─► dispatch-notification ─► Expo ─► phone
```

No story is copied into Supabase. The database only knows story numbers.

## Content
`src/content/wordpress.ts` is the only file that talks to WordPress.
- **Lists are light.** They ask for headline, summary, section numbers and photo address: about 58 KB for 40 stories. Asking WordPress to embed the same details costs 6.8 MB.
- **A full story is fetched when it is opened.** The brief is the exception. It fetches the text of the next few cards, and their short text is the story's own opening sentences.
- **Photos.** Rows ask for the 300×200 copy and larger cards for the 768-pixel copy. If a copy is missing, the app uses the larger photo.
- **Offline.** The last good answer for each first page and each opened story is kept on the phone.
- **Article HTML** becomes a small set of native blocks. Scripts, forms and plugin furniture are dropped.

## TFN News Intelligence
`src/intelligence/engine.ts` is plain functions with no network, so it is easy to test.
1. **Topics.** A story's sections, tags and headline words become up to a few weighted topics. Different spellings share one key. Tags on nearly every story are ignored.
2. **Learning.** Opening, active reading time, depth, saving, sharing and "more" or "less like this" raise or lower a topic. Finishing counts more than opening, and leaving at once counts against. Interest halves every 14 days.
3. **Ranking.** Chosen interests, learned interests, freshness and what other readers open. The list is then mixed, so one topic cannot take over and some stories are deliberately new to the reader.
4. **Testing for new interests.** One story in six is about a subject the reader has shown no view on, or turned down more than a week ago. It is labelled, and the answer counts one and a half times.
5. **Control.** Readers can see why a story is shown, see and remove what was learned, switch learning off, and erase it.

It all runs on the phone. For signed-in readers with learning on, a copy goes to `reading_events` and `user_topic_affinity`, so a new phone starts warm.

### Brief
`src/intelligence/deck.ts` deals the cards. Swipe right or up for interested, left or down for not interested, and tap to read in full. A button skips a story without an answer.
- Each answer reorders the cards that follow. The card already showing underneath stays put.
- A card that was answered or skipped never comes back. TFN publishes one or two stories a day, so stories from the last seven days come first and then older ones, best match first.
- Answers use the existing `right_swipe` and `left_swipe` signals. Undo takes the last one back on the phone and in the account.

## Key points and summaries
`story-notes` drafts three points and a 60-word summary for each new story with Claude. A draft goes to `story_notes`, and only editors can see it. In the app, an editor opens You, then "Review key points", and approves drafts one at a time or all at once. Names and numbers that are not in the story are flagged and listed first. Until a draft is approved, a story shows no key points and the brief uses the story's own opening sentences.

## Following companies, investors and people
TFN tags stories with names. `src/content/names.ts` tells names from subjects by checking that the story always writes them with capitals. A followed name is stored as an interest with the key `name_...`, so it needs no new table. The feed and the notifier match it against headlines and tags.

## Notifications
| | Daily briefs | News alerts |
| --- | --- | --- |
| Made by | the phone | `news-notifier` on Supabase |
| Needs | permission only | sign-in, an Expo project, server switched on |
| Limit | two a day | what is left of the reader's choice (one a day, up to three, or only big news), three hours apart |
| Quiet | 10 pm to 8 am, phone's time | 10 pm to 8 am, India |

Copy is playful but never invents a fact, and an alert always contains the real headline.
Editors can file a story under a section or tag named `breaking` or `editors-pick` to raise it.

`topics.ts` and `deals.ts` must be the same in the app and the service. After changing either, run `npm run sync:edge`. A test fails if you forget.

## Data in Supabase
| Table | Holds | Who can read it |
| --- | --- | --- |
| `profiles`, `user_interests`, `saved_articles` | account and choices | owner |
| `user_content_signals`, `reading_events`, `user_topic_affinity` | reading | owner |
| `notifications`, `notification_preferences`, `push_devices` | delivery | owner |
| `user_radar_follows` | follows from an earlier version, unused by this app | owner |
| `news_alerts` | stories already handled | the service only |

`most_read` returns story numbers opened by at least five different people, and nothing about them.

## Design rules
`tests/design.test.ts` checks the second and third.
1. One clear headline per screen, then sections, then detail.
2. Spacing on an 8-point grid.
3. Four text sizes: 32, 22, 17 and 13.
4. Layered glass for what floats: the tab bar, cards and sheets.
5. Ambient light behind every screen, in light and dark.
