import { useEffect, useState } from 'react';
import { getFollowing } from '../content/feeds';
import type { Article } from '../content/types';
import { persisted, useStore } from '../lib/store';
import { usePreferences } from '../user/preferences';

/** When the reader last opened the notification centre. Newer stories on followed topics count as new. */
export const lastChecked = persisted<number>('tfn:inbox-checked', 0);
const WINDOW = 3 * 86_400_000;

export function useTopicUpdates(): { stories: Article[]; unread: number; loading: boolean } {
  const { interests } = usePreferences();
  const checked = useStore(lastChecked);
  const [stories, setStories] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const keys = interests.map((item) => item.key).join(',');
  useEffect(() => {
    let active = true;
    getFollowing(keys ? keys.split(',') : []).then(({ items }) => {
      if (active) setStories(items.map((item) => item.article).filter((article) => Date.now() - new Date(article.publishedAt).getTime() < WINDOW).slice(0, 15));
    }).catch(() => undefined).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [keys]);
  return { stories, unread: stories.filter((article) => new Date(article.publishedAt).getTime() > checked).length, loading };
}
