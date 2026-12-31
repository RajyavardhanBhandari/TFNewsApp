import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { briefFrom, getArticles } from '../../src/content';
import { rank, type Ranked } from '../../src/intelligence/engine';
import { brain } from '../../src/intelligence/store';
import { useSaved } from '../../src/library/saved';
import { GUTTER, useColors } from '../../src/theme';
import { Button, FeedSkeleton, Icon, Notice, Page, Press, SignalLine, T, type IconName } from '../../src/ui/core';
import { lessLike, moreLike, saveStory, shareStory } from '../../src/ui/overlay';
import { useCard } from '../../src/ui/light';
import { Photo, StoryMeta, useOpenStory } from '../../src/ui/stories';
import { useImpressions } from '../../src/ui/StoryFeed';
import { preferences } from '../../src/user/preferences';

/** Quick updates: one story per screen, told in about 60 words. Swipe up for the next. */
export default function Quick() {
  const [items, setItems] = useState<Ranked[]>([]);
  const [error, setError] = useState('');
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const page = useRef(0);
  const more = useRef(true);
  const loading = useRef(false);
  const list = useRef<FlatList<Ranked>>(null);
  const impressions = useImpressions();

  const load = useCallback(async (reset = false) => {
    if (loading.current || (!more.current && !reset)) return;
    loading.current = true;
    if (reset) { page.current = 0; more.current = true; }
    setError('');
    try {
      const result = await getArticles({ page: page.current + 1, perPage: 10, withBody: true, refresh: reset });
      page.current += 1;
      more.current = result.hasNextPage;
      const { interests } = preferences.get();
      const ranked = rank({ articles: result.items, brain: brain.get(), interests: interests.map((item) => item.key), now: Date.now() })
        // Stories already read in full are not news to this reader.
        .filter((item) => !brain.get().opened[item.article.id]);
      setItems((current) => {
        const base = reset ? [] : current;
        const known = new Set(base.map((item) => item.article.id));
        return [...base, ...ranked.filter((item) => !known.has(item.article.id))];
      });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Stories could not be loaded.');
    } finally {
      loading.current = false;
      setSettled(true);
    }
  }, []);
  const [settled, setSettled] = useState(false);
  useEffect(() => { void load(); }, [load]);
  // Coming back after a while should not show the same finished deck.
  const left = useRef(0);
  useFocusEffect(useCallback(() => {
    if (left.current && Date.now() - left.current > 30 * 60_000) { setIndex(0); void load(true); list.current?.scrollToOffset({ offset: 0, animated: false }); }
    return () => { left.current = Date.now(); };
  }, [load]));

  const next = (from: number) => {
    if (from + 1 < items.length) list.current?.scrollToOffset({ offset: (from + 1) * height, animated: true });
  };
  const restart = () => { setIndex(0); void load(true); };

  return (
    <Page padded bar={(
      <View style={styles.top}>
        <T v="section" accessibilityRole="header">Quick</T>
        <SignalLine progress={items.length ? ((index % 10) + 1) / 10 : 0} height={3} style={{ flex: 1 }} />
        <T v="meta" c="muted">{items.length ? `${(index % 10) + 1} of 10` : ''}</T>
      </View>
    )}>
      <View style={{ flex: 1 }} onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}>
        {!items.length ? (
          error ? <Notice icon="cloud-offline-outline" title="Quick didn’t load" body={error} action="Try again" onAction={() => void load(true)} />
            : settled ? <Notice icon="checkmark-done-outline" title="You’re all caught up" body="You’ve read everything new. Fresh stories land through the day." action="Check again" onAction={restart} />
              : <FeedSkeleton />
        ) : height ? (
          <FlatList
            ref={list}
            data={items}
            keyExtractor={(item) => String(item.article.id)}
            renderItem={({ item, index: position }) => <Card item={item} height={height} onNext={() => next(position)} />}
            getItemLayout={(_data, position) => ({ length: height, offset: height * position, index: position })}
            pagingEnabled
            decelerationRate="fast"
            showsVerticalScrollIndicator={false}
            onScroll={(event) => setIndex(Math.max(0, Math.round(event.nativeEvent.contentOffset.y / height)))}
            scrollEventThrottle={100}
            onEndReached={() => void load()}
            onEndReachedThreshold={3}
            windowSize={5}
            {...impressions}
          />
        ) : null}
      </View>
    </Page>
  );
}

function Card({ item, height, onNext }: { item: Ranked; height: number; onNext: () => void }) {
  const { article } = item;
  const colors = useColors();
  const card = useCard();
  const open = useOpenStory();
  const saved = useSaved().some((other) => other.id === article.id);
  const [liked, setLiked] = useState(false);
  const roomy = height > 560;
  // Leave out words rather than cut a sentence on a small phone.
  const brief = useMemo(() => briefFrom(article.html, article.excerpt, roomy ? 62 : 38), [article, roomy]);
  return (
    <View style={{ height, paddingHorizontal: GUTTER, paddingVertical: 8 }}>
      <View style={[card, styles.card]}>
        <Press accessibilityRole="link" accessibilityLabel={article.title} onPress={() => open(article)} style={{ flex: 1, overflow: 'hidden' }}>
          {/* TFN photos carry words, so show them whole wherever there is room. */}
          {roomy ? <Photo image={article.image} ratio={16 / 9} radius={0} /> : <View style={{ height: Math.round(height * 0.22) }}><Photo image={article.image} ratio={0} radius={0} fill /></View>}
          <View style={styles.copy}>
            <StoryMeta article={article} />
            <T v="lead" numberOfLines={4}>{article.title}</T>
            <T v="brief">{brief}</T>
          </View>
        </Press>
        <View style={[styles.actions, { borderTopColor: colors.line }]}>
          <Button label="Full story" onPress={() => open(article)} />
          <View style={{ flex: 1 }} />
          <Action icon={liked ? 'thumbs-up' : 'thumbs-up-outline'} label="Show more like this" active={liked} onPress={() => { if (!liked) { setLiked(true); moreLike(article); } }} />
          <Action icon="thumbs-down-outline" label="Show less like this" onPress={() => { lessLike(article); onNext(); }} />
          <Action icon={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? 'Remove from saved' : 'Save story'} active={saved} onPress={() => saveStory(article)} />
          <Action icon="share-outline" label="Share story" onPress={() => void shareStory(article)} />
        </View>
      </View>
    </View>
  );
}

function Action({ icon, label, active, onPress }: { icon: IconName; label: string; active?: boolean; onPress: () => void }) {
  return <Press accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={styles.action}><Icon name={icon} size={23} c={active ? 'amber' : 'text'} /></Press>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: GUTTER, height: 56 },
  card: { flex: 1, overflow: 'hidden' },
  copy: { flex: 1, padding: 16, gap: 8, overflow: 'hidden' },
  actions: { flexDirection: 'row', alignItems: 'center', padding: 8, borderTopWidth: StyleSheet.hairlineWidth },
  action: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
