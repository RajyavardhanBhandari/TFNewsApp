import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getArticles } from '../content/wordpress';
import { favouriteHour, rank } from '../intelligence/engine';
import { brain, history } from '../intelligence/store';
import { currentUserId, supabase } from '../lib/supabase';
import { preferences, updatePreferences } from '../user/preferences';
import { persisted } from '../lib/store';
import { planNotifications, serverLimit } from './plan';

export const notificationsSupported = Platform.OS === 'ios' || Platform.OS === 'android';
const TOKEN_KEY = 'tfn:expo-push-token';
const CHANNEL = 'default';
const nudged = persisted<{ at: number }>('tfn:nudged', { at: 0 });

if (notificationsSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Shows the system permission prompt if needed. Returns whether TFN may send notifications. */
export async function enableNotifications(): Promise<boolean> {
  if (!notificationsSupported) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'News and briefs', importance: Notifications.AndroidImportance.DEFAULT });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  setEnabled(permission.granted);
  void savePace();
  if (permission.granted) await Promise.allSettled([scheduleBriefs(), registerPushDevice(true)]);
  return permission.granted;
}

export async function disableNotifications(): Promise<void> {
  setEnabled(false);
  void savePace();
  if (!notificationsSupported) return;
  await Promise.allSettled([scheduleBriefs(), unregisterPushDevice()]);
}

function setEnabled(enabled: boolean) {
  updatePreferences({ notifications: { ...preferences.get().notifications, enabled } });
}

let scheduling: Promise<void> = Promise.resolve();

/** Replaces every scheduled brief with a fresh plan. Runs when the app opens, closes or settings change. */
export function scheduleBriefs(): Promise<void> {
  if (!notificationsSupported) return Promise.resolve();
  scheduling = scheduling.then(async () => {
    await Promise.all([brain.ready, preferences.ready, history.ready, nudged.ready]);
    const { notifications, interests, learning } = preferences.get();
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!notifications.enabled || !(await Notifications.getPermissionsAsync()).granted) return;
    const now = Date.now();
    // Name real, unread stories. Offline, the briefs fall back to words that promise nothing.
    const recent = await getArticles({ perPage: 40 }).then((page) => page.items).catch(() => []);
    const { opened } = brain.get();
    const stories = rank({ articles: recent, brain: brain.get(), interests: interests.map((item) => item.key), now })
      .map((item) => item.article).filter((article) => !opened[article.id]);
    const plan = planNotifications({
      now, prefs: notifications, stories, nudgedAt: nudged.get().at || undefined,
      morningHour: learning ? favouriteHour(brain.get(), 5, 11) : undefined,
      eveningHour: learning ? favouriteHour(brain.get(), 16, 22) : undefined,
      unfinished: history.get()[0],
    });
    const nudge = plan.find((item) => item.id === 'tfn-unfinished');
    if (nudge) nudged.set({ at: nudge.at });
    else if (nudged.get().at > now) nudged.set({ at: 0 });
    for (const item of plan) {
      await Notifications.scheduleNotificationAsync({
        identifier: item.id,
        content: { title: item.title, body: item.body, data: { deepLink: item.url } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: CHANNEL },
      });
    }
  }).catch(() => undefined);
  return scheduling;
}

/** Tells the server how much it may send. The phone's own briefs are already taken off. */
export async function savePace(): Promise<void> {
  const userId = await currentUserId();
  if (!userId) return;
  const { notifications } = preferences.get();
  await supabase.from('profiles').update({ push_daily_limit: serverLimit(notifications), push_big_news_only: notifications.pace === 'big' }).eq('id', userId);
}

export type PushStatus = 'registered' | 'unsupported' | 'signed-out' | 'not-configured' | 'failed';

/** Connects this phone to TFN's server notifications (breaking news, funding, followed topics). */
export async function registerPushDevice(permissionJustGranted: boolean): Promise<PushStatus> {
  if (!notificationsSupported || !Device.isDevice) return 'unsupported';
  if (!permissionJustGranted && !(preferences.get().notifications.enabled && (await Notifications.getPermissionsAsync()).granted)) return 'unsupported';
  const userId = await currentUserId();
  if (!userId) return 'signed-out';
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return 'not-configured';
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.from('push_devices').upsert(
      { user_id: userId, expo_push_token: token, platform: Platform.OS, last_seen_at: new Date().toISOString(), disabled_at: null },
      { onConflict: 'expo_push_token' },
    );
    if (error) return 'failed';
    await AsyncStorage.setItem(TOKEN_KEY, token);
    await savePace();
    return 'registered';
  } catch {
    return 'failed';
  }
}

export async function unregisterPushDevice(): Promise<void> {
  const [userId, token] = await Promise.all([currentUserId(), AsyncStorage.getItem(TOKEN_KEY)]);
  if (!userId || !token) return;
  const { error } = await supabase.from('push_devices').update({ disabled_at: new Date().toISOString() }).eq('user_id', userId).eq('expo_push_token', token);
  if (!error) await AsyncStorage.removeItem(TOKEN_KEY);
}

export const CATEGORIES = [
  { key: 'breaking', label: 'Breaking news', description: 'Only the big ones' },
  { key: 'important', label: 'Editors’ picks', description: 'Stories the TFN team thinks you should not miss' },
  { key: 'funding', label: 'Funding', description: 'New rounds and who backed them' },
  { key: 'radar', label: 'Topics you follow', description: 'New stories as they are published' },
  { key: 'personalized', label: 'Picked for you', description: 'Based on what you read' },
] as const;
export type CategoryKey = (typeof CATEGORIES)[number]['key'];

export async function getPushPreferences(): Promise<Record<string, boolean>> {
  const userId = await currentUserId();
  if (!userId) return {};
  const { data } = await supabase.from('notification_preferences').select('category,push_enabled').eq('user_id', userId);
  return Object.fromEntries((data ?? []).map((row) => [row.category, row.push_enabled]));
}

export async function setPushPreference(category: CategoryKey, enabled: boolean): Promise<void> {
  const userId = await currentUserId();
  if (!userId) return;
  const { error } = await supabase.from('notification_preferences').upsert(
    { user_id: userId, category, push_enabled: enabled, updated_at: new Date().toISOString() }, { onConflict: 'user_id,category' });
  if (error) throw new Error('That change was not saved. Check your connection and try again.');
}

export type InboxItem = { id: string; title: string; body: string; url: string; at: string; unread: boolean };

export async function getInbox(): Promise<InboxItem[]> {
  const userId = await currentUserId();
  if (!userId) return [];
  const { data, error } = await supabase.from('notifications').select('id,title,body,deep_link,created_at,read_at,delivery_decision')
    .eq('user_id', userId).neq('delivery_decision', 'suppressed').order('created_at', { ascending: false }).limit(40);
  if (error) return [];
  return (data ?? []).filter((row) => row.delivery_decision !== 'push_only').map((row) => ({
    id: row.id, title: row.title, body: row.body, url: row.deep_link ?? '/home', at: row.created_at, unread: !row.read_at,
  }));
}

export async function markInboxRead(): Promise<void> {
  const userId = await currentUserId();
  if (userId) await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null);
}
