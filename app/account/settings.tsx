import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { GUTTER, useTheme, type ThemeMode } from '../../src/theme';
import { BackBar, Chip, Page, Scroll, Row, SectionTitle, T } from '../../src/ui/core';
import { askToConfirm, showToast } from '../../src/ui/overlay';
import { deleteAccount } from '../../src/user/account';
import { useAuth } from '../../src/user/auth';
import { updatePreferences, usePreferences } from '../../src/user/preferences';

const MODES: { value: ThemeMode; label: string }[] = [{ value: 'system', label: 'Match phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }];
const SIZES = [{ value: 0.9, label: 'Small' }, { value: 1, label: 'Regular' }, { value: 1.15, label: 'Large' }, { value: 1.3, label: 'Largest' }];

export default function Settings() {
  const router = useRouter();
  const { mode, setMode } = useTheme();
  const { textScale } = usePreferences();
  const { user, signOut } = useAuth();
  const chips = { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER } as const;

  const remove = () => askToConfirm({
    title: 'Delete your TFN account?', body: 'Your profile, saved stories and reading data are erased for good. This can’t be undone.', action: 'Delete my account',
    onConfirm: () => { deleteAccount().then(() => { showToast('Your account was deleted'); router.dismissTo('/'); }).catch((problem: Error) => showToast(problem.message)); },
  });

  return (
    <Page bar={<BackBar title="Appearance and account" />}>
      <Scroll>
        <SectionTitle title="Theme" />
        <View style={chips}>{MODES.map((item) => <Chip key={item.value} label={item.label} selected={mode === item.value} onPress={() => setMode(item.value)} />)}</View>
        <SectionTitle title="Story text size" />
        <View style={chips}>{SIZES.map((item) => <Chip key={item.value} label={item.label} selected={textScale === item.value} onPress={() => updatePreferences({ textScale: item.value })} />)}</View>
        <SectionTitle title="Account" />
        {user ? (
          <>
            <Row icon="person-outline" label="Edit profile" value={user.email ?? user.phone} onPress={() => router.push('/account/edit-profile')} />
            <Row icon="log-out-outline" label="Sign out" onPress={() => { void signOut().then(() => { showToast('You’re signed out'); router.back(); }); }} right={<View />} />
            <Row icon="trash-outline" label="Delete account" danger onPress={remove} last />
          </>
        ) : <Row icon="person-outline" label="Sign in or create account" onPress={() => router.push('/auth')} last />}
        <T v="small" c="muted" style={{ textAlign: 'center', marginTop: 40 }}>TFN {Constants.expoConfig?.version}</T>
      </Scroll>
    </Page>
  );
}
