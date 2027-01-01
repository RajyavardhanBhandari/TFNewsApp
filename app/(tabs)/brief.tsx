import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { briefFrom, getArticles, type Article } from '../../src/content';
import { getNotes, type Notes } from '../../src/content/notes';
import { deal, emptyLog, isNew, markDone, type BriefLog } from '../../src/intelligence/deck';
import type { Ranked } from '../../src/intelligence/engine';
import { answer, brain, reader, track } from '../../src/intelligence/store';
import { persisted } from '../../src/lib/store';
import { listen, stopListening, useListening } from '../../src/reading/listen';
import { useSaved } from '../../src/library/saved';
import { GUTTER, type, useColors } from '../../src/theme';
import { Button, FeedSkeleton, IconButton, Notice, Page, Press, SignalLine, T, tap } from '../../src/ui/core';
import { useCard } from '../../src/ui/light';
import { saveStory, shareStory } from '../../src/ui/overlay';
import { Photo, StoryMeta, useOpenStory } from '../../src/ui/stories';
import { preferences, usePreferences } from '../../src/user/preferences';

type Choice = 'more' | 'less' | 'skip';
type Handle = { leave: (choice: Choice, axis?: 'x' | 'y') => void };

const briefLog = persisted<BriefLog>('tfn:brief:v1', emptyLog());
const AHEAD = 4;
const PAGE = 40;

