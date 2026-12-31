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
