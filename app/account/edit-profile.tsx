import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { GUTTER } from '../../src/theme';
import { BackBar, Button, Chip, FeedSkeleton, Notice, Page, Scroll, T } from '../../src/ui/core';
import { Field } from '../../src/ui/Field';
import { showToast } from '../../src/ui/overlay';
import { PROFILE_FIELDS, ROLES, type Profile } from '../../src/user/account';
import { useAuth } from '../../src/user/auth';

const EMPTY: Profile = { display_name: null, role: null, company_name: null, job_title: null, location: null, bio: null, linkedin_url: null };

export default function EditProfile() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const [profile, setProfile] = useState<Profile>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    supabase.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle().then(({ data, error: problem }) => {
      if (problem) setError('Your profile didn’t load. Go back and try again.');
      else setProfile((data as Profile | null) ?? EMPTY);
    }, () => setError('Your profile didn’t load. Go back and try again.'));
  }, [userId]);

  const set = (field: keyof Profile) => (value: string) => setProfile((current) => ({ ...(current ?? EMPTY), [field]: value }));
  const save = async () => {
    if (!profile || !userId) return;
    setBusy(true);
    setError('');
    const clean = Object.fromEntries(Object.entries(profile).map(([key, value]) => [key, value?.trim() || null]));
    const { error: problem } = await supabase.from('profiles').upsert({ id: userId, ...clean }, { onConflict: 'id' });
    setBusy(false);
    if (problem) { setError('Your changes weren’t saved. Check your connection and try again.'); return; }
    showToast('Profile saved');
    router.back();
  };

  if (ready && !user) return <Page bar={<BackBar />}><Scroll><Notice icon="person-outline" title="You’re signed out" body="Sign in to edit your profile." action="Sign in" onAction={() => router.replace('/auth')} /></Scroll></Page>;
  return (
    <Page bar={<BackBar title="Edit profile" />}>
      {!profile ? <Scroll>{error ? <Notice icon="cloud-offline-outline" title="Profile didn’t load" body={error} /> : <FeedSkeleton lead={false} />}</Scroll> : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Scroll keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 16 }}>
            <Field label="Name" value={profile.display_name ?? ''} onChangeText={set('display_name')} autoComplete="name" />
            <View style={{ gap: 8 }}>
              <T v="label">What describes you best?</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{ROLES.map((role) => <Chip key={role} label={role} selected={profile.role === role} onPress={() => set('role')(profile.role === role ? '' : role)} />)}</View>
            </View>
            <Field label="Company or college" value={profile.company_name ?? ''} onChangeText={set('company_name')} />
            <Field label="Job title" value={profile.job_title ?? ''} onChangeText={set('job_title')} />
            <Field label="City" value={profile.location ?? ''} onChangeText={set('location')} />
            <Field label="LinkedIn" value={profile.linkedin_url ?? ''} onChangeText={set('linkedin_url')} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="linkedin.com/in/you" />
            <Field label="About you" value={profile.bio ?? ''} onChangeText={set('bio')} multiline maxLength={300} />
            {error ? <T c="danger" accessibilityRole="alert">{error}</T> : null}
            <Button label="Save changes" busy={busy} onPress={() => void save()} />
          </Scroll>
        </KeyboardAvoidingView>
      )}
    </Page>
  );
}
