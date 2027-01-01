import { useCallback, useEffect, useRef, useState } from 'react';
import { rank, type Ranked } from '../intelligence/engine';
import { brain, reader } from '../intelligence/store';
import { getMostRead } from '../intelligence/sync';
import { COLLECTIONS } from './collections';
import { canonical, isName, mentions, nameKey, topicKey, topicLabel, topicsOf, type Interest } from '../intelligence/topics';
import { preferences } from '../user/preferences';
import type { Article, ArticlePage } from './types';
import { getArticles, getCategories } from './wordpress';

export type FeedSource =
  | { kind: 'forYou' }
  | { kind: 'latest' }
  | { kind: 'category'; id: number | string }
  | { kind: 'tag' | 'author'; id: number }
  | { kind: 'search'; query: string }
  | { kind: 'name'; name: string }
  | { kind: 'ids'; ids: number[] }
  | { kind: 'following'; keys: string[] };

type Page = { items: Ranked[]; hasNextPage: boolean; total: number };

const plain = (page: ArticlePage): Page => ({ items: page.items.map((article) => ({ article, score: 0 })), hasNextPage: page.hasNextPage, total: page.total });

async function load(source: FeedSource, page: number, refresh: boolean): Promise<Page> {
  switch (source.kind) {
    case 'forYou': {
      await Promise.all([brain.ready, preferences.ready]);
      // Rank a wide first page, so there is real choice. Later pages are ranked as they arrive.
      const [result, popular] = await Promise.all([getArticles({ page, perPage: 40, refresh }), page === 1 ? getMostRead() : []]);
      const { learning, interests } = preferences.get();
      const items = learning || interests.length
        ? rank({ articles: result.items, ...reader(), popular })
        : plain(result).items;
      return { items, hasNextPage: result.hasNextPage, total: result.total };
    }
    case 'latest': return plain(await getArticles({ page, refresh }));
    case 'category': return plain(await getArticles({ page, refresh, categoryId: source.id }));
    case 'tag': return plain(await getArticles({ page, refresh, tagId: source.id }));
    case 'author': return plain(await getArticles({ page, refresh, authorId: source.id }));
    case 'search': return plain(await getArticles({ page, refresh, search: source.query }));
    case 'name': return getNamed(source.name, page, refresh);
    case 'ids': return plain(await getArticles({ ids: source.ids, refresh }));
    case 'following': return getFollowing(source.keys, page, refresh);
  }
}

/** Stories about a company, investor or person: in the headline, the tags or the summary, not just anywhere in the text. */
export async function getNamed(name: string, page = 1, refresh = false): Promise<Page> {
  const result = await getArticles({ page, perPage: 30, search: name, refresh });
  const words = topicKey(name);
  const items = result.items.filter((article) => mentions(article, nameKey(name)) || `_${topicKey(article.excerpt)}_`.includes(`_${words}_`))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  // Search puts the closest matches first, so a page without any means there are no more.
  return { ...plain({ ...result, items }), hasNextPage: result.hasNextPage && items.length > 0 };
}

const QUIET_DAY = 3;
const GUIDE = /^(how |why |\d+ |top \d+|inside )|\bguide\b/i;
/** On a quiet day: older guides and founder stories this reader has not opened. Always shown as older, never as new. */
export async function worthReading(recent: Article[]): Promise<Article[]> {
  const now = Date.now();
  const age = (article: Article) => now - new Date(article.publishedAt).getTime();
  if (recent.filter((article) => age(article) < 86_400_000).length >= QUIET_DAY) return [];
  const [older, picked] = await Promise.all([
    getArticles({ page: 2, perPage: 40 }).then((page) => page.items).catch(() => []),
    getArticles({ ids: COLLECTIONS.flatMap((item) => item.stories) }).then((page) => page.items).catch(() => []),
  ]);
  const picks = new Set(picked.map((article) => article.id));
  const { opened } = brain.get();
  const all = [...new Map([...picked, ...older].map((article) => [article.id, article])).values()].filter((article) =>
    !opened[article.id] && age(article) > 7 * 86_400_000 && (picks.has(article.id) || GUIDE.test(article.title) || topicsOf(article)[0]?.key === 'founder_stories'));
  return rank({ articles: all, ...reader() }).slice(0, 3).map((item) => item.article);
}

