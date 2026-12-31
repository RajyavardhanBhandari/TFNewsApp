import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { parseDeal, timeAgo } from '../../src/content';
import type { FeedSource } from '../../src/content/feeds';
import { nameKey, topicKey } from '../../src/intelligence/topics';
import { GUTTER } from '../../src/theme';
import { BackBar, Button, Page, T } from '../../src/ui/core';
import { showToast } from '../../src/ui/overlay';
import { StoryFeed } from '../../src/ui/StoryFeed';
import { toggleInterest } from '../../src/user/account';
import { usePreferences } from '../../src/user/preferences';

/** Everything TFN has written about one company, investor or person. */
export default function Name() {
  const { name = '' } = useLocalSearchParams<{ name: string }>();
  const { interests } = usePreferences();
  const key = nameKey(name);
  const following = interests.some((item) => item.key === key);
  const source = useMemo<FeedSource>(() => ({ kind: 'name', name }), [name]);
  const toggle = () => showToast(toggleInterest({ type: 'topic', key, label: name }) ? `Following ${name}` : `You stopped following ${name}`);
  return (
    <Page bar={<BackBar><Button kind={following ? 'secondary' : 'primary'} label={following ? 'Following' : 'Follow'} icon={following ? 'checkmark' : 'add'} onPress={toggle} style={{ minHeight: 40, paddingHorizontal: 16, marginRight: 8 }} /></BackBar>}>
      <StoryFeed
        source={source} lead={false}
        header={(items) => {
          const deal = items.map((item) => parseDeal(item.article)).find((item) => item && topicKey(item.company) === topicKey(name));
          return (
            <View style={{ paddingHorizontal: GUTTER, paddingBottom: 8, gap: 8 }}>
              <T v="title" accessibilityRole="header">{name}</T>
              {deal ? <T c="money">Raised {deal.amount}{deal.round ? `, ${deal.round}` : ''}, {timeAgo(deal.article.publishedAt)}</T> : null}
              <T c="muted">Follow to see every new TFN story that names {name}.</T>
            </View>
          );
        }}
        empty={{ icon: 'search', title: 'No stories yet', body: `TFN has not written about ${name} so far. Follow, and the first story will reach you.` }}
      />
    </Page>
  );
}
