import { View } from 'react-native';
import { GUTTER } from '../../src/theme';
import { Appearance } from '../../src/ui/Appearance';
import { BackBar, Page, Scroll, T } from '../../src/ui/core';

export default function AppearanceScreen() {
  return (
    <Page bar={<BackBar title="Appearance" />}>
      <Scroll>
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 16, gap: 24 }}>
          <Appearance />
          <T v="brief">This is how a story will look while you read.</T>
        </View>
      </Scroll>
    </Page>
  );
}
