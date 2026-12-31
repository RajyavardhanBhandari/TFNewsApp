import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { FeedSource } from '../../src/content/feeds';
import { GUTTER } from '../../src/theme';
import { Button, Chip, IconButton, Notice, Page, Scroll, T } from '../../src/ui/core';
import { StoryFeed } from '../../src/ui/StoryFeed';
import { usePreferences } from '../../src/user/preferences';

/** Everything new on the topics someone follows, newest first. No ranking here, so nothing is missed. */
export default function Radar() {
  const router = useRouter();
  const { interests } = usePreferences();
  const [picked, setPicked] = useState<string>();
  const only = interests.some((item) => item.key === picked) ? picked : undefined;
  const source = useMemo<FeedSource>(() => ({ kind: 'following', keys: only ? [only] : interests.map((item) => item.key) }), [interests, only]);
  const edit = () => router.push('/account/interests');

  const bar = (
    <View style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: GUTTER, paddingRight: 8 }}>
        <T v="title" accessibilityRole="header" style={{ flex: 1 }}>Radar</T>
        {interests.length ? <IconButton name="options-outline" label="Edit topics" onPress={edit} /> : null}
      </View>
      {interests.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingVertical: 8, gap: 8 }}>
          <Chip label="All" selected={!only} onPress={() => setPicked(undefined)} />
          {interests.map((item) => <Chip key={item.key} label={item.label} selected={only === item.key} onPress={() => setPicked(item.key)} />)}
        </ScrollView>
      ) : null}
    </View>
  );

  return (
    <Page bar={bar}>
      {interests.length ? (
        <StoryFeed source={source} lead={false} empty={{ icon: 'radio-outline', title: 'Quiet on this topic', body: 'There are no recent stories here. Follow a few more topics to fill your Radar.', action: 'Add topics', onAction: edit }} />
      ) : (
        <Scroll><Notice icon="radio-outline" title="Follow what matters to you" body="Pick topics such as Fintech or Funding, and every new story on them lands here." action="Choose topics" onAction={edit} /></Scroll>
      )}
    </Page>
  );
}
