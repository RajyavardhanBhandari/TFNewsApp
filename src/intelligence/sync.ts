import AsyncStorage from '@react-native-async-storage/async-storage';
import { currentUserId, supabase } from '../lib/supabase';
import { preferences } from '../user/preferences';
import { currentScore, topTopics, type Signal } from './engine';
import { topicsOf } from './topics';

/**
 * Sends reading signals to the reader's own account, in small batches and only
 * while they are signed in with learning on. The on-device engine never waits for this.
 */
type EventRow = { content_id: number; event_type: string; active_ms: number; depth: number; topics: string[]; created_at: string };

const KEY = 'tfn:signal-queue';
const LIMIT = 200;
let queue: EventRow[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const restored = AsyncStorage.getItem(KEY).then((raw) => { if (raw) queue = [...JSON.parse(raw) as EventRow[], ...queue].slice(-LIMIT); }).catch(() => undefined);

/** These three also feed the notification service that is already live. */
const LEGACY: Partial<Record<Signal['type'], string>> = { open: 'article_opened', more: 'right_swipe', less: 'left_swipe' };

export function queueSignal(signal: Signal) {
  // Short impressions are only useful on the device.
  if (signal.type === 'impression' && signal.ms < 3_500) return;
  queue = [...queue, {
    content_id: signal.article.id,
    event_type: signal.type,
    active_ms: 'ms' in signal ? Math.round(Math.min(signal.ms, 3_600_000)) : 0,
    depth: 'depth' in signal ? Math.round(signal.depth * 100) / 100 : 0,
    topics: topicsOf(signal.article).slice(0, 5).map((topic) => topic.key),
    created_at: new Date().toISOString(),
  }].slice(-LIMIT);
  void AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => undefined);
  const legacy = LEGACY[signal.type];
  if (legacy) void sendLegacy(signal.article.id, legacy);
  clearTimeout(timer);
  timer = setTimeout(() => { void flush(); }, 8_000);
}

/** Takes back the reader's last answer, whether or not it has been sent yet. */
export async function unqueueSignal(type: 'more' | 'less', contentId: number) {
  const index = queue.findLastIndex((row) => row.event_type === type && row.content_id === contentId);
  if (index >= 0) {
    queue = queue.filter((_row, at) => at !== index);
    void AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => undefined);
  }
  const userId = await currentUserId();
  if (!userId) return;
  await Promise.all([
    index < 0 ? supabase.from('reading_events').delete().eq('user_id', userId).eq('content_id', contentId).eq('event_type', type) : undefined,
    supabase.from('user_content_signals').update({ is_active: false, undone_at: new Date().toISOString() })
      .eq('user_id', userId).eq('content_id', contentId).eq('signal_type', LEGACY[type]!).eq('is_active', true),
  ]);
}

async function sendLegacy(contentId: number, type: string) {
  const userId = await currentUserId();
  if (userId) await supabase.from('user_content_signals').insert({ user_id: userId, content_id: contentId, signal_type: type });
}

export async function flush(): Promise<void> {
  await restored;
  const userId = await currentUserId();
  if (!userId || !queue.length || !preferences.get().learning) return;
  const batch = queue;
  const { error } = await supabase.from('reading_events').insert(batch.map((row) => ({ ...row, user_id: userId })));
  if (error) return;
  queue = queue.slice(batch.length);
  void AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => undefined);
  await pushProfile(userId);
}

async function pushProfile(userId: string) {
  const { brain } = await import('./store');
  const now = Date.now();
  const rows = topTopics(brain.get(), now, 30).map((topic) => ({
    user_id: userId, topic_key: topic.key, label: topic.label, score: Math.round(topic.score * 100) / 100,
    active_ms: Math.round(topic.ms), updated_at: new Date(now).toISOString(),
  }));
  if (rows.length) await supabase.from('user_topic_affinity').upsert(rows, { onConflict: 'user_id,topic_key' });
}

/** On a new phone, start from what the account already knows. */
export async function syncIntelligence(): Promise<void> {
  const userId = await currentUserId();
  if (!userId || !preferences.get().learning) return;
  const { brain } = await import('./store');
  await brain.ready;
  const { data, error } = await supabase.from('user_topic_affinity').select('topic_key,label,score,active_ms,updated_at').eq('user_id', userId);
  if (error) return;
  const now = Date.now();
  brain.set((current) => {
    const topics = { ...current.topics };
    let added = 0;
    for (const row of data ?? []) {
      const remote = { label: row.label as string, score: Number(row.score), ms: Number(row.active_ms), at: new Date(row.updated_at as string).getTime() };
      if (currentScore(remote, now) > currentScore(topics[row.topic_key], now)) { topics[row.topic_key] = remote; added += 1; }
    }
    return added ? { ...current, topics, signals: Math.max(current.signals, added * 3) } : current;
  });
  await flush();
}

export async function eraseServerIntelligence(): Promise<void> {
  queue = [];
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
  const userId = await currentUserId();
  if (!userId) return;
  const results = await Promise.all(['reading_events', 'user_topic_affinity', 'user_content_signals'].map(
    (table) => supabase.from(table).delete().eq('user_id', userId)));
  // A table that does not exist yet has nothing to erase.
  const failed = results.find(({ error }) => error && !['42P01', 'PGRST205'].includes(error.code));
  if (failed) throw new Error('Your device was cleared, but your account copy was not. Check your connection and try again.');
}

/** Story ids most read by all TFN readers in the last days. Empty until enough people have read. */
export async function getMostRead(): Promise<number[]> {
  try {
    const { data, error } = await supabase.rpc('most_read', { p_days: 3, p_limit: 20 });
    return error ? [] : (data as { content_id: number }[]).map((row) => Number(row.content_id));
  } catch {
    return [];
  }
}
