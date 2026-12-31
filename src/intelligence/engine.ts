import type { Article } from '../content/types';
import { canonical, mentions, topicLabel, topicsOf } from './topics';

/**
 * TFN News Intelligence: the learning and ranking core.
 * Pure functions over plain data, so every rule here can be tested and explained.
 */

export type Affinity = { score: number; at: number; ms: number; label: string };

export type Brain = {
  version: 1;
  topics: Record<string, Affinity>;
  /** Times a story went past in a feed without being opened. */
  seen: Record<string, { n: number; at: number }>;
  opened: Record<string, number>;
  hidden: Record<string, number>;
  /** Reading milliseconds per local day (YYYY-MM-DD) and stories finished that day. */
  days: Record<string, { ms: number; stories: number }>;
  /** Reading milliseconds by local hour, for well timed notifications. */
  hours: number[];
  signals: number;
};

export type Signal =
  | { type: 'impression'; article: Article; ms: number }
  | { type: 'open'; article: Article }
  | { type: 'read'; article: Article; ms: number; depth: number; expectedMs: number }
  | { type: 'save' | 'unsave' | 'share'; article: Article }
  /** An answer about a story. `test` marks one shown to find out whether a new subject interests the reader. */
  | { type: 'more' | 'less'; article: Article; test?: boolean };

const DAY = 86_400_000;
const SAME_VISIT = 30 * 60_000;
export const HALF_LIFE_DAYS = 14;
const MAX_REMEMBERED = 600;

export function emptyBrain(): Brain {
  return { version: 1, topics: {}, seen: {}, opened: {}, hidden: {}, days: {}, hours: Array(24).fill(0), signals: 0 };
}

export function currentScore(affinity: Affinity | undefined, now: number): number {
  if (!affinity) return 0;
  return affinity.score * 0.5 ** (Math.max(0, now - affinity.at) / (HALF_LIFE_DAYS * DAY));
}

/** 0 to 1: how much of the story the reader really took in. */
export function readQuality(ms: number, depth: number, expectedMs: number): number {
  const time = Math.min(1, ms / Math.max(8_000, expectedMs * 0.7));
  return Math.min(1, time * 0.65 + Math.min(1, depth) * 0.35 * Math.min(1, time * 2.5));
}

function strength(signal: Signal): number {
  switch (signal.type) {
    // Slowing down on a card is a weak hint, and reading a brief card a slightly better one.
    // Past 40 seconds the phone was probably just put down.
    case 'impression': return signal.ms < 3_500 ? 0 : signal.ms >= 9_000 && signal.ms < 40_000 ? 0.5 : 0.15;
    case 'open': return 0.6;
    case 'read': {
      if (signal.ms < 5_000) return -0.7;
      return 3 * readQuality(signal.ms, signal.depth, signal.expectedMs);
    }
    case 'save': return 2;
    case 'unsave': return -2;
    case 'share': return 2.5;
    // An answer about a test story is what the test was for, so it counts for more.
    case 'more': return signal.test ? 4.5 : 3;
    case 'less': return signal.test ? -4.5 : -3;
  }
}

