// This file must not import anything: the notification service runs a copy of it (see scripts/sync-edge.mjs).
type Term = { name: string; slug: string };
type Story = { title: string; categories: Term[]; tags: Term[] };

export type InterestType = 'topic' | 'sector' | 'category';
export type Interest = { type: InterestType; key: string; label: string };

type Theme = Interest & { words: string[] };

/**
 * TFN's core themes. Stories are matched on their WordPress categories and tags
 * and on these words in the headline, so a story still counts as "Fintech"
 * when an editor only filed it under "Funding".
 */
export const THEMES: readonly Theme[] = [
  { type: 'topic', key: 'funding', label: 'Funding', words: ['funding', 'raises', 'raised', 'series a', 'series b', 'series c', 'seed round', 'pre-seed', 'funding news', 'startup funding', 'investment'] },
  { type: 'topic', key: 'artificial_intelligence', label: 'AI', words: ['ai', 'artificial intelligence', 'genai', 'generative ai', 'llm', 'machine learning', 'ai economy', 'ai startups'] },
  { type: 'category', key: 'founder_stories', label: 'Founder stories', words: ['founder stories', 'founder first', 'founder journey', 'founders', 'startup stories'] },
  { type: 'category', key: 'startup_news', label: 'Startup news', words: ['startup news', 'startup', 'startups', 'indian startup', 'startup ecosystem', 'ecosystem'] },
  { type: 'sector', key: 'fintech', label: 'Fintech', words: ['fintech', 'upi', 'payments', 'neobank', 'lending', 'insurtech', 'digital payments', 'wealthtech', 'digital lending'] },
  { type: 'sector', key: 'd2c', label: 'D2C brands', words: ['d2c', 'direct to consumer', 'd2c startups', 'd2c brands'] },
  { type: 'topic', key: 'venture_capital', label: 'Venture capital', words: ['venture capital', 'vc', 'vcs', 'investors', 'venture fund'] },
  { type: 'sector', key: 'saas', label: 'SaaS', words: ['saas', 'b2b software', 'enterprise saas'] },
  { type: 'sector', key: 'deeptech', label: 'Deeptech', words: ['deeptech', 'deep tech', 'semiconductor', 'spacetech', 'robotics', 'defence', 'drone', 'defense tech', 'space tech', 'spacetech defence technology', 'dronetech'] },
  { type: 'sector', key: 'climate', label: 'Climate and EV', words: ['climate', 'cleantech', 'ev', 'evs', 'electric vehicle', 'renewable', 'renewable energy', 'climate technology', 'electric vehicles clean mobility', 'sustainability'] },
  { type: 'sector', key: 'healthtech', label: 'Healthtech', words: ['healthtech', 'health tech', 'biotech', 'medtech', 'healthcare', 'healthcare healthtech', 'healthcare startups', 'health wellness'] },
  { type: 'sector', key: 'consumer', label: 'Consumer', words: ['consumer', 'beauty tech', 'beauty', 'fmcg', 'foodtech', 'quick commerce', 'ecommerce', 'e-commerce', 'food tech', 'fashion', 'ecommerce retail technology', 'food and beverage'] },
  { type: 'topic', key: 'technology', label: 'Technology', words: ['technology', 'tech'] },
  { type: 'topic', key: 'business', label: 'Business', words: ['business', 'ipo', 'acquisition', 'merger', 'financial news', 'markets', 'business news', 'market news', 'stock market', 'acquisitions', 'public markets'] },
  { type: 'topic', key: 'policy', label: 'Policy', words: ['policy', 'regulation', 'rbi', 'sebi', 'startup india', 'make in india', 'dpiit', 'government policy', 'government schemes', 'banking regulation'] },
  { type: 'sector', key: 'creator_economy', label: 'Creator economy', words: ['creator economy', 'creators', 'influencer', 'creator capital', 'creative economy'] },
];

/** Categories editors use for placement. They say nothing about what a reader likes. */
const PLACEMENT = new Set(['uncategorized', 'featured', 'news', 'latest', 'trending', 'editors-pick', 'editors-picks', 'top-stories', 'blog', 'home', 'just-in', 'spotlight', 'b2b', 'b2c']);

