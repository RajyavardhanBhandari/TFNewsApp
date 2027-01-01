# Plan

## Goal
Present TFN's journalism as a proper news app: quick updates, notifications people like, an account with interests, and a feed that learns.

## What was in the repository
`main` held only an early foundation. Phases 3 to 14 sat on unmerged branches (pull requests 18, 19 and 20). They contained useful database work and a full but uneven app.

| | Decision |
| --- | --- |
| **Kept** | WordPress as the only place stories live. Supabase for accounts. Existing tables and the three deployed functions. The five tabs. The phase notes. |
| **Rebuilt** | All screens, the content layer, sign-in, saved stories, recommendations and phone notifications. |
| **Added** | News Intelligence, daily briefs, the news alert service, offline reading, the design system, tests and security checks. |
| **Removed** | Profile photo upload and phone number sign-in. Neither helped a reader get news. The database still supports photos. |

## Done
See the [changelog](../CHANGELOG.md).

## Left before release
1. Apply the database changes ([runbook](RUNBOOK.md#apply-the-database-changes)).
2. Try the app on a real iPhone and a real Android phone.
3. Set up Expo, Apple and Google accounts, then push notifications.
4. Turn on the news alert service, starting with a dry run.
5. On the website: give About, Careers and Terms readable text, and save photos as WebP.

## Later
- Close push tokens that Expo reports as gone. `dispatch-notification` keeps trying them today.
- Read Expo's delivery receipts, not only its first answer.
- Company and founder profiles, once the website has structured data for them.

### Reader insights for writers
Not started. Requested by the product owner on 1 January 2027, to help decide which stories to write next.

**What it should answer**
- Which stories do readers spend the most time on, and which do they finish?
- Which topics are read more, and which are growing?
- What are readers interested in, and what do they turn down?
- What do readers search for that TFN has not covered?

**What to record**
- Already built, for signed-in readers, in `reading_events` and `user_topic_affinity`: time spent, how far they read, opens, saves, shares, interested and not interested, with the topics of each story. Followed topics are in `user_interests`. Nothing is saved on the server until the database changes are applied.
- Still missing: readers who are not signed in, and searches.

**What to build:** an editors-only "What readers want" screen, next to "Review key points". It shows totals, never what one named person read. It can run on the existing Supabase database, so it needs no PostHog account.

**Rules**
- "Learn from my reading" stays the off switch. When it is off, nothing is recorded, and "Start over" still erases what was saved.
- Before it goes live, tell readers in the app and in the privacy policy what is recorded, why, how long it is kept, and how to turn it off. The app currently says reading stays on the device unless the reader signs in, so that text must change before signed-out readers are included.
- The runbook deletes reading events after 90 days. Keep monthly totals if longer trends are needed.
