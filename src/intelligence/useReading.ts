import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { Article } from '../content/types';
import { wordCount } from '../content/text';
import { rememberRead, track } from './store';

/** Without a scroll or touch for this long, the reader has probably put the phone down. */
const IDLE_MS = 45_000;

/**
 * Measures real reading: time counts only while the story is in front, the app is
 * open and the reader is active. Depth is how far through the body they got.
 */
export function useReading(article: Article | undefined, onRead?: () => void) {
  const session = useRef({ active: 0, since: 0, lastTouch: 0, depth: 0, reported: false });
  const body = useRef({ top: 0, height: 0, viewport: 0 });
  const latest = useRef(article);
  latest.current = article;
  const [progress, setProgress] = useState(0);

  const settle = () => {
    const s = session.current;
    const now = Date.now();
    if (s.since) s.active += Math.max(0, Math.min(now, s.lastTouch + IDLE_MS) - s.since);
    s.since = 0;
  };
  const resume = () => { const now = Date.now(); session.current.since = now; session.current.lastTouch = now; };

  const report = () => {
    settle();
    const s = session.current;
    const story = latest.current;
    if (!story?.html) return;
    // A quick look back at a story already counted is not a bounce.
    if (!s.reported || s.active >= 5_000) {
      track({ type: 'read', article: story, ms: s.active, depth: s.depth, expectedMs: (wordCount(story.html) / 220) * 60_000 });
      if (s.active >= 5_000) rememberRead(story, s.depth);
      if (s.active >= 10_000 && s.depth > 0.6) onRead?.();
      s.reported = true;
      s.active = 0;
    }
  };

  const loaded = Boolean(article?.html);
  useFocusEffect(useCallback(() => {
    if (!loaded) return undefined;
    resume();
    const subscription = AppState.addEventListener('change', (state) => (state === 'active' ? resume() : report()));
    return () => { subscription.remove(); report(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]));

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    const s = session.current;
    const now = Date.now();
    if (s.since && now - s.lastTouch > IDLE_MS) { settle(); s.since = now; }
    s.lastTouch = now;
    body.current.viewport = layoutMeasurement.height;
    const { top, height } = body.current;
    if (!height) return;
    const depth = Math.min(1, Math.max(0, (contentOffset.y + layoutMeasurement.height - top) / height));
    if (contentOffset.y > 0) s.depth = Math.max(s.depth, depth);
    setProgress(contentOffset.y <= 0 ? 0 : depth);
  };
  const onBodyLayout = (event: LayoutChangeEvent) => { body.current.top = event.nativeEvent.layout.y; body.current.height = event.nativeEvent.layout.height; };
  return { onScroll, onBodyLayout, progress };
}