/** Tags the site puts on nearly every story. They would drown out what a reader really likes. */
const NOISE = /^(the-?founder-?nation|india|indian-(startups?|founders?|startup-ecosystem)|startups?|founders?|build|initiative|gover?n?ment|goverment|\d{4}|\d{4}-.*|.*-\d{4})$/;
export const isNoise = (slug: string) => NOISE.test(slug) || slug.length > 40;
export const isPlacement = (slug: string) => PLACEMENT.has(slug);

/** True of most TFN stories, so they say less than "Fintech" does. */
const BROAD = new Set(['startup_news', 'business', 'technology']);

export function topicKey(value: string): string {
  return value.toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '');
}

const spaced = (value: string) => ` ${value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const themeWords = THEMES.map((theme) => ({ theme, words: theme.words.map(spaced) }));

/** Different spellings of the same subject share one key, so signals are not split. */
export function canonical(key: string): string {
  const text = spaced(key);
  const exact = themeWords.find(({ theme, words }) => theme.key === key || words.includes(text));
  return exact ? exact.theme.key : key;
}

/** A followed company, investor or person. The key alone says which name to look for. */
const NAME = 'name_';
export const nameKey = (name: string) => NAME + topicKey(name);
export const isName = (key: string) => key.startsWith(NAME);
export function mentions(article: Story, key: string): boolean {
  if (!isName(key)) return false;
  const name = spaced(key.slice(NAME.length));
  return name.trim() !== '' && [article.title, ...article.tags.map((tag) => tag.slug)].some((text) => spaced(text).includes(name));
}

/** Lean of a first feed, before there is any reading to learn from. */
export const ROLES: { key: string; label: string; profile: string; topics: string[] }[] = [
  { key: 'founder', label: 'Founder', profile: 'Founder', topics: ['founder_stories', 'funding', 'venture_capital', 'policy'] },
  { key: 'investor', label: 'Investor', profile: 'Investor', topics: ['funding', 'venture_capital', 'business', 'deeptech'] },
  { key: 'startup', label: 'Working at a startup', profile: 'Startup Professional', topics: ['startup_news', 'technology', 'saas', 'artificial_intelligence'] },
  { key: 'student', label: 'Student', profile: 'Student', topics: ['founder_stories', 'startup_news', 'artificial_intelligence', 'creator_economy'] },
];

export type TopicWeight = { key: string; label: string; weight: number };

const order = (key: string) => { const at = THEMES.findIndex((item) => item.key === key); return at < 0 ? THEMES.length : at; };

const cache = new WeakMap<Story, TopicWeight[]>();

/** What a story is about, strongest subject first. Weights add up to 1. */
export function topicsOf(article: Story): TopicWeight[] {
  const hit = cache.get(article);
  if (hit) return hit;
  const found = new Map<string, TopicWeight>();
  const add = (rawKey: string, label: string, weight: number) => {
    const key = canonical(rawKey);
    if (!key) return;
    const theme = THEMES.find((item) => item.key === key);
    const value = BROAD.has(key) ? weight / 2 : weight;
    const current = found.get(key);
    if (!current || current.weight < value) found.set(key, { key, label: theme?.label ?? label, weight: value });
  };
  article.categories.filter((item) => !PLACEMENT.has(item.slug)).forEach((item) => add(topicKey(item.slug), item.name, 1));
  article.tags.filter((item) => !isNoise(item.slug)).slice(0, 8).forEach((item) => add(topicKey(item.slug), item.name, 0.45));
  const title = spaced(article.title);
  themeWords.forEach(({ theme, words }) => {
    if (words.some((word) => title.includes(word))) add(theme.key, theme.label, 0.8);
  });
  const total = Array.from(found.values()).reduce((sum, item) => sum + item.weight, 0) || 1;
  const result = Array.from(found.values())
    .map((item) => ({ ...item, weight: item.weight / total }))
    .sort((a, b) => b.weight - a.weight || order(a.key) - order(b.key));
  cache.set(article, result);
  return result;
}

export function topicLabel(key: string): string {
  if (isName(key)) return key.slice(NAME.length).replace(/_/g, ' ').replace(/(^| )\w/g, (letter) => letter.toUpperCase());
  return THEMES.find((item) => item.key === key)?.label
    ?? key.replace(/_/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}
