/**
 * Decides who hears about which story, and in what words. No network or database here, so it can be tested.
 * Copy rules: a little playful, always true, and the headline is always in the message.
 */
import { inCrore, parseDeal } from './deals.ts';
import { canonical, isName, mentions, topicLabel, topicsOf } from './topics.ts';

export type Term = { name: string; slug: string };
export type Story = { id: number; title: string; publishedAt: string; categories: Term[]; tags: Term[] };
export type Category = 'breaking' | 'important' | 'radar' | 'funding' | 'personalized';
export type Reader = {
  id: string;
  /** Topic keys chosen by the reader. */
  follows: string[];
  /** Learned interest per topic. Empty when the reader turned learning off. */
  affinity: Record<string, number>;
  /** Pushes the server may send this reader in a day, after the phone's own briefs. */
  limit: number;
  bigOnly: boolean;
  /** Categories the reader switched off. */
  muted: string[];
  /** Times of the pushes sent to this reader in the last day. */
  sentAt: number[];
  /** Stories this reader already opened. */
  opened: number[];
};
export type Choice = { story: Story; category: Category; title: string; body: string; score: number; reasons: string[] };

const HOUR = 3_600_000;
export const GAP_MS = 3 * HOUR;
/** Stories older than this are no longer worth interrupting anyone for. */
export const MAX_AGE_MS = 12 * HOUR;
const MIN_SCORE = 40;
/** About $25 million. */
const BIG_ROUND_CRORE = 200;

/** 10 pm to 8 am in India. */
export function isQuiet(now: number): boolean {
  const hour = new Date(now + 5.5 * HOUR).getUTCHours();
  return hour >= 22 || hour < 8;
}

const filedUnder = (story: Story, pattern: RegExp) => [...story.categories, ...story.tags].some((term) => pattern.test(term.slug));
export const isBreaking = (story: Story) => filedUnder(story, /^breaking(-news)?$/);
export const isEditorsPick = (story: Story) => filedUnder(story, /^editors?-?s?-(pick|picks|choice)$/);

export function write(story: Story, category: Category, topic?: string, name?: string): { title: string; body: string } {
  const pick = (lines: string[]) => lines[story.id % lines.length];
  if (category === 'breaking') return { title: 'Breaking on TFN 🚨', body: story.title };
  const deal = category === 'funding' ? parseDeal(story) : null;
  if (deal) {
    return {
      title: pick([`${deal.company} raised ${deal.amount} 💸`, `${deal.amount} for ${deal.company} 👀`, `New cheque in town: ${deal.company} raised ${deal.amount}`]),
      body: story.title,
    };
  }
  if (category === 'funding') return { title: pick(['Money’s moving 💸', 'New in funding 👀']), body: story.title };
  if (category === 'important') return { title: pick(['Our editors want you to see this', 'Worth your chai break ☕']), body: story.title };
  if (category === 'radar' && name) return { title: pick([`${name} is in the news 👀`, `You follow ${name}. This is new.`]), body: story.title };
  if (category === 'radar' && topic) return { title: pick([`New in ${topic} 📡`, `Fresh in ${topic}, just for you`, `You follow ${topic}. This is new.`]), body: story.title };
  return { title: pick(['This one has your name on it', 'Very you, we think 👀', 'Picked for you, still warm 🔥']), body: story.title };
}

/** The single best story for this reader right now, or nothing. Silence is the default. */
export function chooseFor(reader: Reader, stories: Story[], now: number): Choice | null {
  if (isQuiet(now)) return null;
  const recent = reader.sentAt.filter((at) => now - at < 24 * HOUR);
  const strongest = Math.max(0, ...Object.values(reader.affinity));
  const follows = new Set(reader.follows.map(canonical));
  let best: Choice | null = null;

  for (const story of stories) {
    const age = now - new Date(story.publishedAt).getTime();
    if (!(age >= 0 && age < MAX_AGE_MS) || reader.opened.includes(story.id)) continue;
    const breaking = isBreaking(story);
    if (recent.length >= reader.limit) continue;
    if (!breaking && recent.some((at) => now - at < GAP_MS)) continue;

    const topics = topicsOf(story);
    const named = reader.follows.find((key) => isName(key) && mentions(story, key));
    const followed = topics.find((topic) => follows.has(topic.key));
    // How much of the story is about things this reader has shown interest in, from 0 to 1.
    const learned = strongest > 0
      ? Math.max(-1, Math.min(1, topics.reduce((sum, topic) => sum + topic.weight * ((reader.affinity[topic.key] ?? 0) / strongest), 0)))
      : 0;
    const pick = isEditorsPick(story);
    const round = parseDeal(story);
    const deal = round !== null;
    const big = breaking || pick || (round !== null && inCrore(round.amount) >= BIG_ROUND_CRORE);
    if (reader.bigOnly && !big) continue;

    const reasons: string[] = [];
    let score = 0;
    if (breaking) { score += 70; reasons.push('breaking'); }
    if (reader.bigOnly && !breaking) { score += 50; reasons.push('big_news'); }
    if (pick) { score += 40; reasons.push('editors_pick'); }
    if (named) { score += 60; reasons.push('matched_followed_name'); }
    if (followed) { score += 35 + Math.round(15 * followed.weight); reasons.push('matched_explicit_interest'); }
    if (learned) { score += Math.round(60 * learned); if (learned > 0) reasons.push('matched_reading'); }
    if (deal) score += 10;
    score -= Math.round(10 * (age / MAX_AGE_MS));
    if (score < MIN_SCORE) continue;

    const options: Category[] = [
      ...(breaking ? ['breaking' as const] : []),
      ...(deal ? ['funding' as const] : []),
      ...(followed || named ? ['radar' as const] : []),
      ...(pick ? ['important' as const] : []),
      ...(learned > 0 ? ['personalized' as const] : []),
    ];
    // A category that is switched off is never re-labelled as another one.
    const category = options[0];
    if (!category || reader.muted.includes(category)) continue;
    if (best && best.score >= score) continue;
    best = { story, category, score: Math.min(100, score), reasons, ...write(story, category, followed && topicLabel(followed.key), named && topicLabel(named)) };
  }
  return best;
}