/** The brief: one short story at a time, with an end. Every answer teaches the feed. */
export default function Brief() {
  const router = useRouter();
  const listening = useListening();
  const { learning } = usePreferences();
  const [cards, setCards] = useState<Ranked[]>([]);
  const [bodies, setBodies] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, Notes>>({});
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [older, setOlder] = useState(false);
  const [answered, setAnswered] = useState(0);
  const [height, setHeight] = useState(0);
  const [undo, setUndo] = useState<{ item: Ranked; back: () => void }>();
  const pool = useRef<Article[]>([]);
  const page = useRef(0);
  const more = useRef(true);
  const busy = useRef(false);
  const top = useRef<Handle>(null);
  const focused = useRef(false);
  const since = useRef(Date.now());
  const asked = useRef(new Set<number>());

  const order = useCallback((keep?: Ranked) => deal({
    stories: pool.current, log: briefLog.get(), ...reader(), keep,
  }), []);

  const load = useCallback(async (refresh = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await Promise.all([briefLog.ready, brain.ready, preferences.ready]);
      if (refresh) { page.current = 0; more.current = true; pool.current = []; }
      // Lists are light, so look far enough back for a real choice.
      let waiting = 0;
      for (let turn = 0; turn < 4 && more.current && waiting < 30; turn += 1) {
        const result = await getArticles({ page: page.current + 1, perPage: PAGE, refresh });
        page.current += 1;
        more.current = result.hasNextPage;
        const known = new Set(pool.current.map((item) => item.id));
        pool.current = [...pool.current, ...result.items.filter((item) => !known.has(item.id))];
        waiting = order().length;
      }
      setCards((current) => order(refresh ? undefined : current[0]));
      setState('ready');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Stories could not be loaded.');
      setState((current) => (current === 'ready' ? current : 'error'));
    } finally {
      busy.current = false;
    }
  }, [order]);
  useEffect(() => { void load(); }, [load]);

  // Fetch the text of the next few cards only.
  useEffect(() => {
    const ids = cards.slice(0, AHEAD).map((item) => item.article.id).filter((id) => !asked.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => asked.current.add(id));
    getNotes(ids).then((found) => setNotes((current) => ({ ...current, ...found }))).catch(() => undefined);
    getArticles({ ids, withBody: true })
      .then(({ items }) => setBodies((current) => ({ ...current, ...Object.fromEntries(items.map((item) => [item.id, item.html])) })))
      .catch(() => ids.forEach((id) => asked.current.delete(id)));
  }, [cards]);

  const first = cards[0];
  const now = Date.now();
  const left = cards.filter((item) => isNew(item.article, now)).length;
  const caughtUp = state === 'ready' && !older && left === 0;
  const current = caughtUp ? undefined : first;

  const commit = (choice: Choice) => {
    if (!current) return;
    const { article, reason } = current;
    const log = briefLog.get();
    let takeBack: (() => void) | undefined;
    if (choice === 'skip') track({ type: 'impression', article, ms: Date.now() - since.current });
    else {
      takeBack = answer(choice, article, reason?.kind === 'explore');
      setAnswered((count) => count + 1);
    }
    briefLog.set(markDone(log, article.id, Date.now()));
    setUndo({ item: current, back: () => { takeBack?.(); briefLog.set(log); } });
    since.current = Date.now();
    // The card underneath is already in view, so it stays. The rest follow the new answer.
    const next = order(cards[1]);
    setCards(next);
    if (next.length < 12 && more.current) void load();
  };

  const takeBack = () => {
    if (!undo) return;
    tap();
    undo.back();
    setCards(order(undo.item));
    if (!isNew(undo.item.article, Date.now())) setOlder(true);
    setUndo(undefined);
    since.current = Date.now();
  };

  // Coming back after a while should start with what is new.
  const away = useRef(0);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    since.current = Date.now();
    if (away.current && Date.now() - away.current > 30 * 60_000) { setOlder(false); setUndo(undefined); void load(true); }
    return () => { focused.current = false; away.current = Date.now(); };
  }, [load]));

  useWebControls(focused, top);

  const hint = !learning ? 'Learning is off, so answers only hide stories.' : answered < 3 ? 'Swipe right or up if you’re interested, left or down if not.' : '';

  return (
    <Page padded bar={(
      <View style={styles.top}>
        <T v="section" accessibilityRole="header" style={{ flex: 1 }}>Brief</T>
        {current ? <T v="meta" c="muted">{left ? `${left} new` : 'Older stories'}</T> : null}
        {current ? <IconButton name={listening ? 'stop-circle' : 'headset-outline'} label={listening ? 'Stop listening' : 'Listen to your brief'} active={Boolean(listening)} onPress={() => (listening ? stopListening() : listen(cards.slice(0, left || 10).map((item) => item.article), true))} /> : null}
        {undo ? <IconButton name="arrow-undo-outline" label="Undo last card" onPress={takeBack} /> : null}
      </View>
    )}>
      <View style={{ flex: 1 }} onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}>
        {state === 'loading' ? <FeedSkeleton /> : null}
        {state === 'error' ? <Notice icon="cloud-offline-outline" title="Your brief didn’t load" body={error} action="Try again" onAction={() => { setState('loading'); void load(true); }} /> : null}
        {caughtUp || (state === 'ready' && !first) ? (
          <Notice
            icon="checkmark-done-outline" title="You’re up to date"
            body={first ? 'You’ve seen this week’s stories. Keep going with older ones picked for you.' : 'You’ve been through every story. New ones land through the week.'}
            action={first ? 'Keep swiping' : 'Check again'} onAction={() => { if (first) { setOlder(true); since.current = Date.now(); } else void load(true); }}
            second="See what TFN has learned" onSecond={() => router.push('/account/intelligence')}
          />
        ) : null}
        {current && height ? (
          <>
            {cards.slice(0, 2).reverse().map((item) => (
              <Card
                key={item.article.id} ref={item === current ? top : undefined} item={item} html={bodies[item.article.id]} summary={notes[item.article.id]?.summary}
                front={item === current} height={height - (hint ? 32 : 0)} onLeave={commit}
              />
            ))}
            {hint ? <T v="meta" c="muted" style={styles.hint}>{hint}</T> : null}
          </>
        ) : null}
      </View>
    </Page>
  );
}

