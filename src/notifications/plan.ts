import type { Article } from '../content/types';
import { briefMessage, unfinishedMessage, type Message } from './copy';

export type Planned = Message & { id: string; at: number; url: string };

/** How much a reader wants in total, from the phone and from TFN's server together. */
export type Pace = 'one' | 'three' | 'big';
type Prefs = { enabled: boolean; morning: boolean; evening: boolean; unfinished: boolean; pace: Pace };

export type PlanInput = {
  now: number;
  prefs: Prefs;
  /** Unread stories worth naming, best first. */
  stories: { id: number; title: string; publishedAt: string }[];
  /** The hours this reader usually reads, when known. */
  morningHour?: number;
  eveningHour?: number;
  unfinished?: { article: Article; depth: number; at: number };
  /** When the last reminder for an unfinished story was due. */
  nudgedAt?: number;
};

const HOUR = 3_600_000;
/** Nothing is sent between 10 pm and 8 am. */
export const QUIET_FROM = 22;
export const QUIET_TO = 8;
const DAYS_AHEAD = 5;
/** A story older than this by the time a brief is due is no longer news. */
const NEWS_MS = 36 * HOUR;

/**
 * What the server may still send in a day, so both together keep the promise.
 * The phone sends at most a morning brief, and either an evening brief or one reminder.
 */
export function serverLimit({ enabled, morning, evening, unfinished, pace }: Prefs): number {
  if (!enabled) return 0;
  if (pace === 'big') return 3;
  const phone = Number(morning) + Number(evening || unfinished);
  return Math.max(0, (pace === 'one' ? 1 : 3) - phone);
}

function at(now: number, days: number, hour: number, minute: number): number {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

const within = (hour: number | undefined, low: number, high: number, fallback: number) =>
  (hour === undefined ? fallback : Math.min(high, Math.max(low, hour)));

/** The full schedule, rebuilt each time the app is used, so it always reflects current habits. */
export function planNotifications({ now, prefs, stories, morningHour, eveningHour, unfinished, nudgedAt }: PlanInput): Planned[] {
  if (!prefs.enabled || prefs.pace === 'big') return [];
  const planned: Planned[] = [];
  const morning = within(morningHour, QUIET_TO, 11, 8);
  const evening = within(eveningHour, 17, 21, 19);
  const one = prefs.pace === 'one';
  const nudgedToday = nudgedAt !== undefined && nudgedAt <= now && new Date(nudgedAt).toDateString() === new Date(now).toDateString();

  let nudge: Planned | undefined;
  const wantsNudge = prefs.unfinished && !nudgedToday && !(one && (prefs.morning || prefs.evening));
  if (wantsNudge && unfinished && unfinished.depth >= 0.15 && unfinished.depth < 0.85 && now - unfinished.at < 24 * HOUR) {
    const time = now + 4 * HOUR;
    const date = new Date(time);
    // Before this evening's brief, and it takes that brief's place.
    if (date.getHours() >= 12 && date.getHours() < QUIET_FROM && date.toDateString() === new Date(now).toDateString()) {
      nudge = { id: 'tfn-unfinished', at: time, url: `/article/${unfinished.article.id}`, ...unfinishedMessage(unfinished.article.title, unfinished.depth) };
      planned.push(nudge);
    }
  }
  const left = [...stories].filter((story) => story.id !== unfinished?.article.id);
  for (let day = 0; day < DAYS_AHEAD; day += 1) {
    for (const slot of ['morning', 'evening'] as const) {
      if (!prefs[slot] || (one && slot === 'evening' && prefs.morning)) continue;
      if (slot === 'evening' && day === 0 && (nudge || nudgedToday)) continue;
      const time = at(now, day, slot === 'morning' ? morning : evening, slot === 'morning' ? 30 : 0);
      // They are here right now, so the next hour does not need a reminder.
      if (time < now + HOUR) continue;
      const index = left.findIndex((story) => time - new Date(story.publishedAt).getTime() < NEWS_MS);
      const [story] = index >= 0 ? left.splice(index, 1) : [];
      planned.push({ id: `tfn-${slot}-${day}`, at: time, url: story ? `/article/${story.id}` : '/brief', ...briefMessage(slot, new Date(time), story) });
    }
  }
  return planned.sort((a, b) => a.at - b.at);
}
