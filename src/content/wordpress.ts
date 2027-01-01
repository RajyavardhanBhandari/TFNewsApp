import AsyncStorage from '@react-native-async-storage/async-storage';
import { WP_API_URL } from '../config';
import type { Article, ArticlePage, Category, SitePage, Tag } from './types';
import { cleanExcerpt, plainText } from './text';
import { isNoise } from '../intelligence/topics';
import { imageFrom, slugName, tagSlugs } from './light';

type Rendered = { rendered?: string };
type WpTerm = { id: number; name: string; slug: string; taxonomy?: string; description?: string; parent?: number; count?: number };
type WpUser = { id: number; name?: string; slug?: string; description?: string; avatar_urls?: Record<string, string> };
type WpPost = {
  id: number; slug: string; link: string; date: string; date_gmt?: string; modified?: string; modified_gmt?: string;
  title?: Rendered; excerpt?: Rendered; content?: Rendered;
  author?: number; categories?: number[]; class_list?: string[] | Record<string, string>; featured_media?: number;
  yoast_head_json?: { author?: string; og_image?: { url?: string; width?: number; height?: number }[] };
};
type WpMedia = { id: number; source_url?: string; media_details?: { width?: number; height?: number } };

export class ContentError extends Error {
  constructor(message: string, readonly status?: number, readonly offline = false) {
    super(message);
    this.name = 'ContentError';
  }
}

type Params = Record<string, string | number | undefined>;
type Response_<T> = { data: T; total: number; totalPages: number };

const FRESH_MS = 90_000;
/** Sections rarely change. */
const SECTIONS_FRESH_MS = 60 * 60_000;
const DISK_PREFIX = 'tfn:wp:';
const memory = new Map<string, { at: number; value: Response_<unknown> }>();
const inFlight = new Map<string, Promise<Response_<unknown>>>();

/**
 * GET from WordPress. Fresh answers come from memory, and the last good answer
 * for each first page is kept on disk so the app still opens without a network.
 */
async function wp<T>(path: string, params: Params = {}, options: { refresh?: boolean; persist?: boolean; freshMs?: number } = {}): Promise<Response_<T>> {
  const query = Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
  const key = `${path}?${query}`;
  const hit = memory.get(key);
  if (!options.refresh && hit && Date.now() - hit.at < (options.freshMs ?? FRESH_MS)) return hit.value as Response_<T>;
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

/**
 * Lists ask only for what a story row shows. Embedding authors, photos and topics made the website
 * send about 6.8 MB for 40 stories; this is under 100 KB. The full story is fetched when it is opened.
 */
const LIST_FIELDS = 'id,slug,link,date,date_gmt,modified,modified_gmt,title,excerpt,author,categories,class_list,featured_media,yoast_head_json.og_image,yoast_head_json.author';

/** Adds section names, and looks up photos and authors only when the website's SEO data did not include them. */
async function toArticles(posts: WpPost[]): Promise<Article[]> {
  const noPhoto = posts.filter((post) => post.featured_media && !post.yoast_head_json?.og_image?.[0]?.url).map((post) => post.featured_media!);
  const noName = Array.from(new Set(posts.filter((post) => post.author && !post.yoast_head_json?.author).map((post) => post.author!)));
  const [sections, media, users] = await Promise.all([
    getCategories().catch(() => []),
    noPhoto.length ? wp<WpMedia[]>('media', { include: noPhoto.join(','), per_page: 100, _fields: 'id,source_url,media_details.width,media_details.height' }).then((r) => r.data).catch(() => []) : [],
    noName.length ? wp<WpUser[]>('users', { include: noName.join(','), per_page: 100, _fields: 'id,name' }).then((r) => r.data).catch(() => []) : [],
  ]);
  const byId = new Map(sections.map((item) => [item.id, item]));
  return posts.map((post) => {
    const social = post.yoast_head_json?.og_image?.[0];
    const file = media.find((item) => item.id === post.featured_media);
    const author = post.yoast_head_json?.author ?? users.find((item) => item.id === post.author)?.name;
    const title = plainText(post.title?.rendered);
    return {
      id: post.id,
      title,
      slug: post.slug,
      url: post.link,
      excerpt: cleanExcerpt(post.excerpt?.rendered),
      html: post.content?.rendered ?? '',
      publishedAt: utc(post.date_gmt, post.date),
      updatedAt: utc(post.modified_gmt, post.modified),
      author: post.author && author ? { id: post.author, name: plainText(author) } : undefined,
      // Without a featured photo the social image is the site logo, which says nothing about the story.
      image: post.featured_media
        ? imageFrom(social?.url ? social : { url: file?.source_url, width: file?.media_details?.width, height: file?.media_details?.height })
        : undefined,
      categories: (post.categories ?? []).flatMap((id) => byId.get(id) ?? []),
      tags: tagSlugs(post.class_list).map((slug) => ({ id: 0, name: slugName(slug), slug })),
    };
  });
}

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
  }, { refresh: query.refresh, persist: page === 1 && !query.search });
  const items = await toArticles(result.data);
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

