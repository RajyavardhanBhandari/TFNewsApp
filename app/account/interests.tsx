import { useState } from 'react';
import { View } from 'react-native';
import { nameKey } from '../../src/intelligence/topics';
import { GUTTER } from '../../src/theme';
import { BackBar, Button, Page, Scroll, T } from '../../src/ui/core';
import { Field } from '../../src/ui/Field';
import { showToast } from '../../src/ui/overlay';
import { RolePicker } from '../../src/ui/RolePicker';
import { TopicPicker } from '../../src/ui/TopicPicker';
import { toggleInterest } from '../../src/user/account';
import { usePreferences } from '../../src/user/preferences';

export default function Interests() {
  const { interests } = usePreferences();
  const [name, setName] = useState('');
  const add = () => {
    const label = name.trim();
    if (label.length < 2) return;
    if (!interests.some((item) => item.key === nameKey(label))) toggleInterest({ type: 'topic', key: nameKey(label), label });
    setName('');
    showToast(`Following ${label}`);
  };
  return (
    <Page bar={<BackBar title="What you follow" />}>
      <Scroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 16 }}>
        <T c="muted">These shape your feed, fill Following on Home and decide which notifications you get. Changes save as you tap.</T>
        <Field label="Follow a company, investor or founder" placeholder="Such as Zerodha or Elevation Capital" value={name} onChangeText={setName} onSubmitEditing={add} autoCorrect={false} returnKeyType="done" />
        {name.trim().length > 1 ? <Button label={`Follow ${name.trim()}`} onPress={add} /> : null}
        <TopicPicker full />
        <T v="section" accessibilityRole="header" style={{ marginTop: 16 }}>You are</T>
        <View style={{ marginBottom: 16 }}><RolePicker /></View>
      </Scroll>
    </Page>
  );
}
