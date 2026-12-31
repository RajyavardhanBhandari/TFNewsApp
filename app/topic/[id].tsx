import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { getCategories, getPopularTags } from '../../src/content';
import { interestFor, type FeedSource } from '../../src/content/feeds';
import { GUTTER } from '../../src/theme';
import { BackBar, Button, Page, T } from '../../src/ui/core';
import { showToast } from '../../src/ui/overlay';
import { StoryFeed } from '../../src/ui/StoryFeed';
import { toggleInterest } from '../../src/user/account';
import { usePreferences } from '../../src/user/preferences';

/** A website category (/topic/c12) or tag (/topic/t45). */
export default function Topic() {
  const { id = '', name, slug } = useLocalSearchParams<{ id: string; name?: string; slug?: string }>();
  const isTag = id.startsWith('t');
  const number = Number(id.slice(1));
  const [info, setInfo] = useState<{ name: string; slug: string; description?: string } | undefined>(name && slug ? { name, slug } : undefined);
  const { interests } = usePreferences();

  useEffect(() => {
    (isTag ? getPopularTags(100) : getCategories()).then((items) => {
      const found = items.find((item) => item.id === number);
      if (found) setInfo(found);
    }).catch(() => undefined);
  }, [isTag, number]);

  const interest = info ? interestFor(info) : undefined;
  const following = Boolean(interest && interests.some((item) => item.key === interest.key));
  const source = useMemo<FeedSource>(() => ({ kind: isTag ? 'tag' : 'category', id: number }), [isTag, number]);
  const toggle = () => {
    if (!interest || !info) return;
    const now = toggleInterest(isTag ? { ...interest, type: 'topic' } : interest);
    showToast(now ? `Following ${info.name}` : `You stopped following ${info.name}`);
  };

  return (
    <Page bar={<BackBar>{interest ? <Button kind={following ? 'secondary' : 'primary'} label={following ? 'Following' : 'Follow'} icon={following ? 'checkmark' : 'add'} onPress={toggle} style={{ minHeight: 40, paddingHorizontal: 16, marginRight: 8 }} /> : null}</BackBar>}>
      <StoryFeed
        source={source}
        header={<View style={{ paddingHorizontal: GUTTER, paddingTop: 4, gap: 8 }}>
          <T v="title" accessibilityRole="header">{info?.name ?? ' '}</T>
          {info?.description ? <T c="muted" numberOfLines={3}>{info.description}</T> : null}
        </View>}
      />
    </Page>
  );
}
