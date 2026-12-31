import AsyncStorage from '@react-native-async-storage/async-storage';
import { WP_API_URL } from '../config';
import type { Article, ArticlePage, Category, SitePage, Tag } from './types';
import { cleanExcerpt, plainText } from './text';

type Rendered = { rendered?: string };
type WpTerm = { id: number; name: string; slug: string; taxonomy?: string; description?: string; parent?: number; count?: number };
type WpMedia = { source_url?: string; alt_text?: string; media_details?: { width?: number; height?: number; sizes?: Record<string, { source_url?: string }> } };
type WpPost = {
  id: number; slug: string; link: string; date: string; date_gmt?: string; modified?: string; modified_gmt?: string;
  title?: Rendered; excerpt?: Rendered; content?: Rendered;
  _embedded?: {
    author?: { id?: number; name?: string; slug?: string; description?: string; avatar_urls?: Record<string, string> }[];
    'wp:featuredmedia'?: WpMedia[];
    'wp:term'?: WpTerm[][];
  };
};

export class ContentError extends Error {
  constructor(message: string, readonly status?: number, readonly offline = false) {
    super(message);
    this.name = 'ContentError';
  }
}

type Params = Record<string, string | number | undefined>;
type Response_<T> = { data: T; total: number; totalPages: number };

const FRESH_MS = 90_000;
const DISK_PREFIX = 'tfn:wp:';
const memory = new Map<string, { at: number; value: Response_<unknown> }>();
const inFlight = new Map<string, Promise<Response_<unknown>>>();

/**
 * GET from WordPress. Fresh answers come from memory, and the last good answer
 * for each first page is kept on disk so the app still opens without a network.
 */
async function wp<T>(path: string, params: Params = {}, options: { refresh?: boolean; persist?: boolean } = {}): Promise<Response_<T>> {
  const query = Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
  const key = `${path}?${query}`;
  const hit = memory.get(key);
  if (!options.refresh && hit && Date.now() - hit.at < FRESH_MS) return hit.value as Response_<T>;
  const running = inFlight.get(key);
  if (running) return running as Promise<Response_<T>>;

  const task = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(`${WP_API_URL}/${key}`, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new ContentError(`TFN returned an error (${response.status}).`, response.status);
      const value: Response_<T> = {
        data: await response.json() as T,
        total: Number(response.headers.get('X-WP-Total') ?? 0),
        totalPages: Number(response.headers.get('X-WP-TotalPages') ?? 0),
      };
      memory.set(key, { at: Date.now(), value });
      if (options.persist) void AsyncStorage.setItem(DISK_PREFIX + key, JSON.stringify(value)).catch(() => undefined);
      return value;
    } catch (error) {
      if (error instanceof ContentError && error.status && error.status < 500) throw error;
      const stale = hit?.value ?? (options.persist ? await readDisk(key) : undefined);
      if (stale) return stale as Response_<T>;
      if (error instanceof ContentError) throw error;
      throw new ContentError('You seem to be offline. Check your connection and try again.', undefined, true);
    } finally {
      clearTimeout(timer);
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, task);
  return task;
}

async function readDisk(key: string): Promise<Response_<unknown> | undefined> {
  try {
    const raw = await AsyncStorage.getItem(DISK_PREFIX + key);
    return raw ? JSON.parse(raw) as Response_<unknown> : undefined;
  } catch {
    return undefined;
  }
}

function utc(gmt: string | undefined, local: string | undefined): string {
  if (gmt) return /z$/i.test(gmt) ? gmt : `${gmt}Z`;
  return local ?? '';
}

function toCategory(term: WpTerm): Category {
  return { id: term.id, name: plainText(term.name), slug: term.slug, description: plainText(term.description) || undefined, parent: term.parent, count: term.count };
}

function toArticle(post: WpPost): Article {
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  const sizes = media?.media_details?.sizes;
  const author = post._embedded?.author?.[0];
  const terms = post._embedded?.['wp:term']?.flat() ?? [];
  const image = media?.source_url
    ? {
        url: media.source_url,
        cardUrl: sizes?.medium_large?.source_url ?? sizes?.large?.source_url ?? media.source_url,
        alt: plainText(media.alt_text) || undefined,
        width: media.media_details?.width,
        height: media.media_details?.height,
      }
    : undefined;
  return {
    id: post.id,
    title: plainText(post.title?.rendered),
    slug: post.slug,
    url: post.link,
    excerpt: cleanExcerpt(post.excerpt?.rendered),
    html: post.content?.rendered ?? '',
    publishedAt: utc(post.date_gmt, post.date),
    updatedAt: utc(post.modified_gmt, post.modified),
    author: author?.id && author.name
      ? { id: author.id, name: author.name, slug: author.slug, bio: plainText(author.description) || undefined, avatar: author.avatar_urls?.['96'] }
      : undefined,
    image,
    categories: terms.filter((term) => term.taxonomy === 'category').map(toCategory),
    tags: terms.filter((term) => term.taxonomy === 'post_tag').map(({ id, name, slug }) => ({ id, name: plainText(name), slug })),
  };
}

