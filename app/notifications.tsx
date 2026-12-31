import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { timeAgo } from '../src/content';
import { useStore } from '../src/lib/store';
import { getInbox, markInboxRead, notificationsSupported, type InboxItem } from '../src/notifications/service';
import { lastChecked, useTopicUpdates } from '../src/notifications/updates';
import { GUTTER, useColors } from '../src/theme';
import { BackBar, FeedSkeleton, IconButton, Notice, Page, Scroll, Press, Row, SectionTitle, T } from '../src/ui/core';
import { StoryRow } from '../src/ui/stories';
import { usePreferences } from '../src/user/preferences';

export default function NotificationCentre() {
  const router = useRouter();
  const colors = useColors();
  const { interests, notifications } = usePreferences();
  const updates = useTopicUpdates();
  const checked = useStore(lastChecked);
  const [previous] = useState(checked);
  const [inbox, setInbox] = useState<InboxItem[]>([]);

  useEffect(() => {
    getInbox().then((items) => { setInbox(items); if (items.some((item) => item.unread)) void markInboxRead(); }).catch(() => undefined);
    return () => lastChecked.set(Date.now());
  }, []);

  const fresh = updates.stories.filter((article) => new Date(article.publishedAt).getTime() > previous);
  const earlier = updates.stories.filter((article) => !fresh.includes(article));
  const empty = !updates.loading && !updates.stories.length && !inbox.length;

  return (
    <Page bar={<BackBar title="Notifications"><IconButton name="settings-outline" label="Notification settings" onPress={() => router.push('/account/notifications')} /></BackBar>}>
      <Scroll>
        {notificationsSupported && !notifications.enabled ? <Row icon="notifications-outline" label="Turn on notifications" value="Two short briefs a day, and big news as it breaks" onPress={() => router.push('/account/notifications')} last /> : null}
        {inbox.map((item) => (
          <Press key={item.id} accessibilityRole="link" onPress={() => router.push((/^\/(?!\/)/.test(item.url) ? item.url : '/home') as never)} style={[styles.item, { borderBottomColor: colors.line }]}>
            <View style={[styles.dot, { backgroundColor: item.unread ? colors.amber : 'transparent' }]} />
            <View style={{ flex: 1, gap: 4 }}>
              <T v="label">{item.title}</T>
              <T v="small" c="muted" numberOfLines={2}>{item.body}</T>
              <T v="meta" c="muted">{timeAgo(item.at)}</T>
            </View>
          </Press>
        ))}
        {updates.loading && !updates.stories.length && interests.length ? <FeedSkeleton lead={false} /> : null}
        {fresh.length ? <><SectionTitle title="New on your topics" />{fresh.map((article) => <StoryRow key={article.id} article={article} />)}</> : null}
        {earlier.length ? <><SectionTitle title={fresh.length ? 'Earlier' : 'Recent on your topics'} />{earlier.map((article) => <StoryRow key={article.id} article={article} />)}</> : null}
        {empty ? <Notice icon="notifications-outline" title="Nothing new right now" body={interests.length ? 'When there’s a new story on a topic you follow, it shows up here.' : 'Follow a few topics and new stories on them will show up here.'} action="Choose topics" onAction={() => router.push('/account/interests')} /> : null}
      </Scroll>
    </Page>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: 8, marginHorizontal: GUTTER, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 8, marginLeft: -4 },
});
