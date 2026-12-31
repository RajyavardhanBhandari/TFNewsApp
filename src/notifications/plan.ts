import type { Article } from '../content/types';
import { briefMessage, unfinishedMessage, type Message } from './copy';

export type Planned = Message & { id: string; at: number; url: string };

export type PlanInput = {
  now: number;
  prefs: { enabled: boolean; morning: boolean; evening: boolean; unfinished: boolean };
  topics: string[];
  /** The hours this reader usually reads, when known. */
  morningHour?: number;
  eveningHour?: number;
  unfinished?: { article: Article; depth: number; at: number };
};

const HOUR = 3_600_000;
/** Nothing is sent between 10 pm and 8 am, and never more than two in a day. */
export const QUIET_FROM = 22;
export const QUIET_TO = 8;
const DAYS_AHEAD = 5;

function at(now: number, days: number, hour: number, minute: number): number {
  const date = new Date(now);
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

const within = (hour: number | undefined, low: number, high: number, fallback: number) =>
  (hour === undefined ? fallback : Math.min(high, Math.max(low, hour)));

/** The full schedule, rebuilt each time the app is used, so it always reflects current habits. */
export function planNotifications({ now, prefs, topics, morningHour, eveningHour, unfinished }: PlanInput): Planned[] {
  if (!prefs.enabled) return [];
  const planned: Planned[] = [];
  const morning = within(morningHour, QUIET_TO, 11, 8);
  const evening = within(eveningHour, 17, 21, 19);

  let nudge: Planned | undefined;
  if (prefs.unfinished && unfinished && unfinished.depth >= 0.15 && unfinished.depth < 0.85 && now - unfinished.at < 24 * HOUR) {
    const time = now + 4 * HOUR;
    const hour = new Date(time).getHours();
    if (hour >= QUIET_TO && hour < QUIET_FROM) {
      nudge = { id: 'tfn-unfinished', at: time, url: `/article/${unfinished.article.id}`, ...unfinishedMessage(unfinished.article.title, unfinished.depth) };
      planned.push(nudge);
    }
  }
  for (let day = 0; day < DAYS_AHEAD; day += 1) {
    for (const slot of ['morning', 'evening'] as const) {
      if (!prefs[slot]) continue;
      const time = at(now, day, slot === 'morning' ? morning : evening, slot === 'morning' ? 30 : 0);
      // They are here right now, so the next hour does not need a reminder. The nudge replaces a brief close to it.
      if (time < now + HOUR || (nudge && Math.abs(time - nudge.at) < 3 * HOUR)) continue;
      const topic = topics.length ? topics[(day * 2 + (slot === 'evening' ? 1 : 0)) % topics.length] : undefined;
      planned.push({ id: `tfn-${slot}-${day}`, at: time, url: slot === 'morning' ? '/quick' : '/home', ...briefMessage(slot, new Date(time), topic) });
    }
  }
  return planned.sort((a, b) => a.at - b.at);
}
