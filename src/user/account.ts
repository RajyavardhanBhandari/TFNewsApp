import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { currentUserId, supabase } from '../lib/supabase';
import { ROLES as LEANS, THEMES, topicLabel, type Interest, type InterestType } from '../intelligence/topics';
import { preferences, updatePreferences } from './preferences';

WebBrowser.maybeCompleteAuthSession();

export type Profile = {
  display_name: string | null; role: string | null; company_name: string | null;
  job_title: string | null; location: string | null; bio: string | null; linkedin_url: string | null;
};
export const PROFILE_FIELDS = 'display_name,role,company_name,job_title,location,bio,linkedin_url';
export const ROLES = ['Founder', 'Co-Founder', 'Investor', 'Angel Investor', 'Operator', 'Startup Professional', 'Student', 'Mentor / Advisor', 'Other'];

export function callbackUrl(next?: string): string {
  const query = next ? `?next=${encodeURIComponent(next)}` : '';
  return Platform.OS === 'web' ? `${window.location.origin}/auth/callback${query}` : Linking.createURL(`auth/callback${query}`);
}

/** Finish any link that returns to the app: OAuth, email confirmation or password reset. */
export async function completeSignIn(url: string): Promise<void> {
  const params = new URLSearchParams(url.split('#')[0].split('?')[1] ?? '');
  const problem = params.get('error_description');
  if (problem) throw new Error(problem);
  const code = params.get('code');
  if (!code) throw new Error('This link has expired. Request a new one and try again.');
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw new Error('This link has expired or was opened on another device. Request a new one here.');
}

export async function signInWith(provider: 'google' | 'apple'): Promise<boolean> {
  const redirectTo = callbackUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data.url) throw new Error(`${provider === 'google' ? 'Google' : 'Apple'} sign-in is not available right now. Use your email instead.`);
  if (Platform.OS === 'web') { window.location.assign(data.url); return false; }
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  await completeSignIn(result.url);
  return true;
}

function interestFrom(key: string, type: string): Interest {
  return THEMES.find((item) => item.key === key) ?? { key, type: type as InterestType, label: topicLabel(key) };
}

/** Joins what was chosen on this device with what the account already has. */
export async function syncAccount(userId: string): Promise<void> {
  const [interestRows, profile] = await Promise.all([
    supabase.from('user_interests').select('interest_type,interest_key').eq('user_id', userId).order('created_at'),
    supabase.from('profiles').select('personalization_consent,onboarding_completed,role').eq('id', userId).maybeSingle(),
  ]);
  if (interestRows.error || profile.error) return;
  const local = preferences.get();
  const remote = (interestRows.data ?? []).map((row) => interestFrom(row.interest_key, row.interest_type));
  const merged = Array.from(new Map([...remote, ...local.interests].map((item) => [item.key, item])).values());
  const lean = LEANS.find((item) => item.key === local.role);
  const returning = profile.data?.onboarding_completed === true;
  updatePreferences({
    interests: merged,
    role: local.role ?? LEANS.find((item) => item.profile === profile.data?.role)?.key,
    onboarded: local.onboarded || returning || merged.length > 0,
    // A returning reader's stored choice wins, unless they already turned learning off on this device.
    learning: local.learning && (returning ? profile.data?.personalization_consent !== false : true),
  });
  if (merged.length !== remote.length) await pushInterests(merged);
  await supabase.from('profiles').upsert(
    { id: userId, ...(profile.data?.role || !lean ? {} : { role: lean.profile }), onboarding_completed: true, personalization_consent: preferences.get().learning },
    { onConflict: 'id' },
  );
}

async function pushInterests(interests: Interest[]): Promise<void> {
  if (!(await currentUserId())) return;
  await supabase.rpc('replace_my_interests', { p_interests: interests.map(({ type, key, label }) => ({ type, key, label })) });
}

let pending: ReturnType<typeof setTimeout> | undefined;
export function setInterests(interests: Interest[]) {
  updatePreferences({ interests });
  clearTimeout(pending);
  pending = setTimeout(() => { void pushInterests(preferences.get().interests).then(undefined, () => undefined); }, 800);
}

export function toggleInterest(interest: Interest): boolean {
  const { interests } = preferences.get();
  const following = interests.some((item) => item.key === interest.key);
  setInterests(following ? interests.filter((item) => item.key !== interest.key) : [...interests, interest]);
  return !following;
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw new Error('Your account was not deleted. Check your connection and try again.');
  await supabase.auth.signOut({ scope: 'local' });
}
