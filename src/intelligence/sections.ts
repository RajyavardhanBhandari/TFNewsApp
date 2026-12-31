import type { Category } from '../content/types';
import { canonical, isPlacement, THEMES, topicKey } from './topics';

export type SiteSection = { key: string; label: string; ids: string };
/** Website sections about the same subject, such as "Funding" and "Funding News", become one. */
export function mergeSections(categories: Category[]): SiteSection[] {
  const merged = new Map<string, SiteSection>();
  for (const item of categories) {
    if (isPlacement(item.slug)) continue;
    const key = canonical(topicKey(item.slug));
    const current = merged.get(key);
    if (current) current.ids += `,${item.id}`;
    else merged.set(key, { key, label: THEMES.find((theme) => theme.key === key)?.label ?? item.name, ids: String(item.id) });
  }
  return [...merged.values()];
}