export function localDay(time: number): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function learn(brain: Brain, signal: Signal, now: number): Brain {
  const { article } = signal;
  const id = String(article.id);
  const next: Brain = { ...brain };
  let amount = strength(signal);

  if (signal.type === 'impression') {
    const last = brain.seen[id];
    // Switching tabs or scrolling back and forth is one visit, not several.
    const again = !last || now - last.at > SAME_VISIT;
    const n = (last?.n ?? 0) + (again ? 1 : 0);
    next.seen = trim({ ...brain.seen, [id]: { n, at: now } }, (item) => item.at);
    // Passed over three times and never opened: the subject is a little less interesting.
    if (again && n === 3 && !brain.opened[id]) amount -= 0.4;
  }
  if (signal.type === 'open') next.opened = trim({ ...brain.opened, [id]: now }, (at) => at);
  if (signal.type === 'less') next.hidden = trim({ ...brain.hidden, [id]: now }, (at) => at);
  if (signal.type === 'more' && brain.hidden[id]) {
    const { [id]: _removed, ...hidden } = brain.hidden;
    next.hidden = hidden;
  }

  const ms = signal.type === 'read' ? signal.ms : 0;
  if (ms) {
    const day = localDay(now);
    const today = brain.days[day] ?? { ms: 0, stories: 0 };
    const finished = ms >= 5_000 && readQuality(ms, (signal as { depth: number }).depth, (signal as { expectedMs: number }).expectedMs) >= 0.5;
    next.days = keepDays({ ...brain.days, [day]: { ms: today.ms + ms, stories: today.stories + (finished ? 1 : 0) } }, now);
    next.hours = brain.hours.map((value, hour) => value * 0.995 + (hour === new Date(now).getHours() ? ms : 0));
  }

  if (amount || ms) {
    next.topics = { ...brain.topics };
    for (const topic of topicsOf(article)) {
      const current = brain.topics[topic.key];
      next.topics[topic.key] = {
        label: topic.label,
        at: now,
        ms: (current?.ms ?? 0) + ms * topic.weight,
        score: clamp(currentScore(current, now) + amount * Math.sqrt(topic.weight), -6, 14),
      };
    }
  }
  if (amount) next.signals = brain.signals + 1;
  return next;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function trim<T>(record: Record<string, T>, time: (item: T) => number): Record<string, T> {
  const entries = Object.entries(record);
  if (entries.length <= MAX_REMEMBERED) return record;
  return Object.fromEntries(entries.sort((a, b) => time(b[1]) - time(a[1])).slice(0, MAX_REMEMBERED - 100));
}

function keepDays(days: Brain['days'], now: number): Brain['days'] {
  const oldest = localDay(now - 60 * DAY);
  return Object.fromEntries(Object.entries(days).filter(([day]) => day >= oldest));
}

export type Reason = { kind: 'interest' | 'reading' | 'popular' | 'explore'; topic?: string; text: string };
export type Ranked = { article: Article; score: number; reason?: Reason };

export type RankInput = {
  articles: Article[];
  brain: Brain;
  interests: string[];
  /** Subjects that usually matter to someone in the reader's role. A mild push that reading soon outweighs. */
  lean?: string[];
  /** Story ids most read by everyone, best first. */
  popular?: number[];
  now: number;
  /** Stories already dealt from this list, so test stories keep their rhythm when it is ordered again. */
  offset?: number;
};

/** Orders stories for one reader, then spreads subjects out so the feed never turns into one topic. */
export function rank({ articles, brain, interests, lean = [], popular = [], now, offset = 0 }: RankInput): Ranked[] {
  const chosen = new Set(interests.map(canonical));
  const popularity = new Map(popular.map((id, index) => [id, 1 - index / Math.max(1, popular.length)]));

  const scored = articles.filter((article) => !brain.hidden[article.id]).map((article) => {
    const topics = topicsOf(article);
    const name = interests.find((key) => mentions(article, key));
    const interest = name ? { label: topicLabel(name) } : topics.find((topic) => chosen.has(topic.key));
    let learned = 0;
    let best: { label: string; value: number } | undefined;
    for (const topic of topics) {
      const value = currentScore(brain.topics[topic.key], now);
      learned += value * topic.weight;
      if (value > 1.5 && value * topic.weight > (best?.value ?? 0)) best = { label: topic.label, value: value * topic.weight };
    }
    const taste = 2.5 * Math.tanh(learned / 4);
    const ageHours = Math.max(0, now - new Date(article.publishedAt).getTime()) / 3_600_000;
    const fresh = 2.2 * Math.exp(-ageHours / 48);
    const crowd = popularity.get(article.id) ?? 0;
    const seen = brain.seen[article.id]?.n ?? 0;
    const score = taste + (name ? 3 : interest ? 1.4 : 0) + (topics.some((topic) => lean.includes(topic.key)) ? 0.6 : 0) + fresh + 0.8 * crowd
      - (brain.opened[article.id] ? 4 : 0) - 0.35 * Math.min(4, seen);

    const reason: Reason | undefined = best && !name
      ? { kind: 'reading', topic: best.label, text: `You read a lot of ${best.label}` }
      : interest
        ? { kind: 'interest', topic: interest.label, text: `You follow ${interest.label}` }
        : crowd > 0.5 ? { kind: 'popular', text: 'Popular with TFN readers' } : undefined;
    return { article, score, reason };
  }).sort((a, b) => b.score - a.score || b.article.publishedAt.localeCompare(a.article.publishedAt));

  return diversify(scored, brain, chosen, now, offset);
}

export const EXPLORE_EVERY = 6;
const RETEST_AFTER_DAYS = 7;

/**
 * Whether a story can test for a new interest: its main subject is one the reader has shown no view on,
 * or turned down more than a week ago, because tastes change. Followed subjects are never a test.
 */
function testReason(article: Article, brain: Brain, chosen: Set<string>, now: number): Reason | undefined {
  const topics = topicsOf(article);
  const main = topics[0];
  if (!main || brain.opened[article.id] || topics.some(({ key }) => chosen.has(key)) || [...chosen].some((key) => mentions(article, key))) return undefined;
  const score = currentScore(brain.topics[main.key], now);
  const liked = topics.some(({ key }) => currentScore(brain.topics[key], now) > 1.5);
  if (!liked && Math.abs(score) < 0.5) return { kind: 'explore', topic: main.label, text: `Something different: ${main.label}` };
  if (score <= -0.5 && now - brain.topics[main.key].at > RETEST_AFTER_DAYS * DAY) return { kind: 'explore', topic: main.label, text: `Another look at ${main.label}?` };
  return undefined;
}

function diversify(sorted: Ranked[], brain: Brain, chosen: Set<string>, now: number, offset: number): Ranked[] {
  const pool = [...sorted];
  const result: Ranked[] = [];
  const recent: string[] = [];
  const personal = brain.signals > 0 || chosen.size > 0;

  while (pool.length) {
    let index = 0;
    let explore: Reason | undefined;
    // One slot in six is a test.
    if (personal && (offset + result.length) % EXPLORE_EVERY === EXPLORE_EVERY - 1) {
      const candidate = pool.findIndex(({ article }) => testReason(article, brain, chosen, now));
      if (candidate >= 0) { index = candidate; explore = testReason(pool[candidate].article, brain, chosen, now); }
    }
    if (!explore) {
      let bestScore = -Infinity;
      pool.slice(0, 24).forEach((item, position) => {
        const lead = topicsOf(item.article)[0]?.key;
        const repeats = lead ? recent.filter((key) => key === lead).length : 0;
        const adjusted = item.score - repeats * 0.9;
        if (adjusted > bestScore) { bestScore = adjusted; index = position; }
      });
    }
    const [picked] = pool.splice(index, 1);
    result.push(explore ? { ...picked, reason: explore } : picked);
    const lead = topicsOf(picked.article)[0]?.key;
    if (lead) recent.push(lead);
    if (recent.length > 3) recent.shift();
  }
  return result;
}

export type TopTopic = { key: string; label: string; score: number; share: number; ms: number };

export function topTopics(brain: Brain, now: number, limit = 8): TopTopic[] {
  const list = Object.entries(brain.topics)
    .map(([key, item]) => ({ key, label: item.label, ms: item.ms, score: currentScore(item, now) }))
    .filter((item) => item.score > 0.4)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  const max = list[0]?.score ?? 1;
  return list.map((item) => ({ ...item, share: item.score / max }));
}

/** The hour this reader usually reads in, once there is enough evidence. */
export function favouriteHour(brain: Brain, from = 0, to = 23): number | undefined {
  const total = brain.hours.reduce((sum, value) => sum + value, 0);
  if (total < 10 * 60_000) return undefined;
  let best = -1;
  for (let hour = from; hour <= to; hour += 1) if (best < 0 || brain.hours[hour] > brain.hours[best]) best = hour;
  return best >= 0 && brain.hours[best] / total > 0.15 ? best : undefined;
}

/** Days in a row with at least a minute of reading, counting back from today or yesterday. */
export function streak(brain: Brain, now: number): number {
  const read = (time: number) => (brain.days[localDay(time)]?.ms ?? 0) >= 60_000;
  let time = read(now) ? now : now - DAY;
  let count = 0;
  while (read(time)) { count += 1; time -= DAY; }
  return count;
}

export function forgetTopic(brain: Brain, key: string): Brain {
  const { [key]: _removed, ...topics } = brain.topics;
  return { ...brain, topics };
}

/** Topics gaining stories this week compared with last week. */
export function risingTopics(articles: Article[], now: number, limit = 8): { key: string; label: string; stories: number; change: number }[] {
  const counts = new Map<string, { label: string; week: number; before: number }>();
  for (const article of articles) {
    const age = now - new Date(article.publishedAt).getTime();
    if (!(age >= 0 && age < 14 * DAY)) continue;
    for (const topic of topicsOf(article)) {
      const item = counts.get(topic.key) ?? { label: topic.label, week: 0, before: 0 };
      if (age < 7 * DAY) item.week += 1; else item.before += 1;
      counts.set(topic.key, item);
    }
  }
  return Array.from(counts, ([key, item]) => ({ key, label: item.label, stories: item.week, change: item.week - item.before }))
    .filter((item) => item.stories > 1)
    .sort((a, b) => b.change - a.change || b.stories - a.stories)
    .slice(0, limit);
}