function Card({ item, html, summary, front, height, onLeave, ref }: { item: Ranked; html?: string; summary?: string; front: boolean; height: number; onLeave: (choice: Choice) => void; ref?: Ref<Handle> }) {
  const { article, reason } = item;
  const colors = useColors();
  const card = useCard();
  const { width, fontScale } = useWindowDimensions();
  const line = type.brief.lineHeight! * (Platform.OS === 'web' ? 1 : Math.min(fontScale, 1.6));
  const open = useOpenStory();
  const saved = useSaved().some((other) => other.id === article.id);
  const pan = useRef(new Animated.ValueXY()).current;
  // How far the card leans towards an answer: above zero is interested, below is not.
  const lean = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const along = useRef<'x' | 'y'>('x');
  const gone = useRef(false);
  const [lines, setLines] = useState<number>();
  // Browsers send a click at the end of a drag. That is not a tap on the story.
  const dragged = useRef(0);
  const read = () => { if (!gone.current && Date.now() - dragged.current > 250) open(article); };
  const calm = useReducedMotion();
  const roomy = height > 560;
  // Leave out words rather than cut a sentence on a small phone.
  // An approved summary when there is one, otherwise the story's own opening sentences.
  const brief = useMemo(() => (summary && roomy ? summary : briefFrom(html ?? '', article.excerpt, height > 700 ? 60 : roomy ? 48 : 32)), [summary, html, article, roomy, height]);
  const test = reason?.kind === 'explore';

  const leave = (choice: Choice) => {
    if (gone.current) return;
    gone.current = true;
    if (choice !== 'skip') tap(choice === 'more' ? 'success' : 'light');
    if (calm) { onLeave(choice); return; }
    // A skip says nothing about the story, so it fades instead of leaving in a direction that means something.
    if (choice === 'skip') { Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: false }).start(() => onLeave(choice)); return; }
    const sign = choice === 'more' ? 1 : -1;
    const to = along.current === 'y' ? { x: 0, y: -sign * height * 1.2 } : { x: sign * Math.min(width, 800) * 1.3, y: 24 };
    Animated.timing(pan, { toValue: to, duration: 220, useNativeDriver: false }).start(() => onLeave(choice));
  };
  useImperativeHandle(ref, () => ({ leave: (choice, axis = 'x') => { along.current = axis; leave(choice); } }));

  // The responder is made once, so it reads the latest function from here.
  const latest = useRef(leave);
  latest.current = leave;
  const active = useRef(front);
  active.current = front;
  const settle = () => {
    Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 7, useNativeDriver: false }).start();
    Animated.timing(lean, { toValue: 0, duration: 120, useNativeDriver: false }).start();
  };
  const responder = useRef(PanResponder.create({
    // A tap still opens the story. Only a clear movement moves the card.
    onMoveShouldSetPanResponderCapture: (_event, { dx, dy }) => active.current && !gone.current && (Math.abs(dx) > 8 || Math.abs(dy) > 8),
    onPanResponderMove: (_event, { dx, dy }) => {
      dragged.current = Date.now();
      const sideways = Math.abs(dx) > Math.abs(dy);
      pan.setValue(sideways ? { x: dx, y: dy / 4 } : { x: dx / 4, y: dy });
      lean.setValue(sideways ? dx : -dy);
    },
    onPanResponderRelease: (_event, { dx, dy, vx, vy }) => {
      dragged.current = Date.now();
      const sideways = Math.abs(dx) > Math.abs(dy);
      // Right and up mean interested. Left and down mean not interested.
      const far = sideways ? dx : -dy;
      const speed = sideways ? vx : -vy;
      along.current = sideways ? 'x' : 'y';
      if (Math.abs(far) > 96 || (Math.abs(far) > 32 && Math.abs(speed) > 0.5 && speed * far > 0)) latest.current(far > 0 ? 'more' : 'less');
      else settle();
    },
    onPanResponderTerminate: () => settle(),
  })).current;

  const rotate = pan.x.interpolate({ inputRange: [-400, 400], outputRange: ['-8deg', '8deg'], extrapolate: 'clamp' });
  const yes = lean.interpolate({ inputRange: [16, 96], outputRange: [0, 1], extrapolate: 'clamp' });
  const no = lean.interpolate({ inputRange: [-96, -16], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <Animated.View
      {...responder.panHandlers} pointerEvents={front ? 'auto' : 'none'} aria-hidden={!front} importantForAccessibility={front ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!front}
      style={[styles.slot, { height, opacity: fade, transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate }] }]}
    >
      <View style={[card, styles.card, { backgroundColor: colors.background }]}>
        <Press accessibilityRole="link" accessibilityLabel={`${test ? `${reason?.text}. ` : ''}${article.title}. ${brief}`} accessibilityHint="Opens the full story" onPress={read} style={{ flex: 1, overflow: 'hidden' }}>
          {/* TFN photos carry words, so show them whole wherever there is room. */}
          {roomy ? <Photo image={article.image} ratio={16 / 9} radius={0} /> : <View style={{ height: Math.round(height * 0.22) }}><Photo image={article.image} ratio={0} radius={0} fill /></View>}
          <View style={styles.copy}>
            {test ? <View style={styles.test}><SignalLine progress={1} track={false} height={3} style={{ width: 24 }} /><T v="meta" c="amberText">{reason?.text}</T></View> : <StoryMeta article={article} />}
            <T v="lead" numberOfLines={4}>{article.title}</T>
            {/* A long headline leaves less room, so end on a whole line. */}
            <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(event) => setLines(Math.max(1, Math.floor((event.nativeEvent.layout.height + 1) / line)))}>
              <T v="brief" numberOfLines={lines}>{brief}</T>
            </View>
          </View>
        </Press>
        <View style={styles.links}>
          <Press accessibilityRole="link" onPress={read} style={styles.link}><T v="label" c="amberText">Read full story</T></Press>
          <View style={{ flex: 1 }} />
          <IconButton name={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? 'Remove from saved' : 'Save story'} active={saved} onPress={() => saveStory(article)} />
          <IconButton name="share-outline" label="Share story" onPress={() => void shareStory(article)} />
          <IconButton name="play-skip-forward-outline" label="Skip to the next story" onPress={() => leave('skip')} />
        </View>
        <View style={[styles.actions, { borderTopColor: colors.line }]}>
          <Button kind="secondary" label="Not interested" onPress={() => { along.current = 'x'; leave('less'); }} style={styles.action} />
          <Button label="Interested" onPress={() => { along.current = 'x'; leave('more'); }} style={styles.action} />
        </View>
      </View>
      <Animated.View pointerEvents="none" style={[styles.stamp, { left: 32, opacity: yes, backgroundColor: colors.button }]}><T v="label" c="onButton">Interested</T></Animated.View>
      <Animated.View pointerEvents="none" style={[styles.stamp, { right: 32, opacity: no, backgroundColor: colors.background }]}><T v="label">Not interested</T></Animated.View>
    </Animated.View>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => subscription.remove();
  }, []);
  return reduced;
}

