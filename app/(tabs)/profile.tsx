import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getSitePages, type SitePage } from '../../src/content';
import { isEditor } from '../../src/content/notes';
import { localDay, streak, topTopics } from '../../src/intelligence/engine';
import { useBrain, useHistory } from '../../src/intelligence/store';
import { supabase } from '../../src/lib/supabase';
import { usePassages } from '../../src/library/passages';
import { useSaved } from '../../src/library/saved';
import { GUTTER } from '../../src/theme';
import { useCard } from '../../src/ui/light';
import { Button, Icon, Page, Scroll, Press, Row, SectionTitle, SignalLine, T } from '../../src/ui/core';
import { useAuth } from '../../src/user/auth';
import { usePreferences } from '../../src/user/preferences';

export default function Profile() {
  const router = useRouter();
  const card = useCard();
  const { user, ready } = useAuth();
  const { interests, notifications, learning } = usePreferences();
  const brain = useBrain();
  const saved = useSaved();
  const passages = usePassages();
  const history = useHistory();
  const [editor, setEditor] = useState(false);
  const [name, setName] = useState('');
  const [pages, setPages] = useState<SitePage[]>([]);

  useEffect(() => { getSitePages().then(setPages).catch(() => undefined); }, []);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) { setName(''); setEditor(false); return; }
    isEditor().then(setEditor).catch(() => setEditor(false));
    supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle().then(({ data }) => setName(data?.display_name ?? ''), () => undefined);
  }, [userId]);

  const now = Date.now();
  const minutes = Math.round(Array.from({ length: 7 }, (_, back) => brain.days[localDay(now - back * 86_400_000)]?.ms ?? 0).reduce((a, b) => a + b, 0) / 60_000);
  const days = streak(brain, now);
  const topics = topTopics(brain, now, 3);

  return (
    <Page>
      <Scroll>
        <View style={styles.head}>
          {user ? (
            <Press onPress={() => router.push('/account/edit-profile')} accessibilityLabel="Edit your profile" style={{ gap: 2 }}>
              <T v="title">{name || 'Your profile'}</T>
              <T v="small" c="muted">{user.email ?? user.phone}</T>
            </Press>
          ) : (
            <>
              <T v="title">Make TFN yours</T>
              <T c="muted">Sign in to keep your interests, saved stories and feed on every device.</T>
              {ready ? <Button label="Sign in or create account" onPress={() => router.push('/auth')} style={{ marginTop: 16, alignSelf: 'flex-start' }} /> : null}
            </>
          )}
        </View>

        <Press onPress={() => router.push('/account/intelligence')} accessibilityLabel="TFN News Intelligence" style={[card, styles.card]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T v="headline" style={{ flex: 1 }}>TFN News Intelligence</T>
            <Icon name="chevron-forward" size={18} c="muted" />
          </View>
          {!learning ? <T v="small" c="muted">Learning is off. Your feed uses only the topics you follow.</T>
            : topics.length ? (
              <View style={{ gap: 8, marginTop: 4 }}>
                {topics.map((topic) => (
                  <View key={topic.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                    <T v="small" numberOfLines={1} style={{ width: 120 }}>{topic.label}</T>
                    <SignalLine progress={topic.share} style={{ flex: 1 }} />
                  </View>
                ))}
                {minutes ? <T v="small" c="muted">{minutes} min read this week{days > 1 ? `, ${days} days in a row` : ''}</T> : null}
              </View>
            ) : <T v="small" c="muted">Your feed learns from what you spend time on. Read a few stories and your interests will show here.</T>}
        </Press>

        {editor ? <><SectionTitle title="For editors" /><Row icon="checkmark-done-outline" label="Review key points" value="Approve AI drafts before readers see them" onPress={() => router.push('/account/review')} last /></> : null}
        <SectionTitle title="Your library" />
        <Row icon="bookmark-outline" label="Saved stories" value={saved.length ? `${saved.length} saved` : undefined} onPress={() => router.push('/saved')} />
        <Row icon="pencil-outline" label="Highlights" value={passages.length ? `${passages.length} kept` : undefined} onPress={() => router.push('/passages')} />
        <Row icon="time-outline" label="Reading history" value={history.length ? `${history.length} recent` : undefined} onPress={() => router.push('/history')} last />

        <SectionTitle title="Preferences" />
        <Row icon="radio-outline" label="What you follow" value={interests.length ? interests.slice(0, 3).map((item) => item.label).join(', ') + (interests.length > 3 ? ` and ${interests.length - 3} more` : '') : 'None yet'} onPress={() => router.push('/account/interests')} />
        <Row icon="notifications-outline" label="Notifications" value={notifications.enabled ? 'On' : 'Off'} onPress={() => router.push('/account/notifications')} />
        <Row icon="contrast-outline" label="Appearance" value="Theme and text size" onPress={() => router.push('/account/appearance')} />
        <Row icon="person-outline" label="Account" value={user ? 'Edit profile, sign out' : 'Sign in or create account'} onPress={() => router.push('/account/settings')} last />

        {pages.length ? (
          <>
            <SectionTitle title="About TFN" />
            {pages.slice(0, 12).map((page, index, list) => <Row key={page.id} label={page.title} onPress={() => router.push({ pathname: '/page/[id]', params: { id: String(page.id), title: page.title } })} last={index === list.length - 1} />)}
          </>
        ) : null}
      </Scroll>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 24, gap: 8 },
  card: { marginHorizontal: GUTTER, padding: 16, gap: 8 },
});
