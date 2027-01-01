import type { Article } from '../content/types';
import { persisted, useStore } from '../lib/store';

/** Passages a reader kept. They stay on this phone. */
export type Passage = { article: Article; text: string; at: number };
const passages = persisted<Passage[]>('tfn:passages:v1', []);
export const usePassages = () => useStore(passages);

export function togglePassage(article: Article, text: string): boolean {
  const had = passages.get().some((item) => item.article.id === article.id && item.text === text);
  passages.set((items) => (had
    ? items.filter((item) => !(item.article.id === article.id && item.text === text))
    : [{ article: { ...article, html: '' }, text, at: Date.now() }, ...items].slice(0, 300)));
  return !had;
}
