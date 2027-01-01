import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import type { FeedSource } from '../content/feeds';
import { GUTTER } from '../theme';
import { usePreferences } from '../user/preferences';
import { Chip, Notice, Scroll } from './core';
import { StoryFeed } from './StoryFeed';

/** Everything new on what someone follows, newest first. No ranking here, so nothing is missed. */
export function Following() {
  const router = useRouter();
  const { interests } = usePreferences();
  const [picked, setPicked] = useState<string>();
  const only = interests.some((item) => item.key === picked) ? picked : undefined;
  const source = useMemo<FeedSource>(() => ({ kind: 'following', keys: only ? [only] : interests.map((item) => item.key) }), [interests, only]);
  const edit = () => router.push('/account/interests');

  if (!interests.length) {
    return <Scroll><Notice icon="add-circle-outline" title="Follow what matters to you" body="Pick topics such as Fintech or Funding, and every new story on them lands here." action="Choose topics" onAction={edit} /></Scroll>;
  }
  return (
    <StoryFeed
      source={source} lead={false}
      header={() => (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 8, gap: 8 }}>
          <Chip label="All" selected={!only} onPress={() => setPicked(undefined)} />
          {interests.map((item) => <Chip key={item.key} label={item.label} selected={only === item.key} onPress={() => setPicked(item.key)} />)}
          <Chip label="Edit" icon="options-outline" onPress={edit} />
        </ScrollView>
      )}
      empty={{ icon: 'radio-outline', title: 'Quiet on this topic', body: 'There are no recent stories here. Follow a few more topics to see more.', action: 'Add topics', onAction: edit }}
    />
  );
}
