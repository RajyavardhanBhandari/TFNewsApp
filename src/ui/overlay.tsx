import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Animated, Modal, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Article } from '../content/types';
import type { Reason } from '../intelligence/engine';
import { track } from '../intelligence/store';
import { toggleSaved, useSaved } from '../library/saved';
import { enableNotifications, notificationsSupported } from '../notifications/service';
import { preferences, updatePreferences } from '../user/preferences';
import { GUTTER, MAX_WIDTH, useColors } from '../theme';
import { nextStory, stopListening, useListening } from '../reading/listen';
import { Button, Icon, IconButton, Row, T, tap } from './core';
import { Glass } from './light';

type Toast = { id: number; text: string; undo?: () => void };
type State = { toast?: Toast; story?: { article: Article; reason?: Reason; onHide?: () => void }; confirm?: Confirm; offer?: boolean };
type Confirm = { title: string; body: string; action: string; onConfirm: () => void };

let state: State = {};
const listeners = new Set<() => void>();
function update(patch: Partial<State>) { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const read = () => state;

let toastId = 0;
export const showToast = (text: string, undo?: () => void) => update({ toast: { id: ++toastId, text, undo } });
export const openStoryMenu = (article: Article, reason?: Reason, onHide?: () => void) => { tap(); update({ story: { article, reason, onHide } }); };
/** Offers notifications once, after a reader has finished something, so they know what they are saying yes to. */
export function offerNotifications() {
  const { notifications } = preferences.get();
  if (!notificationsSupported || notifications.enabled || notifications.asked) return;
  updatePreferences({ notifications: { ...notifications, asked: true } });
  setTimeout(() => update({ offer: true }), 700);
}
export const askToConfirm = (confirm: Confirm) => update({ confirm });

export function saveStory(article: Article) {
  const saved = toggleSaved(article);
  tap(saved ? 'success' : 'light');
  showToast(saved ? 'Saved to your list' : 'Removed from saved', () => { toggleSaved(article); });
}

export async function shareStory(article: Article) {
  try {
    if (Platform.OS === 'web' && typeof navigator.share !== 'function') {
      await navigator.clipboard.writeText(article.url);
      showToast('Link copied');
      track({ type: 'share', article });
      return;
    }
    const result = await Share.share(Platform.OS === 'ios' ? { message: article.title, url: article.url } : { message: `${article.title}\n${article.url}`, title: article.title });
    if (result.action === Share.sharedAction) track({ type: 'share', article });
  } catch { /* The share sheet was closed. */ }
}

export function moreLike(article: Article) {
  track({ type: 'more', article });
  tap('success');
  showToast('You’ll see more like this');
}

export function lessLike(article: Article, onHide?: () => void) {
  track({ type: 'less', article });
  tap();
  onHide?.();
  showToast('You’ll see less like this');
}

export function Overlays() {
  const { toast, story, confirm, offer } = useSyncExternalStore(subscribe, read, read);
  const saved = useSaved();
  const isSaved = story ? saved.some((item) => item.id === story.article.id) : false;
  const close = () => update({ story: undefined });
  const act = (action: () => void) => () => { close(); action(); };
  return (
    <>
      <Sheet open={Boolean(story)} onClose={close}>
        {story ? (
          <>
            <View style={{ paddingHorizontal: GUTTER, paddingBottom: 8, gap: 4 }}>
              <T v="headline" numberOfLines={2}>{story.article.title}</T>
              {story.reason ? <T v="small" c="muted">Why you’re seeing this: {story.reason.text.charAt(0).toLowerCase() + story.reason.text.slice(1)}</T> : null}
            </View>
            <Row icon={isSaved ? 'bookmark' : 'bookmark-outline'} label={isSaved ? 'Remove from saved' : 'Save for later'} onPress={act(() => saveStory(story.article))} right={<View />} />
            <Row icon="share-outline" label="Share" onPress={act(() => { setTimeout(() => void shareStory(story.article), 350); })} right={<View />} />
            <Row icon="thumbs-up-outline" label="Show more like this" onPress={act(() => moreLike(story.article))} right={<View />} />
            <Row icon="thumbs-down-outline" label="Show less like this" onPress={act(() => lessLike(story.article, story.onHide))} right={<View />} last />
          </>
        ) : null}
      </Sheet>
      <Sheet open={Boolean(confirm)} onClose={() => update({ confirm: undefined })}>
        {confirm ? (
          <View style={{ paddingHorizontal: GUTTER, gap: 8 }}>
            <T v="section">{confirm.title}</T>
            <T c="muted">{confirm.body}</T>
            <Button kind="danger" label={confirm.action} onPress={() => { update({ confirm: undefined }); confirm.onConfirm(); }} style={{ marginTop: 8 }} />
            <Button kind="plain" label="Cancel" onPress={() => update({ confirm: undefined })} />
          </View>
        ) : null}
      </Sheet>
      <Sheet open={Boolean(offer)} onClose={() => update({ offer: undefined })}>
        <View style={{ paddingHorizontal: GUTTER, gap: 8 }}>
          <T v="section">Want to know when there’s more like that?</T>
          <T c="muted">TFN names the story in the message, sends three a day at most, and stays quiet from 10 pm to 8 am. You can change how many in You.</T>
          <Button label="Turn on notifications" onPress={() => { update({ offer: undefined }); void enableNotifications().then((on) => { if (on) showToast('Notifications are on'); }); }} style={{ marginTop: 8 }} />
          <Button kind="plain" label="Not now" onPress={() => update({ offer: undefined })} />
        </View>
      </Sheet>
      <ListeningBar />
      {toast ? <ToastView key={toast.id} toast={toast} /> : null}
    </>
  );
}

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
      <View pointerEvents="box-none" style={styles.sheetWrap}>
        <Glass floating radius={24} style={[styles.sheet, { marginBottom: insets.bottom + 8 }]}>
          <View style={[styles.grabber, { backgroundColor: colors.line }]} />
          {children}
        </Glass>
      </View>
    </Modal>
  );
}

