import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { FeedSource } from '../src/content/feeds';
import { THEMES } from '../src/intelligence/topics';
import { fonts, GUTTER, SIZE, useColors } from '../src/theme';
import { Chip, IconButton, Page, Scroll, Row, SectionTitle, useBack } from '../src/ui/core';
import { StoryFeed } from '../src/ui/StoryFeed';

const KEY = '@tfn/search-history';

export default function Search() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const colors = useColors();
  const back = useBack();
  const [text, setText] = useState(q ?? '');
  const [query, setQuery] = useState(q ?? '');
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => { AsyncStorage.getItem(KEY).then((raw) => { if (raw) setRecent(JSON.parse(raw) as string[]); }).catch(() => undefined); }, []);
  // Results follow typing after a short pause.
  useEffect(() => { const timer = setTimeout(() => setQuery(text.trim().length > 1 ? text.trim() : ''), 450); return () => clearTimeout(timer); }, [text]);

  const keep = (items: string[]) => { setRecent(items); void AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => undefined); };
  const submit = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setText(clean);
    setQuery(clean);
    keep([clean, ...recent.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6));
  };
  const source = useMemo<FeedSource>(() => ({ kind: 'search', query }), [query]);

  return (
    <Page bar={(
      <View style={styles.bar}>
        <IconButton name="chevron-back" label="Go back" onPress={back} />
        <View style={[styles.box, { backgroundColor: colors.surface }]}>
          <TextInput
            accessibilityLabel="Search TFN" autoFocus={!q} value={text} onChangeText={setText} onSubmitEditing={() => submit(text)} returnKeyType="search" autoCorrect={false}
            placeholder="Search startups, founders, topics" placeholderTextColor={colors.muted}
            style={[{ flex: 1, height: 48, fontFamily: fonts.regular, fontSize: SIZE.body, color: colors.text }, { outlineStyle: 'none' } as object]}
          />
          {text ? <IconButton name="close-circle" label="Clear search" onPress={() => { setText(''); setQuery(''); }} /> : null}
        </View>
      </View>
    )}>
      {query ? (
        <StoryFeed source={source} lead={false} empty={{ icon: 'search', title: 'No stories found', body: `Nothing matches “${query}”. Check the spelling or try a broader word.` }} />
      ) : (
        <Scroll keyboardShouldPersistTaps="handled">
          {recent.length ? (
            <>
              <SectionTitle title="Recent searches" action="Clear" onAction={() => keep([])} />
              {recent.map((item, index) => <Row key={item} icon="time-outline" label={item} onPress={() => submit(item)} right={<View />} last={index === recent.length - 1} />)}
            </>
          ) : null}
          <SectionTitle title="Try searching for" />
          <View style={styles.chips}>{THEMES.slice(0, 10).map((item) => <Chip key={item.key} label={item.label} onPress={() => submit(item.label)} />)}</View>
        </Scroll>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: GUTTER, paddingVertical: 8 },
  box: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 24, paddingLeft: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER },
});
