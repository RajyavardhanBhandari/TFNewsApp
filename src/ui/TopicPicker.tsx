import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { getCategories } from '../content/wordpress';
import { interestFor } from '../content/feeds';
import { THEMES, type Interest } from '../intelligence/topics';
import { GUTTER } from '../theme';
import { toggleInterest } from '../user/account';
import { usePreferences } from '../user/preferences';
import { Chip, SectionTitle, tap } from './core';

/** TFN's main themes, plus every section on the website when `full` is set. */
export function TopicPicker({ full }: { full?: boolean }) {
  const { interests } = usePreferences();
  const [sections, setSections] = useState<Interest[]>([]);
  useEffect(() => {
    if (!full) return;
    getCategories().then((items) => {
      const themes = new Set(THEMES.map((theme) => theme.key));
      const unique = new Map(items.map(interestFor).filter((item) => !themes.has(item.key)).map((item) => [item.key, item]));
      setSections([...unique.values()].slice(0, 60));
    }).catch(() => undefined);
  }, [full]);

  const chips = (items: readonly Interest[]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map((item) => {
        const selected = interests.some((other) => other.key === item.key);
        return <Chip key={item.key} label={item.label} selected={selected} icon={selected ? 'checkmark' : 'add'} onPress={() => { tap(); toggleInterest({ type: item.type, key: item.key, label: item.label }); }} />;
      })}
    </View>
  );
  const listed = new Set([...THEMES, ...sections].map((item) => item.key));
  const others = full ? interests.filter((item) => !listed.has(item.key)) : [];
  return (
    <View>
      {chips([...others, ...THEMES])}
      {sections.length ? <View style={{ marginHorizontal: -GUTTER }}><SectionTitle title="More sections" /><View style={{ paddingHorizontal: GUTTER }}>{chips(sections)}</View></View> : null}
    </View>
  );
}
