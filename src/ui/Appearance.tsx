import { View } from 'react-native';
import { useTheme, type ThemeMode } from '../theme';
import { updatePreferences, usePreferences } from '../user/preferences';
import { Chip, T } from './core';

const MODES: { value: ThemeMode; label: string }[] = [{ value: 'system', label: 'Match phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];
const SIZES = [{ value: 0.9, label: 'Small' }, { value: 1, label: 'Regular' }, { value: 1.15, label: 'Large' }, { value: 1.3, label: 'Largest' }];
const chips = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } as const;

/** Text size and theme, shown in You and in the panel on a story. */
export function Appearance() {
  const { mode, setMode } = useTheme();
  const { textScale } = usePreferences();
  return (
    <View style={{ gap: 8 }}>
      <T v="headline">Story text size</T>
      <View style={chips}>{SIZES.map((item) => <Chip key={item.value} label={item.label} selected={textScale === item.value} onPress={() => updatePreferences({ textScale: item.value })} />)}</View>
      <T v="headline" style={{ marginTop: 16 }}>Theme</T>
      <View style={chips}>{MODES.map((item) => <Chip key={item.value} label={item.label} selected={mode === item.value} onPress={() => setMode(item.value)} />)}</View>
    </View>
  );
}
