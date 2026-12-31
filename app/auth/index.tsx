import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { SUPABASE_KEY, SUPABASE_URL } from '../../src/config';
import { supabase } from '../../src/lib/supabase';
import { GUTTER } from '../../src/theme';
import { Button, IconButton, Notice, Page, Scroll, T, useBack } from '../../src/ui/core';
import { Field } from '../../src/ui/Field';
import { showToast } from '../../src/ui/overlay';
import { callbackUrl, signInWith } from '../../src/user/account';

type Mode = 'signIn' | 'create' | 'reset' | 'checkEmail';
const COPY = {
  signIn: { title: 'Welcome back', body: 'Your interests and saved stories, on this device too.', action: 'Sign in' },
  create: { title: 'Create your account', body: 'Keep your interests, saved stories and feed on every device.', action: 'Create account' },
  reset: { title: 'Reset your password', body: 'We’ll email you a link to choose a new one.', action: 'Email me a link' },
};

export default function Auth() {
  const router = useRouter();
  const back = useBack();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [providers, setProviders] = useState<{ google?: boolean; apple?: boolean }>({});

  // Offer only the sign-in methods that are switched on for this project, so no button leads nowhere.
  useEffect(() => {
    fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
      .then((response) => response.json()).then((settings) => setProviders(settings?.external ?? {})).catch(() => undefined);
  }, []);

  const switchTo = (next: Mode) => { setError(''); setMode(next); };
  const done = () => { showToast('You’re signed in'); router.dismissTo('/'); };

  const submit = async () => {
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) { setError('Enter a full email address, like name@company.com.'); return; }
    if (mode === 'create' && password.length < 8) { setError('Use at least 8 characters for your password.'); return; }
    if (mode === 'signIn' && !password) { setError('Enter your password.'); return; }
    setBusy(true);
    setError('');
    try {
      if (mode === 'signIn') {
        const { error: problem } = await supabase.auth.signInWithPassword({ email: address, password });
        if (problem) {
          setError(problem.code === 'email_not_confirmed' ? 'Confirm your email first. We sent you a link when you signed up.'
            : problem.code === 'invalid_credentials' ? 'That email and password don’t match. Try again or reset your password.'
              : 'Sign-in didn’t work. Check your connection and try again.');
          return;
        }
        done();
      } else if (mode === 'create') {
        const { data, error: problem } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: callbackUrl() } });
        if (problem) {
          setError(problem.code === 'weak_password' ? 'That password is too easy to guess. Try a longer one.'
            : problem.code === 'user_already_exists' ? 'You already have an account with this email. Sign in instead.'
              : 'Your account wasn’t created. Check your connection and try again.');
          return;
        }
        if (data.session) done(); else setMode('checkEmail');
      } else {
        const { error: problem } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: callbackUrl('/auth/new-password') });
        if (problem) { setError('The email wasn’t sent. Wait a minute and try again.'); return; }
        setMode('checkEmail');
      }
    } catch {
      setError('Something interrupted that. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const social = async (provider: 'google' | 'apple') => {
    setBusy(true);
    setError('');
    try { if (await signInWith(provider)) done(); } catch (problem) { setError((problem as Error).message); } finally { setBusy(false); }
  };

  if (mode === 'checkEmail') {
    return (
      <Page bar={<View style={{ alignItems: 'flex-end' }}><IconButton name="close" label="Close" onPress={back} /></View>}>
        <Scroll><Notice icon="mail-outline" title="Check your email" body={`If ${email.trim()} can be used with TFN, a link is on its way. Open it on this device.`} action="Back to sign in" onAction={() => switchTo('signIn')} /></Scroll>
      </Page>
    );
  }

  const copy = COPY[mode];
  return (
    <Page bar={<View style={{ alignItems: 'flex-end', paddingHorizontal: 8, paddingTop: 8 }}><IconButton name="close" label="Close" onPress={back} /></View>}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Scroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 16 }}>
          <View style={{ gap: 8, marginBottom: 8 }}>
            <T v="title" accessibilityRole="header">{copy.title}</T>
            <T c="muted">{copy.body}</T>
          </View>
          {mode !== 'reset' && providers.google ? <Button kind="secondary" icon="logo-google" label="Continue with Google" disabled={busy} onPress={() => void social('google')} /> : null}
          {mode !== 'reset' && providers.apple ? <Button kind="secondary" icon="logo-apple" label="Continue with Apple" disabled={busy} onPress={() => void social('apple')} /> : null}
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
          {mode !== 'reset' ? (
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={mode === 'create' ? 'new-password' : 'current-password'} textContentType={mode === 'create' ? 'newPassword' : 'password'} hint={mode === 'create' ? 'At least 8 characters' : undefined} returnKeyType="go" onSubmitEditing={() => void submit()} />
          ) : null}
          {error ? <T c="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">{error}</T> : null}
          <Button label={copy.action} busy={busy} onPress={() => void submit()} />
          {mode === 'signIn' ? <Button kind="plain" label="Forgot your password?" onPress={() => switchTo('reset')} /> : null}
          <Button kind="plain" label={mode === 'signIn' ? 'New to TFN? Create an account' : 'Have an account? Sign in'} onPress={() => switchTo(mode === 'signIn' ? 'create' : 'signIn')} />
        </Scroll>
      </KeyboardAvoidingView>
    </Page>
  );
}
