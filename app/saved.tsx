import { useRouter } from 'expo-router';
import { useSaved } from '../src/library/saved';
import { BackBar, List, Notice, Page } from '../src/ui/core';
import { StoryRow } from '../src/ui/stories';

export default function Saved() {
  const router = useRouter();
  return (
    <Page bar={<BackBar title="Saved stories" />}>
      <List
        data={useSaved()} keyExtractor={(item) => String(item.id)} renderItem={({ item }) => <StoryRow article={item} />}
        ListEmptyComponent={<Notice icon="bookmark-outline" title="Nothing saved yet" body="Tap the bookmark on any story to keep it here for later." action="Find something to read" onAction={() => router.dismissTo('/home')} />}
      />
    </Page>
  );
}
