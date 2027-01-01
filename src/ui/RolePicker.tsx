import { View } from 'react-native';
import { ROLES } from '../intelligence/topics';
import { updatePreferences, usePreferences } from '../user/preferences';
import { Chip, tap } from './core';

export function RolePicker({ onPick }: { onPick?: () => void }) {
  const { role } = usePreferences();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {ROLES.map((item) => <Chip key={item.key} label={item.label} selected={role === item.key} onPress={() => { tap(); updatePreferences({ role: role === item.key ? undefined : item.key }); onPick?.(); }} />)}
    </View>
  );
}
