import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { CATEGORIES, disableNotifications, enableNotifications, getPushPreferences, notificationsSupported, savePace, scheduleBriefs, setPushPreference, type CategoryKey } from '../../src/notifications/service';
import type { Pace } from '../../src/notifications/plan';
import { GUTTER } from '../../src/theme';
import { BackBar, Chip, Notice, Page, Scroll, Row, SectionTitle, T, Toggle } from '../../src/ui/core';
import { askToConfirm, showToast } from '../../src/ui/overlay';
import { useAuth } from '../../src/user/auth';
import { preferences, updatePreferences, usePreferences } from '../../src/user/preferences';

const PACES: { value: Pace; label: string; note: string }[] = [
  { value: 'one', label: 'One a day', note: 'One message a day, naming the story we think you’ll want most.' },
  { value: 'three', label: 'Up to three', note: 'Your briefs and the odd story that fits you. Never more than three a day.' },
  { value: 'big', label: 'Only big news', note: 'Breaking news, editors’ picks and very large rounds. Most days, nothing.' },
];

export default function NotificationSettings() {
  const router = useRouter();
  const { user } = useAuth();
  const { notifications } = usePreferences();
  const [push, setPush] = useState<Record<string, boolean>>({});
  useEffect(() => { if (user) getPushPreferences().then(setPush).catch(() => undefined); }, [user]);

  const toggle = (label: string, value: boolean, onChange: (value: boolean) => void) => <Toggle label={label} value={value} onChange={onChange} />;

  const setAll = async (value: boolean) => {
    if (!value) { await disableNotifications(); return; }
    if (!(await enableNotifications())) {
      askToConfirm({ title: 'Notifications are blocked', body: 'Your phone is set to block notifications from TFN. You can allow them in your phone’s settings.', action: 'Open settings', onConfirm: () => void Linking.openSettings() });
    }
  };
  const setBrief = (patch: Partial<typeof notifications>) => {
    updatePreferences({ notifications: { ...preferences.get().notifications, ...patch } });
    void scheduleBriefs();
    void savePace();
  };
  const setCategory = (key: CategoryKey, value: boolean) => {
    const before = push;
    setPush({ ...push, [key]: value });
    setPushPreference(key, value).catch((problem: Error) => { setPush(before); showToast(problem.message); });
  };

  return (
    <Page bar={<BackBar title="Notifications" />}>
      {!notificationsSupported ? <Scroll><Notice icon="phone-portrait-outline" title="Available on your phone" body="Install the TFN app on iPhone or Android to get briefs and breaking news." /></Scroll> : (
        <Scroll>
          <Row label="Allow notifications" value="Never between 10 pm and 8 am" right={toggle('Allow notifications', notifications.enabled, (value) => void setAll(value))} last />
          {notifications.enabled ? (
            <>
              <SectionTitle title="How many" />
              <View style={{ paddingHorizontal: GUTTER, gap: 16 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {PACES.map((item) => <Chip key={item.value} label={item.label} selected={notifications.pace === item.value} onPress={() => setBrief({ pace: item.value })} />)}
                </View>
                <T v="small" c="muted">{PACES.find((item) => item.value === notifications.pace)?.note}{notifications.pace === 'big' && !user ? ' Sign in to get it as it happens.' : ''}</T>
              </View>
              {notifications.pace === 'big' ? null : <>
              <SectionTitle title="Daily briefs" note="Timed to when you usually read" />
              <Row icon="cafe-outline" label="Morning brief" value="Around 8:30 am to start with" right={toggle('Morning brief', notifications.morning, (value) => setBrief({ morning: value }))} />
              <Row icon="moon-outline" label="Evening catch-up" value="Around 7 pm to start with" right={toggle('Evening catch-up', notifications.evening, (value) => setBrief({ evening: value }))} />
              <Row icon="bookmark-outline" label="Unfinished stories" value="One reminder for a story you left halfway" right={toggle('Unfinished stories', notifications.unfinished, (value) => setBrief({ unfinished: value }))} last />
              </>}
              <SectionTitle title="As it happens" note={user ? undefined : 'Sign in to get news as it breaks'} />
              {user ? CATEGORIES.map((item, index) => (
                <Row key={item.key} label={item.label} value={item.description} right={toggle(item.label, push[item.key] ?? true, (value) => setCategory(item.key, value))} last={index === CATEGORIES.length - 1} />
              )) : <Row icon="person-outline" label="Sign in or create account" onPress={() => router.push('/auth')} last />}
            </>
          ) : <View />}
        </Scroll>
      )}
    </Page>
  );
}
