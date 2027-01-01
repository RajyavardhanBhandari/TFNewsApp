import { StyleSheet, View } from 'react-native';
import { togglePassage, usePassages } from '../src/library/passages';
import { fonts, GUTTER, useColors } from '../src/theme';
import { BackBar, IconButton, List, Notice, Page, Press, T } from '../src/ui/core';
import { showToast } from '../src/ui/overlay';
import { useOpenStory } from '../src/ui/stories';

export default function Passages() {
  const colors = useColors();
  const open = useOpenStory();
  return (
    <Page bar={<BackBar title="Highlights" />}>
      <List
        data={usePassages()} keyExtractor={(item) => String(item.at)}
        renderItem={({ item }) => (
          <View style={[styles.row, { borderBottomColor: colors.line }]}>
            <Press accessibilityRole="link" onPress={() => open(item.article)} style={[styles.quote, { borderLeftColor: colors.amber }]}>
              <T style={{ fontFamily: fonts.serif }}>{item.text}</T>
              <T v="meta" c="muted">{item.article.title}</T>
            </Press>
            <IconButton name="close" label="Remove highlight" onPress={() => { togglePassage(item.article, item.text); showToast('Highlight removed', () => { togglePassage(item.article, item.text); }); }} />
          </View>
        )}
        ListEmptyComponent={<Notice icon="pencil-outline" title="No highlights yet" body="Press and hold a paragraph in any story to keep it here." />}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', marginLeft: GUTTER, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  quote: { flex: 1, borderLeftWidth: 3, paddingLeft: 16, gap: 8 },
});
