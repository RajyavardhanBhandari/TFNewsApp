import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { COLLECTIONS } from '../../src/content/collections';
import type { FeedSource } from '../../src/content/feeds';
import { GUTTER } from '../../src/theme';
import { BackBar, Page, T } from '../../src/ui/core';
import { StoryFeed } from '../../src/ui/StoryFeed';

export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const collection = COLLECTIONS.find((item) => item.id === id);
  const source = useMemo<FeedSource>(() => ({ kind: 'ids', ids: collection?.stories ?? [] }), [collection]);
  return (
    <Page bar={<BackBar />}>
      <StoryFeed
        source={source} lead={false}
        header={<View style={{ paddingHorizontal: GUTTER, paddingBottom: 8, gap: 8 }}>
          <T v="title" accessibilityRole="header">{collection?.title ?? 'Collection'}</T>
          {collection ? <T c="muted">{collection.note}</T> : null}
        </View>}
        empty={{ title: 'This collection is empty', body: 'Its stories may have been taken down.' }}
      />
    </Page>
  );
}