/** Stories on followed topics: from matching website sections, plus recent stories that mention them. */
export async function getFollowing(keys: string[], page = 1, refresh = false): Promise<Page> {
  if (!keys.length) return { items: [], hasNextPage: false, total: 0 };
  const categories = await getCategories().catch(() => []);
  const ids = categories.filter((item) => keys.includes(canonical(topicKey(item.slug)))).map((item) => item.id);
  const names = keys.filter(isName);
  const [recent, sections, ...named] = await Promise.all([
    getArticles({ page, perPage: 40, refresh }),
    ids.length ? getArticles({ page, perPage: 20, refresh, categoryId: ids.join(',') }) : undefined,
    ...names.slice(0, 8).map((key) => getNamed(topicLabel(key), page, refresh).catch(() => undefined)),
  ]);
  const found = new Map<number, Article>();
  [...recent.items, ...(sections?.items ?? [])].forEach((article) => {
    if (topicsOf(article).some((topic) => keys.includes(topic.key)) || names.some((key) => mentions(article, key))) found.set(article.id, article);
  });
  named.forEach((result) => result?.items.forEach(({ article }) => found.set(article.id, article)));
  const items = [...found.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { items: items.map((article) => ({ article, score: 0 })), hasNextPage: recent.hasNextPage || Boolean(sections?.hasNextPage), total: items.length };
}

export function interestFor(category: { slug: string; name: string }): Interest {
  const key = canonical(topicKey(category.slug));
  return { type: 'category', key, label: category.name };
}

export function useFeed(source: FeedSource) {
  const key = JSON.stringify(source);
  const [state, setState] = useState<{ key: string; items: Ranked[]; page: number; more: boolean; total: number; status: 'loading' | 'ready' | 'refreshing' | 'more' | 'error'; error?: string }>(
    { key, items: [], page: 0, more: true, total: 0, status: 'loading' });
  const token = useRef(0);
  const busy = useRef(false);

  const run = useCallback(async (page: number, refresh: boolean) => {
    const mine = ++token.current;
    const current = JSON.parse(key) as FeedSource;
    busy.current = true;
    try {
      const result = await load(current, page, refresh);
      if (mine !== token.current) return;
      setState((previous) => {
        const base = page === 1 ? [] : previous.items;
        const known = new Set(base.map((item) => item.article.id));
        return { key, items: [...base, ...result.items.filter((item) => !known.has(item.article.id))], page, more: result.hasNextPage, total: result.total, status: 'ready' };
      });
    } catch (error) {
      if (mine !== token.current) return;
      const message = error instanceof Error ? error.message : 'Stories could not be loaded.';
      setState((previous) => ({ ...previous, key, status: previous.items.length ? 'ready' : 'error', error: message, more: page > 1 ? false : previous.more }));
    } finally {
      if (mine === token.current) busy.current = false;
    }
  }, [key]);

  useEffect(() => {
    setState((previous) => (previous.key === key && previous.page === 0 ? previous : { key, items: [], page: 0, more: true, total: 0, status: 'loading' }));
    void run(1, false);
    return () => { token.current += 1; };
  }, [key, run]);

  const refresh = useCallback(() => {
    setState((previous) => ({ ...previous, error: undefined, status: previous.items.length ? 'refreshing' : 'loading' }));
    void run(1, true);
  }, [run]);

  const loadMore = () => {
    if (busy.current || !state.more || state.status !== 'ready') return;
    setState((previous) => ({ ...previous, status: 'more' }));
    void run(state.page + 1, false);
  };
  const hide = useCallback((id: number) => setState((previous) => ({ ...previous, items: previous.items.filter((item) => item.article.id !== id) })), []);

  // Never show one section's stories under another section's name while switching.
  const current = state.key === key ? state : { ...state, items: [], status: 'loading' as const };
  return { ...current, refresh, loadMore, hide };
}