/** Shows what is being read aloud, on every screen, above the tab bar. */
function ListeningBar() {
  const listening = useListening();
  const insets = useSafeAreaInsets();
  if (!listening) return null;
  const more = listening.index + 1 < listening.queue.length;
  return (
    <View pointerEvents="box-none" style={[styles.listening, { bottom: insets.bottom + 88 }]}>
      <Glass floating radius={24} style={styles.listeningPane}>
        <Icon name="volume-medium" size={20} c="amberText" />
        <T v="label" numberOfLines={1} style={{ flex: 1 }}>{listening.queue[listening.index].title}</T>
        {more ? <IconButton name="play-skip-forward" label="Next story" onPress={nextStory} /> : null}
        <IconButton name="close" label="Stop listening" onPress={stopListening} />
      </Glass>
    </View>
  );
}

function ToastView({ toast }: { toast: Toast }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver }).start();
    const timer = setTimeout(() => Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver }).start(() => update({ toast: undefined })), 3_000);
    return () => clearTimeout(timer);
  }, [opacity]);
  return (
    <Animated.View pointerEvents="box-none" style={[styles.toastWrap, { top: insets.top + 64, opacity }]}>
      <View accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: colors.button }]}>
        <T v="label" c="onButton" style={{ flexShrink: 1 }}>{toast.text}</T>
        {toast.undo ? <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { toast.undo?.(); update({ toast: undefined }); }}><T v="label" style={{ color: colors.amber }}>Undo</T></Pressable> : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheetWrap: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 8 },
  sheet: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingTop: 8, paddingBottom: 16 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  listening: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  listeningPane: { width: '100%', maxWidth: 480, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, gap: 8 },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: 24, paddingHorizontal: 24, paddingVertical: 16, maxWidth: 420 },
});
