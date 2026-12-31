import { useCallback, useEffect, useRef, useState } from 'react';
import { rank, type Ranked } from '../intelligence/engine';
import { brain } from '../intelligence/store';
import { getMostRead } from '../intelligence/sync';
import { canonical, topicKey, topicsOf, type Interest } from '../intelligence/topics';
import { preferences } from '../user/preferences';
import type { Article, ArticlePage } from './types';
import { getArticles, getCategories } from './wordpress';

export type FeedSource =
  | { kind: 'forYou' }
  | { kind: 'latest' }
  | { kind: 'category'; id: number | string }
  | { kind: 'tag' | 'author'; id: number }
  | { kind: 'search'; query: string }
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
        ? rank({ articles: result.items, brain: brain.get(), interests: interests.map((item) => item.key), popular, now: Date.now() })
        : plain(result).items;
      return { items, hasNextPage: result.hasNextPage, total: result.total };
    }
    case 'latest': return plain(await getArticles({ page, refresh }));
    case 'category': return plain(await getArticles({ page, refresh, categoryId: source.id }));
    case 'tag': return plain(await getArticles({ page, refresh, tagId: source.id }));
    case 'author': return plain(await getArticles({ page, refresh, authorId: source.id }));
    case 'search': return plain(await getArticles({ page, refresh, search: source.query }));
    case 'following': return getFollowing(source.keys, page, refresh);
  }
}

/** Stories on followed topics: from matching website sections, plus recent stories that mention them. */
export async function getFollowing(keys: string[], page = 1, refresh = false): Promise<Page> {
  if (!keys.length) return { items: [], hasNextPage: false, total: 0 };
  const categories = await getCategories().catch(() => []);
  const ids = categories.filter((item) => keys.includes(canonical(topicKey(item.slug)))).map((item) => item.id);
  const [recent, sections] = await Promise.all([
    getArticles({ page, perPage: 40, refresh }),
    ids.length ? getArticles({ page, perPage: 20, refresh, categoryId: ids.join(',') }) : undefined,
  ]);
  const found = new Map<number, Article>();
  [...recent.items, ...(sections?.items ?? [])].forEach((article) => {
    if (topicsOf(article).some((topic) => keys.includes(topic.key))) found.set(article.id, article);
  });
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
