import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { findDeals, getArticles, getCategories, type Article, type Category } from '../../src/content';
import { worthReading, type FeedSource } from '../../src/content/feeds';
import { mergeSections } from '../../src/intelligence/sections';
import { useHistory, useOpened } from '../../src/intelligence/store';
import { useTopicUpdates } from '../../src/notifications/updates';
import { GUTTER } from '../../src/theme';
import { Icon, IconButton, Page, Scroll, Press, SectionTitle, SignalLine, T, Wordmark } from '../../src/ui/core';
import { useCard } from '../../src/ui/light';
import { ContinueCard, DealStrip, StoryRow } from '../../src/ui/stories';
import { Following } from '../../src/ui/Following';
import { StoryFeed } from '../../src/ui/StoryFeed';
import { usePreferences } from '../../src/user/preferences';

type Section = { key: string; label: string; source: FeedSource };
const FIXED: Section[] = [
  { key: 'forYou', label: 'For you', source: { kind: 'forYou' } },
  { key: 'following', label: 'Following', source: { kind: 'latest' } },
  { key: 'latest', label: 'Latest', source: { kind: 'latest' } },
];

export default function Home() {
  const router = useRouter();
  const { interests } = usePreferences();
  const [active, setActive] = useState('forYou');
  const [categories, setCategories] = useState<Category[]>([]);
  const { unread } = useTopicUpdates();

  useEffect(() => { getCategories().then(setCategories).catch(() => undefined); }, []);

  // Followed sections come first, then the website's biggest ones. The rest live in Explore.
  const sections = useMemo<Section[]>(() => {
    const follows = new Set(interests.map((item) => item.key));
    const all = mergeSections(categories);
    const ordered = [...all.filter((item) => follows.has(item.key)), ...all.filter((item) => !follows.has(item.key))];
    return [...FIXED, ...ordered.slice(0, 10).map((item) => ({ key: item.key, label: item.label, source: { kind: 'category' as const, id: item.ids } }))];
  }, [categories, interests]);
  const section = sections.find((item) => item.key === active) ?? sections[0];

  return (
    <Page bar={(
      <>
      <View style={styles.header}>
        <View style={{ flex: 1 }}><Wordmark /></View>
        <IconButton name="notifications-outline" label="Notifications" badge={unread} onPress={() => router.push('/notifications')} />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 24 }}>
          {sections.map((item) => {
            const selected = item.key === section.key;
            return (
              <Press key={item.key} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => setActive(item.key)} style={styles.tab}>
                <T v="label" c={selected ? 'text' : 'muted'}>{item.label}</T>
                <View style={{ height: 8 }}>{selected ? <SignalLine progress={1} track={false} height={2.5} /> : null}</View>
              </Press>
            );
          })}
        </ScrollView>
      </View>
      </>
    )}>
      {section.key === 'forYou' ? <ForYou key="forYou" onLatest={() => setActive('latest')} />
        : section.key === 'following' ? <Following key="following" />
          : <StoryFeed key={section.key} source={section.source} />}
    </Page>
  );
}

const FOR_YOU: FeedSource = { kind: 'forYou' };

function ForYou({ onLatest }: { onLatest: () => void }) {
  const router = useRouter();
  const card = useCard();
  const history = useHistory();
  const opened = useOpened();
  const unfinished = history.find((item) => item.depth >= 0.12 && item.depth < 0.85 && opened[item.article.id] && Date.now() - item.at < 3 * 86_400_000);
  const [worth, setWorth] = useState<Article[]>([]);
  useEffect(() => {
    getArticles({ perPage: 40 }).then((page) => worthReading(page.items)).then(setWorth).catch(() => undefined);
  }, []);
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Up late? Catch up' : hour < 12 ? 'Your morning catch-up' : hour < 17 ? 'Your afternoon catch-up' : 'Your evening catch-up';

  return (
    <StoryFeed
      source={FOR_YOU}
      header={(items) => (items.length ? (
        <Press accessibilityLabel={`${greeting}. Opens your brief.`} onPress={() => router.push('/brief')} style={[card, styles.brief]}>
          <Icon name="flash" size={20} c="amberText" />
          <View style={{ flex: 1 }}>
            <T v="label">{greeting}</T>
            <T v="small" c="muted">The top stories in 60 words each</T>
          </View>
          <Icon name="chevron-forward" size={18} c="muted" />
        </Press>
      ) : null)}
      insert={(index, items) => {
        if (index === 0) {
          const deals = findDeals([...items].map((item) => item.article).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)));
          return (
            <>
              {deals.length > 1 ? (
                <View style={[card, styles.deals]}>
                  <SectionTitle inset title="Who raised" action="All deals" onAction={() => router.push('/deals')} />
                  <DealStrip deals={deals} />
                </View>
              ) : null}
              {unfinished ? <ContinueCard article={unfinished.article} depth={unfinished.depth} /> : null}
            </>
          );
        }
        if (index === 3 && worth.length) {
          return (
            <View style={{ marginBottom: 24 }}>
              <SectionTitle title="Worth reading" note="Quiet day, so here are older ones that hold up" />
              {worth.map((article) => <StoryRow key={article.id} article={article} />)}
            </View>
          );
        }
        return null;
      }}
      empty={{ title: 'You’re all caught up', body: 'New stories will show up here as they are published.', action: 'See all latest stories', onAction: onLatest }}
    />
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: GUTTER, paddingRight: 8, height: 56 },
  tab: { minHeight: 48, justifyContent: 'flex-end', gap: 8 },
  brief: { marginHorizontal: GUTTER, marginTop: 8, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 },
  deals: { marginHorizontal: GUTTER, marginBottom: 24, paddingBottom: 16, overflow: 'hidden' },
});
