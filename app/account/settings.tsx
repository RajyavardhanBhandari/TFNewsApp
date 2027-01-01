import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { BackBar, Page, Scroll, Row, T } from '../../src/ui/core';
import { askToConfirm, showToast } from '../../src/ui/overlay';
import { deleteAccount } from '../../src/user/account';
import { useAuth } from '../../src/user/auth';

export default function Settings() {
  const router = useRouter();
  const { user, signOut } = useAuth();

  const remove = () => askToConfirm({
    title: 'Delete your TFN account?', body: 'Your profile, saved stories and reading data are erased for good. This can’t be undone.', action: 'Delete my account',
    onConfirm: () => { deleteAccount().then(() => { showToast('Your account was deleted'); router.dismissTo('/'); }).catch((problem: Error) => showToast(problem.message)); },
  });

  return (
    <Page bar={<BackBar title="Account" />}>
      <Scroll>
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
