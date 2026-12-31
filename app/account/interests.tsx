import { GUTTER } from '../../src/theme';
import { BackBar, Page, Scroll, T } from '../../src/ui/core';
import { TopicPicker } from '../../src/ui/TopicPicker';

export default function Interests() {
  return (
    <Page bar={<BackBar title="Topics you follow" />}>
      <Scroll contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 16 }}>
        <T c="muted">These shape your feed, fill Following on Home and decide which notifications you get. Changes save as you tap.</T>
        <TopicPicker full />
      </Scroll>
    </Page>
  );
}
