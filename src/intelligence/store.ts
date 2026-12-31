import { useSyncExternalStore } from 'react';
import type { Article } from '../content/types';
import { persisted, useStore } from '../lib/store';
import { preferences } from '../user/preferences';
import { emptyBrain, forgetTopic, learn, type Brain, type Signal } from './engine';
import { ROLES } from './topics';
import { queueSignal, unqueueSignal } from './sync';

export const brain = persisted<Brain>('tfn:intelligence:v1', emptyBrain(), (saved) => {
  const value = saved as Brain;
  return value?.version === 1 ? { ...emptyBrain(), ...value } : emptyBrain();
});

export const useBrain = () => useStore(brain);

/** The single entry point for anything a reader does with a story. Does nothing when learning is off. */
export function track(signal: Signal) {
  // "Show less" is an instruction, so it hides the story even when learning is off.
  if (!preferences.get().learning) {
    if (signal.type === 'less') brain.set((current) => ({ ...current, hidden: { ...current.hidden, [signal.article.id]: Date.now() } }));
    return;
  }
  brain.set((current) => learn(current, signal, Date.now()));
  queueSignal(signal);
}

/** What ranking needs to know about this reader. */
export function reader() {
  const { interests, role } = preferences.get();
  return { brain: brain.get(), interests: interests.map((item) => item.key), lean: ROLES.find((item) => item.key === role)?.topics, now: Date.now() };
}

/** Records an answer and returns a function that takes it back. */
export function answer(type: 'more' | 'less', article: Article, test: boolean): () => void {
  const before = brain.get();
  track({ type, article, test });
  return () => { brain.set(before); void unqueueSignal(type, article.id).catch(() => undefined); };
}

export const removeTopic = (key: string) => brain.set((current) => forgetTopic(current, key));
export const resetBrain = () => brain.set(emptyBrain());

/** Where someone stopped in a story, for "Continue reading". */
export type HistoryItem = { article: Article; depth: number; at: number };
export const history = persisted<HistoryItem[]>('tfn:history:v1', []);
export const useHistory = () => useStore(history);

export function rememberRead(article: Article, depth: number) {
  if (!preferences.get().learning) return;
  history.set((items) => {
    const previous = items.find((item) => item.article.id === article.id);
    const entry = { article: { ...article, html: '' }, depth: Math.max(depth, previous?.depth ?? 0), at: Date.now() };
    return [entry, ...items.filter((item) => item !== previous)].slice(0, 60);
  });
}
export const clearHistory = () => history.set([]);

/** Only changes when a story is opened, so feeds do not re-render on every scroll signal. */
export const useOpened = () => useSyncExternalStore(brain.subscribe, () => brain.get().opened, () => brain.get().opened);
