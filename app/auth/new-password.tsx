import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { GUTTER } from '../../src/theme';
import { Button, Page, T } from '../../src/ui/core';
import { Field } from '../../src/ui/Field';
import { showToast } from '../../src/ui/overlay';

export default function NewPassword() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (password.length < 8) { setError('Use at least 8 characters.'); return; }
    setBusy(true);
    const { error: problem } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (problem) { setError(problem.code === 'same_password' ? 'That’s your current password. Choose a different one.' : 'Your password wasn’t changed. Ask for a new reset link and try again.'); return; }
    showToast('Password changed');
    router.replace('/');
  };
  return (
    <Page padded>
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 48, gap: 16 }}>
        <T v="title" accessibilityRole="header">Choose a new password</T>
        <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" hint="At least 8 characters" onSubmitEditing={() => void save()} />
        {error ? <T c="danger" accessibilityRole="alert">{error}</T> : null}
        <Button label="Save password" busy={busy} onPress={() => void save()} />
      </View>
    </Page>
  );
}
