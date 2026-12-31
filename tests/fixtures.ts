import type { Article } from '../src/content/types';

export const NOW = new Date('2026-12-31T09:00:00+05:30').getTime();

let nextId = 1;
export function story(title: string, category: string, hoursAgo = 5, tags: string[] = []): Article {
  const id = nextId++;
  return {
    id, title, slug: `story-${id}`, url: `https://example.test/story-${id}`, excerpt: '', html: '',
    publishedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(), updatedAt: '',
    categories: category ? [{ id: 1, name: category, slug: category.toLowerCase().replace(/ /g, '-') }] : [],
    tags: tags.map((name, index) => ({ id: index, name, slug: name.toLowerCase().replace(/ /g, '-') })),
  };
}
