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
  { type: 'topic', key: 'funding', label: 'Funding', words: ['funding', 'raises', 'raised', 'series a', 'series b', 'series c', 'seed round', 'pre-seed'] },
  { type: 'topic', key: 'artificial_intelligence', label: 'AI', words: ['ai', 'artificial intelligence', 'genai', 'generative ai', 'llm', 'machine learning'] },
  { type: 'category', key: 'founder_stories', label: 'Founder stories', words: ['founder stories', 'founder first', 'founder journey', 'founders'] },
  { type: 'category', key: 'startup_news', label: 'Startup news', words: ['startup news', 'startup stories', 'startup', 'startups'] },
  { type: 'sector', key: 'fintech', label: 'Fintech', words: ['fintech', 'upi', 'payments', 'neobank', 'lending', 'insurtech'] },
  { type: 'sector', key: 'd2c', label: 'D2C brands', words: ['d2c', 'direct to consumer', 'direct-to-consumer'] },
  { type: 'topic', key: 'venture_capital', label: 'Venture capital', words: ['venture capital', 'vc', 'vcs', 'investors', 'venture fund'] },
  { type: 'sector', key: 'saas', label: 'SaaS', words: ['saas', 'b2b software'] },
  { type: 'sector', key: 'deeptech', label: 'Deeptech', words: ['deeptech', 'deep tech', 'semiconductor', 'spacetech', 'robotics', 'defence', 'drone'] },
  { type: 'sector', key: 'climate', label: 'Climate and EV', words: ['climate', 'cleantech', 'ev', 'evs', 'electric vehicle', 'renewable'] },
  { type: 'sector', key: 'healthtech', label: 'Healthtech', words: ['healthtech', 'health tech', 'biotech', 'medtech', 'healthcare'] },
  { type: 'sector', key: 'consumer', label: 'Consumer', words: ['consumer', 'beauty tech', 'beauty', 'fmcg', 'foodtech', 'quick commerce', 'ecommerce', 'e-commerce'] },
  { type: 'topic', key: 'technology', label: 'Technology', words: ['technology', 'tech'] },
  { type: 'topic', key: 'business', label: 'Business', words: ['business', 'ipo', 'acquisition', 'merger', 'financial news', 'markets'] },
  { type: 'topic', key: 'policy', label: 'Policy', words: ['policy', 'regulation', 'rbi', 'sebi', 'startup india', 'make in india', 'dpiit'] },
  { type: 'sector', key: 'creator_economy', label: 'Creator economy', words: ['creator economy', 'creators', 'influencer'] },
];

/** Categories editors use for placement. They say nothing about what a reader likes. */
const PLACEMENT = new Set(['uncategorized', 'featured', 'news', 'latest', 'trending', 'editors-pick', 'editors-picks', 'top-stories', 'blog', 'home']);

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

export type TopicWeight = { key: string; label: string; weight: number };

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
    const current = found.get(key);
    if (!current || current.weight < weight) found.set(key, { key, label: theme?.label ?? label, weight });
  };
  article.categories.filter((item) => !PLACEMENT.has(item.slug)).forEach((item) => add(topicKey(item.slug), item.name, 1));
  article.tags.slice(0, 8).forEach((item) => add(topicKey(item.slug), item.name, 0.45));
  const title = spaced(article.title);
  themeWords.forEach(({ theme, words }) => {
    if (words.some((word) => title.includes(word))) add(theme.key, theme.label, 0.8);
  });
  const total = Array.from(found.values()).reduce((sum, item) => sum + item.weight, 0) || 1;
  const result = Array.from(found.values())
    .map((item) => ({ ...item, weight: item.weight / total }))
    .sort((a, b) => b.weight - a.weight);
  cache.set(article, result);
  return result;
}

export function topicLabel(key: string): string {
  return THEMES.find((item) => item.key === key)?.label
    ?? key.replace(/_/g, ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}
