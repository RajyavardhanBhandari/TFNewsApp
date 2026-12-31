import type { Article } from '../content/types';
import { getArticles } from '../content/wordpress';
import { track } from '../intelligence/store';
import { persisted, useStore } from '../lib/store';
import { currentUserId, supabase } from '../lib/supabase';

/** Saved stories live on the device first, so saving is instant, works offline and needs no account. */
export const saved = persisted<Article[]>('tfn:saved:v1', []);
export const useSaved = () => useStore(saved);

export function toggleSaved(article: Article): boolean {
  const wasSaved = saved.get().some((item) => item.id === article.id);
  saved.set((items) => (wasSaved ? items.filter((item) => item.id !== article.id) : [article, ...items]));
  track({ type: wasSaved ? 'unsave' : 'save', article });
  void push(article.id, !wasSaved).catch(() => undefined);
  return !wasSaved;
}

async function push(articleId: number, keep: boolean) {
  const userId = await currentUserId();
  if (!userId) return;
  if (keep) {
    await supabase.from('saved_articles').upsert({ user_id: userId, article_id: articleId }, { onConflict: 'user_id,article_id', ignoreDuplicates: true });
  } else {
    await supabase.from('saved_articles').delete().eq('user_id', userId).eq('article_id', articleId);
  }
}

export async function syncSaved(userId: string): Promise<void> {
  await saved.ready;
  const { data, error } = await supabase.from('saved_articles').select('article_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(100);
  if (error) return;
  const remote = (data ?? []).map((row) => Number(row.article_id));
  const local = new Set(saved.get().map((item) => item.id));
  const missingHere = remote.filter((id) => !local.has(id));
  const missingThere = [...local].filter((id) => !remote.includes(id));
  if (missingHere.length) {
    const { items } = await getArticles({ ids: missingHere });
    saved.set((current) => [...current, ...items.filter((item) => !current.some((known) => known.id === item.id))]);
  }
  if (missingThere.length) {
    await supabase.from('saved_articles').upsert(
      missingThere.map((id) => ({ user_id: userId, article_id: id })), { onConflict: 'user_id,article_id', ignoreDuplicates: true });
  }
}
