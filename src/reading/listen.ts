import * as Speech from 'expo-speech';
import { useSyncExternalStore } from 'react';
import { briefFrom } from '../content/text';
import type { Article } from '../content/types';
import { getArticle } from '../content/wordpress';
import { say, spokenText } from './speech';

/** Reads stories aloud with the phone's own voice, so it is free and needs no account. */
type Listening = { queue: Article[]; index: number; short: boolean };
let state: Listening | undefined;
/** Goes up with every start and stop, so a late callback from an old story is ignored. */
let turn = 0;
const listeners = new Set<() => void>();
const set = (next: Listening | undefined) => { state = next; listeners.forEach((listener) => listener()); };

export const useListening = () => useSyncExternalStore(
  (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => state, () => state);

export function listen(queue: Article[], short = false) {
  if (!queue.length) return;
  void play({ queue, index: 0, short });
}

export function stopListening() { turn += 1; set(undefined); void Speech.stop().catch(() => undefined); }
export const nextStory = () => (state && state.index + 1 < state.queue.length ? void play({ ...state, index: state.index + 1 }) : stopListening());

async function play(next: Listening) {
  turn += 1;
  const mine = turn;
  set(next);
  await Speech.stop().catch(() => undefined);
  const article = next.queue[next.index];
  const full = article.html ? article : await getArticle(article.id).catch(() => article);
  if (mine !== turn) return;
  const lines = [say(`${article.title}.`), ...(next.short ? [say(briefFrom(full.html, article.excerpt))] : spokenText(full.html))];
  lines.forEach((line, index) => Speech.speak(line.slice(0, 3_900), {
    language: 'en-IN',
    onDone: index === lines.length - 1 ? () => { if (mine === turn) nextStory(); } : undefined,
    onError: () => { if (mine === turn) stopListening(); },
  }));
}
