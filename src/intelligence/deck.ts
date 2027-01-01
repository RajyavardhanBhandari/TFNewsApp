import type { Article } from '../content/types';
import { rank, type Brain, type Ranked } from './engine';

/** What the brief remembers: cards already dealt with, and how many so far. */
export type BriefLog = { done: Record<string, number>; dealt: number };
export const emptyLog = (): BriefLog => ({ done: {}, dealt: 0 });

export const NEW_MS = 7 * 86_400_000;
const REMEMBER = 1_000;

export const isNew = (article: Article, now: number) => now - new Date(article.publishedAt).getTime() < NEW_MS;

export function markDone(log: BriefLog, id: number, now: number): BriefLog {
  const entries = Object.entries<number>({ ...log.done, [id]: now });
  const done = entries.length > REMEMBER ? entries.sort((a, b) => b[1] - a[1]).slice(0, REMEMBER - 100) : entries;
  return { done: Object.fromEntries(done), dealt: log.dealt + 1 };
}

type Deal = { stories: Article[]; log: BriefLog; brain: Brain; interests: string[]; lean?: string[]; now: number; keep?: Ranked };

/** The cards still to come: this week's stories first, then older ones, each ordered for this reader. */
export function deal({ stories, log, brain, interests, lean, now, keep }: Deal): Ranked[] {
  const waiting = stories.filter(({ id }) => id !== keep?.article.id && !log.done[id] && !brain.opened[id]);
  const start = log.dealt + (keep ? 1 : 0);
  const fresh = waiting.filter((article) => isNew(article, now));
  const older = waiting.filter((article) => !isNew(article, now));
  return [
    ...(keep ? [keep] : []),
    ...rank({ articles: fresh, brain, interests, lean, now, offset: start }),
    ...rank({ articles: older, brain, interests, lean, now, offset: start + fresh.length }),
  ];
}
