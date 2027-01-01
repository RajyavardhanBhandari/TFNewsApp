import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { useColors } from '../../src/theme';
import { Notice, Page, T } from '../../src/ui/core';
import { completeSignIn } from '../../src/user/account';

/** Where OAuth, email confirmation and password reset links land. */
export default function Callback() {
  const router = useRouter();
  const colors = useColors();
  const linked = Linking.useLinkingURL();
  const url = Platform.OS === 'web' ? window.location.href : linked;
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    // A one-time code can be exchanged only once.
    if (!url || started.current) return;
    started.current = true;
    completeSignIn(url)
      .then(() => router.replace(/[?&]next=%2Fauth%2Fnew-password/i.test(url) ? '/auth/new-password' : '/'))
      .catch((problem: Error) => setError(problem.message));
  }, [router, url]);

  return (
    <Page padded>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        {error ? <Notice icon="link-outline" title="That link didn’t work" body={error} action="Back to sign in" onAction={() => router.replace('/auth')} second="Go to Home" onSecond={() => router.replace('/')} />
          : <View style={{ alignItems: 'center', gap: 16 }}><ActivityIndicator color={colors.amber} /><T c="muted">Signing you in</T></View>}
      </View>
    </Page>
  );
}
