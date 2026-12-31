import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import type { FeedSource } from '../../src/content/feeds';
import { GUTTER } from '../../src/theme';
import { BackBar, Page, T } from '../../src/ui/core';
import { StoryFeed } from '../../src/ui/StoryFeed';

export default function Author() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const source = useMemo<FeedSource>(() => ({ kind: 'author', id: Number(id) }), [id]);
  return (
    <Page bar={<BackBar />}>
      <StoryFeed source={source} lead={false} header={(items) => {
        const author = items[0]?.article.author;
        return (
          <View style={{ paddingHorizontal: GUTTER, paddingBottom: 16, gap: 8 }}>
            <T v="title" accessibilityRole="header">{name ?? author?.name ?? ' '}</T>
            {author?.bio ? <T c="muted">{author.bio}</T> : null}
          </View>
        );
      }} />
    </Page>
  );
}