const LIST_FIELDS = 'id,slug,link,date,date_gmt,modified,modified_gmt,title,excerpt,_links,_embedded';

export type ArticleQuery = {
  page?: number; perPage?: number; categoryId?: number | string; tagId?: number; authorId?: number;
  search?: string; ids?: number[]; withBody?: boolean; refresh?: boolean;
};

export async function getArticles(query: ArticleQuery = {}): Promise<ArticlePage> {
  const page = query.page ?? 1;
  const perPage = query.ids ? Math.min(100, query.ids.length) : query.perPage ?? 12;
  if (query.ids && !query.ids.length) return { items: [], page, total: 0, hasNextPage: false };
  const result = await wp<WpPost[]>('posts', {
    page,
    per_page: perPage,
    categories: query.categoryId,
    tags: query.tagId,
    author: query.authorId,
    search: query.search,
    orderby: query.search ? 'relevance' : query.ids ? 'include' : undefined,
    include: query.ids?.slice(0, 100).join(','),
    _fields: query.withBody ? `${LIST_FIELDS},content` : LIST_FIELDS,
    _embed: 'author,wp:featuredmedia,wp:term',
  }, { refresh: query.refresh, persist: page === 1 && !query.search });
  const items = result.data.map(toArticle);
  items.forEach(remember);
  return { items, page, total: result.total || items.length, hasNextPage: result.totalPages ? page < result.totalPages : items.length === perPage };
}

/** Articles already on screen, so opening one shows its headline and photo instantly. */
const known = new Map<number, Article>();
function remember(article: Article) {
  const existing = known.get(article.id);
  if (!existing?.html || article.html) known.set(article.id, article);
}
export const peekArticle = (id: number): Article | undefined => known.get(id);

export async function getArticle(id: number): Promise<Article> {
  const result = await wp<WpPost>(`posts/${id}`, { _embed: 'author,wp:featuredmedia,wp:term' }, { persist: true });
  const article = toArticle(result.data);
  remember(article);
  return article;
}

export async function findArticleBySlug(slug: string): Promise<Article | undefined> {
  const result = await wp<WpPost[]>('posts', { slug, per_page: 1, _embed: 'author,wp:featuredmedia,wp:term' });
  const post = result.data[0];
  if (!post) return undefined;
  const article = toArticle(post);
  remember(article);
  return article;
}

/** Every category that has stories, biggest first. */
export async function getCategories(refresh = false): Promise<Category[]> {
  const fields = 'id,name,slug,description,parent,count';
  const params = { per_page: 100, orderby: 'count', order: 'desc', hide_empty: 'true', _fields: fields };
  const first = await wp<WpTerm[]>('categories', { ...params, page: 1 }, { refresh, persist: true });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, Math.min(first.totalPages, 5) - 1) }, (_, index) =>
      wp<WpTerm[]>('categories', { ...params, page: index + 2 }, { refresh }).then((r) => r.data).catch(() => [])),
  );
  return [first.data, ...rest].flat().filter((term) => term.slug !== 'uncategorized').map(toCategory);
}

export async function getPopularTags(limit = 24): Promise<Tag[]> {
  const result = await wp<WpTerm[]>('tags', { per_page: limit, orderby: 'count', order: 'desc', hide_empty: 'true', _fields: 'id,name,slug' }, { persist: true });
  return result.data.map(({ id, name, slug }) => ({ id, name: plainText(name), slug }));
}

export async function findTopic(slug: string): Promise<{ kind: 'category'; category: Category } | { kind: 'tag'; tag: Tag } | undefined> {
  const [categories, tags] = await Promise.all([
    wp<WpTerm[]>('categories', { slug }).then((r) => r.data).catch(() => []),
    wp<WpTerm[]>('tags', { slug }).then((r) => r.data).catch(() => []),
  ]);
  if (categories[0]) return { kind: 'category', category: toCategory(categories[0]) };
  if (tags[0]) return { kind: 'tag', tag: { id: tags[0].id, name: plainText(tags[0].name), slug: tags[0].slug } };
  return undefined;
}

export async function getSitePages(): Promise<SitePage[]> {
  const result = await wp<WpPost[]>('pages', { per_page: 50, orderby: 'menu_order', order: 'asc', _fields: 'id,slug,link,title' }, { persist: true });
  return result.data.map(toPage).filter((page) => page.title);
}

export async function getSitePage(id: number): Promise<SitePage> {
  return toPage((await wp<WpPost>(`pages/${id}`, {}, { persist: true })).data);
}

export async function findPageBySlug(slug: string): Promise<SitePage | undefined> {
  const post = (await wp<WpPost[]>('pages', { slug, per_page: 1 })).data[0];
  return post ? toPage(post) : undefined;
}

function toPage(post: WpPost): SitePage {
  return { id: post.id, slug: post.slug, url: post.link, title: plainText(post.title?.rendered), html: post.content?.rendered ?? '' };
}
