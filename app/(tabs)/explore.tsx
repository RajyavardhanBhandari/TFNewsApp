import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { findDeals, getArticles, getCategories, getPopularTags, type Article, type Category, type Tag } from '../../src/content';
import { COLLECTIONS } from '../../src/content/collections';
import { risingTopics } from '../../src/intelligence/engine';
import { getMostRead } from '../../src/intelligence/sync';
import { canonical, topicKey } from '../../src/intelligence/topics';
import { GUTTER, useColors } from '../../src/theme';
import { Chip, FeedSkeleton, Icon, Notice, Page, Scroll, Press, SectionTitle, T } from '../../src/ui/core';
import { useCard } from '../../src/ui/light';
import { DealStrip, StoryRow } from '../../src/ui/stories';

type Data = { articles: Article[]; categories: Category[]; tags: Tag[]; mostRead: Article[] };

export default function Explore() {
  const colors = useColors();
  const card = useCard();
  const router = useRouter();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [all, setAll] = useState(false);

  const load = useCallback(async (refresh = false) => {
    setError('');
    try {
      const [recent, categories, tags, popular] = await Promise.all([
        getArticles({ perPage: 40, refresh }), getCategories(refresh), getPopularTags(18).catch(() => []), getMostRead(),
      ]);
      const missing = popular.slice(0, 5).filter((id) => !recent.items.some((item) => item.id === id));
      const extra = missing.length ? (await getArticles({ ids: missing }).catch(() => ({ items: [] as Article[] }))).items : [];
      const known = new Map([...recent.items, ...extra].map((item) => [item.id, item]));
      setData({ articles: recent.items, categories, tags, mostRead: popular.slice(0, 5).flatMap((id) => known.get(id) ?? []) });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Explore could not be loaded.');
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const rising = data ? risingTopics(data.articles, Date.now(), 6) : [];
  const deals = data ? findDeals(data.articles) : [];
  const openRising = (key: string, label: string) => {
    const category = data?.categories.find((item) => canonical(topicKey(item.slug)) === key);
    const tag = data?.tags.find((item) => canonical(topicKey(item.slug)) === key);
    if (category) router.push({ pathname: '/topic/[id]', params: { id: `c${category.id}`, name: category.name, slug: category.slug } });
    else if (tag) router.push({ pathname: '/topic/[id]', params: { id: `t${tag.id}`, name: tag.name, slug: tag.slug } });
    else router.push({ pathname: '/search', params: { q: label } });
  };

  return (
    <Page>
      <Scroll
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={colors.amber} colors={[colors.amber]} />}
      >
        <T v="title" accessibilityRole="header" style={styles.title}>Explore</T>
        <Press accessibilityRole="search" accessibilityLabel="Search TFN" onPress={() => router.push('/search')} style={[card, styles.search]}>
          <Icon name="search" size={19} c="muted" />
          <T c="muted">Search startups, founders, topics</T>
        </Press>
        {error && !data ? <Notice icon="cloud-offline-outline" title="Explore didn’t load" body={error} action="Try again" onAction={() => void load(true)} /> : null}
        {!data && !error ? <FeedSkeleton lead={false} /> : null}
        {data ? (
          <>
            <SectionTitle title="Collections" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 8, gap: 16 }}>
              {COLLECTIONS.map((item) => (
                <Press key={item.id} accessibilityRole="link" accessibilityLabel={`${item.title}. ${item.note}`} onPress={() => router.push(`/collection/${item.id}` as never)} style={[card, styles.collection]}>
                  <T v="headline">{item.title}</T>
                  <T v="small" c="muted" style={{ flex: 1 }}>{item.note}</T>
                  <T v="meta" c="amberText">{item.stories.length} stories</T>
                </Press>
              ))}
            </ScrollView>
            {rising.length ? (
              <>
                <SectionTitle title="Getting more coverage" note="Topics with the most new stories this week" />
                {rising.map((topic, index) => (
                  <Press key={topic.key} accessibilityRole="link" accessibilityLabel={`${topic.label}, ${topic.stories} stories this week`} onPress={() => openRising(topic.key, topic.label)}
                    style={[styles.line, { borderTopColor: colors.line }, index === 0 && { borderTopWidth: 0 }]}>
                    <T v="headline" style={{ flex: 1 }}>{topic.label}</T>
                    {topic.change > 0 ? <Icon name="trending-up" size={18} c="amberText" /> : null}
                    <T v="meta" c="muted">{topic.stories} stories</T>
                  </Press>
                ))}
              </>
            ) : null}
            {data.mostRead.length > 2 ? (
              <>
                <SectionTitle title="Most read" note="By TFN readers in the last three days" />
                {data.mostRead.map((article) => <StoryRow key={article.id} article={article} />)}
              </>
            ) : null}
            {deals.length > 1 ? (
              <>
                <SectionTitle title="Who raised" action="All deals" onAction={() => router.push('/deals')} />
                <DealStrip deals={deals} />
              </>
            ) : null}
            <SectionTitle title="All sections" note={`${data.categories.length} sections on the TFN website`} />
            <View style={styles.grid}>
              {(all ? data.categories : data.categories.slice(0, 12)).map((category) => (
                <Press key={category.id} accessibilityRole="link" accessibilityLabel={category.count ? `${category.name}, ${category.count} stories` : category.name}
                  onPress={() => router.push({ pathname: '/topic/[id]', params: { id: `c${category.id}`, name: category.name, slug: category.slug } })}
                  style={[styles.section, { borderBottomColor: colors.line }]}>
                  <T v="label" numberOfLines={1} style={{ flex: 1 }}>{category.name}</T>
                  {category.count ? <T v="meta" c="muted">{category.count}</T> : null}
                </Press>
              ))}
            </View>
            {data.categories.length > 12 ? <Press onPress={() => setAll(!all)} style={styles.toggle}><T v="label" c="amberText">{all ? 'Show fewer sections' : `Show all ${data.categories.length} sections`}</T></Press> : null}
            {data.tags.length ? (
              <>
                <SectionTitle title="Popular topics" />
                <View style={styles.chips}>
                  {data.tags.map((tag) => <Chip key={tag.id} label={tag.name} onPress={() => router.push({ pathname: '/topic/[id]', params: { id: `t${tag.id}`, name: tag.name, slug: tag.slug } })} />)}
                </View>
              </>
            ) : null}
          </>
        ) : null}
      </Scroll>
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 16 },
  search: { marginHorizontal: GUTTER, height: 48, borderRadius: 24, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  collection: { width: 216, minHeight: 144, padding: 16, gap: 8 },
  line: { marginHorizontal: GUTTER, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: GUTTER, columnGap: 24, justifyContent: 'space-between' },
  section: { width: '46%', minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggle: { minHeight: 48, paddingHorizontal: GUTTER, justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER },
});