const FULL_FIELDS = `${LIST_FIELDS},content`;

/** One full story, with its real topic names so they can be opened. */
export async function getArticle(id: number): Promise<Article> {
  const [post, tags] = await Promise.all([
    wp<WpPost>(`posts/${id}`, { _fields: FULL_FIELDS }, { persist: true }),
    wp<WpTerm[]>('tags', { post: id, per_page: 30, _fields: 'id,name,slug' }, { persist: true }).then((r) => r.data).catch(() => undefined),
  ]);
  const [article] = await toArticles([post.data]);
  if (tags) article.tags = tags.map(({ id: tagId, name, slug }) => ({ id: tagId, name: plainText(name), slug }));
  remember(article);
  return article;
}

export async function findArticleBySlug(slug: string): Promise<Article | undefined> {
  const [article] = await toArticles((await wp<WpPost[]>('posts', { slug, per_page: 1, _fields: LIST_FIELDS })).data);
  if (article) remember(article);
  return article;
}

export async function getAuthorBio(id: number): Promise<string | undefined> {
  return plainText((await wp<WpUser>(`users/${id}`, { _fields: 'id,description' }, { persist: true })).data.description) || undefined;
}

/** Every category that has stories, biggest first. */
export async function getCategories(refresh = false): Promise<Category[]> {
  const fields = 'id,name,slug,description,parent,count';
  const params = { per_page: 100, orderby: 'count', order: 'desc', hide_empty: 'true', _fields: fields };
  const first = await wp<WpTerm[]>('categories', { ...params, page: 1 }, { refresh, persist: true, freshMs: SECTIONS_FRESH_MS });
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, Math.min(first.totalPages, 5) - 1) }, (_, index) =>
      wp<WpTerm[]>('categories', { ...params, page: index + 2 }, { refresh, persist: true, freshMs: SECTIONS_FRESH_MS }).then((r) => r.data).catch(() => [])),
  );
  return [first.data, ...rest].flat().filter((term) => term.slug !== 'uncategorized').map(toCategory);
}

export async function getPopularTags(limit = 24): Promise<Tag[]> {
  const wanted = limit * 2;
  const result = await wp<WpTerm[]>('tags', { per_page: wanted, orderby: 'count', order: 'desc', hide_empty: 'true', _fields: 'id,name,slug' }, { persist: true });
  return result.data.filter((tag) => !isNoise(tag.slug)).slice(0, limit).map(({ id, name, slug }) => ({ id, name: plainText(name), slug }));
}

export async function findTopic(slug: string): Promise<{ kind: 'category'; category: Category } | { kind: 'tag'; tag: Tag } | undefined> {
  const [categories, tags] = await Promise.all([
    wp<WpTerm[]>('categories', { slug, _fields: 'id,name,slug,description,parent,count' }).then((r) => r.data).catch(() => []),
    wp<WpTerm[]>('tags', { slug, _fields: 'id,name,slug' }).then((r) => r.data).catch(() => []),
  ]);
  if (categories[0]) return { kind: 'category', category: toCategory(categories[0]) };
  if (tags[0]) return { kind: 'tag', tag: { id: tags[0].id, name: plainText(tags[0].name), slug: tags[0].slug } };
  return undefined;
}

/** Pages worth reading in the app. Most website pages are theme layouts or shop screens with no text of their own. */
export async function getSitePages(): Promise<SitePage[]> {
  const { data } = await wp<WpPost[]>('pages', { per_page: 50, orderby: 'menu_order', order: 'asc', _fields: 'id,slug,link,title,content' }, { persist: true, freshMs: SECTIONS_FRESH_MS });
  return data.filter((post) => INFORMATION.test(post.slug)).map(toPage).filter((page) => page.title && plainText(page.html).length > 200);
}
const INFORMATION = /^(about|contact|careers|advertise|apply|privacy|terms|editorial|disclaimer|refund|cookie)/;

export async function getSitePage(id: number): Promise<SitePage> {
  return toPage((await wp<WpPost>(`pages/${id}`, { _fields: 'id,slug,link,title,content' }, { persist: true })).data);
}

export async function findPageBySlug(slug: string): Promise<SitePage | undefined> {
  const post = (await wp<WpPost[]>('pages', { slug, per_page: 1, _fields: 'id,slug,link,title,content' })).data[0];
  return post ? toPage(post) : undefined;
}

function toPage(post: WpPost): SitePage {
  return { id: post.id, slug: post.slug, url: post.link, title: plainText(post.title?.rendered), html: post.content?.rendered ?? '' };
}
