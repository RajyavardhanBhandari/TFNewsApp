import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { favouriteHour, localDay, streak, topTopics } from '../../src/intelligence/engine';
import { clearHistory, removeTopic, resetBrain, useBrain } from '../../src/intelligence/store';
import { eraseServerIntelligence } from '../../src/intelligence/sync';
import { currentUserId, supabase } from '../../src/lib/supabase';
import { GUTTER, useColors } from '../../src/theme';
import { BackBar, IconButton, Page, Scroll, Row, SectionTitle, SignalLine, T, Toggle } from '../../src/ui/core';
import { askToConfirm, showToast } from '../../src/ui/overlay';
import { updatePreferences, usePreferences } from '../../src/user/preferences';

const DAY = 86_400_000;
const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;

/** Everything TFN News Intelligence believes about the reader, and the controls to change it. */
export default function Intelligence() {
  const colors = useColors();
  const brain = useBrain();
  const { learning } = usePreferences();
  const [now] = useState(() => Date.now());
  const topics = topTopics(brain, now);
  const week = Array.from({ length: 7 }, (_, index) => {
    const time = now - (6 - index) * DAY;
    return { label: new Date(time).toLocaleDateString('en-IN', { weekday: 'narrow' }), full: new Date(time).toLocaleDateString('en-IN', { weekday: 'long' }), minutes: (brain.days[localDay(time)]?.ms ?? 0) / 60_000, stories: brain.days[localDay(time)]?.stories ?? 0 };
  });
  const total = week.reduce((sum, day) => sum + day.minutes, 0);
  const finished = week.reduce((sum, day) => sum + day.stories, 0);
  const max = Math.max(5, ...week.map((day) => day.minutes));
  const hour = favouriteHour(brain);
  const days = streak(brain, now);

  const setLearning = (value: boolean) => {
    updatePreferences({ learning: value });
    void currentUserId().then((id) => { if (id) void supabase.from('profiles').update({ personalization_consent: value }).eq('id', id).then(() => undefined); });
  };
  const reset = () => askToConfirm({
    title: 'Start your feed over?', body: 'This erases what TFN has learned from your reading, on this device and in your account. Topics you follow and saved stories stay.', action: 'Erase and start over',
    onConfirm: () => {
      resetBrain();
      clearHistory();
      eraseServerIntelligence().then(() => showToast('Your feed is starting fresh')).catch((problem: Error) => showToast(problem.message));
    },
  });

  return (
    <Page bar={<BackBar title="TFN News Intelligence" />}>
      <Scroll>
        <Row label="Learn from my reading" value="Uses time spent, how far you read, saves and shares to order your feed" right={<Toggle label="Learn from my reading" value={learning} onChange={setLearning} />} last />

        <SectionTitle title="What you’re into" note={topics.length ? 'Longer lines mean stronger interest. Remove any that are wrong.' : undefined} />
        {topics.length ? topics.map((topic) => (
          <View key={topic.key} accessible={false} style={styles.topic}>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <T v="label" style={{ flex: 1 }}>{topic.label}</T>
                <T v="meta" c="muted">{topic.ms >= 60_000 ? `${Math.round(topic.ms / 60_000)} min read` : 'Just started'}</T>
              </View>
              <SignalLine animated progress={topic.share} />
            </View>
            <IconButton name="close" label={`Remove ${topic.label}`} onPress={() => { removeTopic(topic.key); showToast(`${topic.label} removed from what TFN learned`); }} />
          </View>
        )) : <T c="muted" style={{ paddingHorizontal: GUTTER }}>Nothing yet. Read a few stories and the topics you spend time on will appear here.</T>}

        <SectionTitle title="Your week" note={total >= 1 ? `${Math.round(total)} minutes, ${finished} ${finished === 1 ? 'story' : 'stories'} finished` : 'Reading time will show here'} />
        <View style={styles.chart}>
          {week.map((day, index) => (
            <View key={index} accessible accessibilityLabel={`${day.full}, ${Math.round(day.minutes)} minutes`} style={styles.day}>
              <T v="meta" c="muted">{day.minutes >= 1 ? Math.round(day.minutes) : ''}</T>
              <View style={{ width: '100%', borderRadius: 4, height: Math.max(3, (day.minutes / max) * 88), backgroundColor: day.minutes >= 1 ? colors.amber : colors.line }} />
              <T v="meta" c={index === 6 ? 'text' : 'muted'}>{day.label}</T>
            </View>
          ))}
        </View>
        {days > 1 || hour !== undefined ? (
          <T c="muted" style={{ paddingHorizontal: GUTTER, marginTop: 16 }}>
            {[days > 1 ? `You’ve read ${days} days in a row.` : '', hour !== undefined ? `You read most around ${clock(hour)}, so briefs aim for that time.` : ''].filter(Boolean).join(' ')}
          </T>
        ) : null}

        <SectionTitle title="How it works" />
        <T c="muted" style={{ paddingHorizontal: GUTTER }}>
          Finishing a story counts more than opening it, and leaving after a few seconds counts against. Interests fade by half every two weeks, so your feed moves on when you do. About one story in six is something new, on purpose.
        </T>
        <T c="muted" style={{ paddingHorizontal: GUTTER, marginTop: 16, marginBottom: 16 }}>
          This runs on your device. If you’re signed in, a copy is kept in your TFN account so your feed follows you to a new phone. It is never sold or shared.
        </T>
        <Row icon="refresh-outline" label="Start over" danger onPress={reset} last />
      </Scroll>
    </Page>
  );
}

const styles = StyleSheet.create({
  topic: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: GUTTER, paddingRight: 8, minHeight: 64 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: GUTTER, height: 144 },
  day: { flex: 1, alignItems: 'center', gap: 8 },
});
