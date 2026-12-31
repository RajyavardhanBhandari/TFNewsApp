import { useFocusEffect, useScrollToTop } from 'expo-router';
import { useCallback, useRef, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View, type ListViewToken } from 'react-native';
import { useFeed, type FeedSource } from '../content/feeds';
import type { Ranked } from '../intelligence/engine';
import { track, useOpened } from '../intelligence/store';
import { useColors } from '../theme';
import { FeedSkeleton, List, Notice, useInsets, type IconName } from './core';
import { LeadStory, StoryRow } from './stories';

/** Times how long each story stays on screen, only while this screen is in front. */
export function useImpressions() {
  const visible = useRef(new Map<number, { item: Ranked; since: number }>());
  const report = (id: number) => {
    const entry = visible.current.get(id);
    if (!entry) return;
    const ms = Date.now() - entry.since;
    if (ms >= 800) track({ type: 'impression', article: entry.item.article, ms });
  };
  const onViewableItemsChanged = useRef(({ changed }: { changed: ListViewToken[] }) => {
    changed.forEach(({ item, isViewable }) => {
      const { id } = (item as Ranked).article;
      if (isViewable) visible.current.set(id, { item: item as Ranked, since: Date.now() });
      else { report(id); visible.current.delete(id); }
    });
  }).current;
  useFocusEffect(useCallback(() => {
    visible.current.forEach((entry) => { entry.since = Date.now(); });
    const current = visible.current;
    return () => { current.forEach((_entry, id) => report(id)); };
  }, []));
  return { onViewableItemsChanged, viewabilityConfig: viewability };
}
const viewability = { itemVisiblePercentThreshold: 65, minimumViewTime: 250 };

type Props = {
  source: FeedSource;
  header?: ReactNode | ((items: Ranked[]) => ReactNode);
  /** Something to place after the story at this position. */
  insert?: (index: number, items: Ranked[]) => ReactNode;
  lead?: boolean;
  empty?: { icon?: IconName; title: string; body: string; action?: string; onAction?: () => void };
};

export function StoryFeed({ source, header, insert, lead = true, empty }: Props) {
  const colors = useColors();
  const insets = useInsets();
  const feed = useFeed(source);
  const opened = useOpened();
  const impressions = useImpressions();
  const list = useRef<FlatList<Ranked>>(null);
  useScrollToTop(list);
  const top = typeof header === 'function' ? header(feed.items) : header;

  const renderItem = ({ item, index }: { item: Ranked; index: number }): ReactElement => {
    const props = { article: item.article, reason: item.reason, onHide: () => feed.hide(item.article.id) };
    return (
      <View>
        {lead && (index === 0 || (index % 7 === 0 && item.article.image)) ? <LeadStory {...props} /> : <StoryRow {...props} read={Boolean(opened[item.article.id])} />}
        {insert?.(index, feed.items)}
      </View>
    );
  };

  return (
    <List
      ref={list}
      data={feed.items}
      keyExtractor={(item) => String(item.article.id)}
      renderItem={renderItem}
      ListHeaderComponent={top ? <View>{top}</View> : undefined}
      ListEmptyComponent={
        feed.status === 'loading' || feed.status === 'refreshing' ? <FeedSkeleton lead={lead} />
          : feed.status === 'error' ? <Notice icon="cloud-offline-outline" title="Stories didn’t load" body={feed.error ?? ''} action="Try again" onAction={feed.refresh} />
            : <Notice {...(empty ?? { title: 'No stories here yet', body: 'New stories will show up here as soon as they are published.' })} />
      }
      ListFooterComponent={feed.status === 'more' ? <ActivityIndicator style={{ padding: 32 }} color={colors.amber} /> : undefined}
      onEndReached={feed.loadMore}
      onEndReachedThreshold={1.2}
      refreshControl={<RefreshControl refreshing={feed.status === 'refreshing'} onRefresh={feed.refresh} tintColor={colors.amber} colors={[colors.amber]} progressBackgroundColor={colors.background} progressViewOffset={insets.top} />}
      initialNumToRender={6}
      windowSize={9}
      {...impressions}
    />
  );
}