/** In a browser, arrow keys and two-finger scrolling do what a swipe does. */
function useWebControls(focused: { current: boolean }, top: { current: Handle | null }) {
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    let quietUntil = 0;
    const key = (event: KeyboardEvent) => {
      const choice = ({ ArrowRight: 'more', ArrowLeft: 'less', ArrowUp: 'more', ArrowDown: 'less' } as Record<string, Choice>)[event.key];
      if (focused.current && choice) top.current?.leave(choice, event.key === 'ArrowUp' || event.key === 'ArrowDown' ? 'y' : 'x');
    };
    const wheel = (event: WheelEvent) => {
      const { deltaX, deltaY, timeStamp } = event;
      const size = Math.max(Math.abs(deltaX), Math.abs(deltaY));
      if (!focused.current || size < 4) return;
      // One flick sends many events. Wait until it has died down before the next card.
      const settled = timeStamp > quietUntil;
      if (settled && size < 24) return;
      quietUntil = Math.max(quietUntil, timeStamp + (settled ? 700 : 150));
      if (!settled) return;
      const sideways = Math.abs(deltaX) > Math.abs(deltaY);
      top.current?.leave((sideways ? deltaX < 0 : deltaY > 0) ? 'more' : 'less', sideways ? 'x' : 'y');
    };
    window.addEventListener('keydown', key);
    window.addEventListener('wheel', wheel, { passive: true });
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('wheel', wheel); };
  }, [focused, top]);
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: GUTTER, paddingRight: 8, height: 56 },
  slot: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: GUTTER, paddingVertical: 8, userSelect: 'none' },
  card: { flex: 1, overflow: 'hidden' },
  copy: { flex: 1, padding: 16, gap: 8, overflow: 'hidden' },
  test: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  links: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 8 },
  link: { minHeight: 48, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  action: { flex: 1, paddingHorizontal: 8 },
  stamp: { position: 'absolute', top: 128, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 24 },
  hint: { position: 'absolute', bottom: 4, left: GUTTER, right: GUTTER, textAlign: 'center' },
});
