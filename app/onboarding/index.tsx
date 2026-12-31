import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { enableNotifications, notificationsSupported } from '../../src/notifications/service';
import { GUTTER, useColors } from '../../src/theme';
import { getArticles, type Article } from '../../src/content';
import { Glass, useCard } from '../../src/ui/light';
import { Photo, StoryMeta } from '../../src/ui/stories';
import { Button, Icon, Page, Scroll, SignalLine, T, Wordmark, type IconName } from '../../src/ui/core';
import { TopicPicker } from '../../src/ui/TopicPicker';
import { updatePreferences, usePreferences } from '../../src/user/preferences';

const MINIMUM = 3;
type Step = 'welcome' | 'topics' | 'notifications';

/** First run. Under a minute, no account needed, every step can be changed later in You. */
export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { interests } = usePreferences();
  const [step, setStep] = useState<Step>('welcome');
  const [busy, setBusy] = useState(false);

  const finish = () => { updatePreferences({ onboarded: true }); router.replace('/home'); };
  const afterTopics = () => (notificationsSupported ? setStep('notifications') : finish());
  const allow = async () => {
    setBusy(true);
    await enableNotifications().catch(() => false);
    setBusy(false);
    finish();
  };
  const left = MINIMUM - interests.length;

  return (
    <Page padded>
      <View style={styles.top}>
        <Wordmark size={step === 'welcome' ? 44 : 25} />
        {step !== 'welcome' ? <Button kind="plain" label="Skip" onPress={step === 'topics' ? afterTopics : finish} style={{ minHeight: 40, paddingHorizontal: 0 }} /> : null}
      </View>
      {step === 'welcome' ? (
        <View style={styles.welcome}>
          <Preludes />
          <T v="title" accessibilityRole="header">India’s startup news, picked for you.</T>
          <T c="muted">Funding, founders and what’s next from The Founder Nation. The more you read, the better your feed gets.</T>
        </View>
      ) : null}
      {step === 'topics' ? (
        <Scroll contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}>
          <T v="title" accessibilityRole="header">What do you want to keep up with?</T>
          <T c="muted" style={{ marginBottom: 16 }}>Pick at least three. Your feed starts here and learns from what you read.</T>
          <TopicPicker />
        </Scroll>
      ) : null}
      {step === 'notifications' ? (
        <Scroll contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 8 }}>
          <T v="title" accessibilityRole="header">Get the news worth stopping for</T>
          <T c="muted" style={{ marginBottom: 24 }}>Two short briefs a day, at most. Nothing between 10 pm and 8 am.</T>
          <Preview icon="cafe-outline" when="8:30 am" title="Chai ready? So is your brief ☕" body="The startup world in about 3 minutes." />
          <Preview icon="moon-outline" when="7:00 pm" title="Who raised today? 👀" body="The day’s deals, all in one place." />
        </Scroll>
      ) : null}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16, borderTopColor: colors.line, borderTopWidth: step === 'topics' ? StyleSheet.hairlineWidth : 0 }]}>
        {step === 'welcome' ? (
          <>
            <Button label="Get started" onPress={() => setStep('topics')} />
            <Button kind="plain" label="I already have an account" onPress={() => router.push('/auth')} />
          </>
        ) : null}
        {step === 'topics' ? (
          <>
            <SignalLine animated progress={interests.length / MINIMUM} />
            <Button label={left > 0 ? `Pick ${left} more` : 'Continue'} disabled={left > 0} onPress={afterTopics} />
          </>
        ) : null}
        {step === 'notifications' ? (
          <>
            <Button label="Turn on notifications" busy={busy} onPress={() => void allow()} />
            <Button kind="plain" label="Not now" onPress={finish} />
          </>
        ) : null}
      </View>
    </Page>
  );
}

/** The newest TFN headlines, floating over each other, so the first screen already shows the product. */
function Preludes() {
  const [articles, setArticles] = useState<Article[]>([]);
  const { height, fontScale } = useWindowDimensions();
  // Fewer cards on short phones or with large text, so they never run into the headline.
  const room = height / fontScale;
  const count = room > 760 ? 3 : room > 620 ? 2 : room > 540 ? 1 : 0;
  useEffect(() => { getArticles({ perPage: 40 }).then(({ items }) => setArticles(items.filter((item) => item.image).slice(0, 3))).catch(() => undefined); }, []);
  return (
    <View style={styles.preludes}>
      {articles.slice(0, count).map((article, index) => (
        <Glass key={article.id} floating radius={24} style={{ padding: 16, flexDirection: 'row', gap: 16, alignItems: 'center', marginLeft: index === 1 ? 32 : 0, marginRight: index === 1 ? 0 : 32, marginTop: index ? -8 : 0 }}>
          <Photo image={article.image} ratio={1} width={56} radius={16} />
          <View style={{ flex: 1, gap: 4 }}><T v="label" numberOfLines={2}>{article.title}</T><StoryMeta article={article} /></View>
        </Glass>
      ))}
    </View>
  );
}

function Preview({ icon, when, title, body }: { icon: IconName; when: string; title: string; body: string }) {
  const card = useCard();
  return (
    <View style={[card, styles.preview]}>
      <Icon name={icon} size={24} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}><T v="label" style={{ flex: 1 }}>{title}</T><T v="meta" c="muted">{when}</T></View>
        <T v="small" c="muted">{body}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: GUTTER, paddingVertical: 16, minHeight: 72 },
  welcome: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: GUTTER, paddingBottom: 32, gap: 16 },
  preludes: { flex: 1, justifyContent: 'center' },
  bottom: { paddingHorizontal: GUTTER, paddingTop: 16, gap: 8, marginTop: 'auto' },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
});
