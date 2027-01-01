import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getArticle, getArticles, peekArticle, readingMinutes, timeAgo, wordCount, type Article } from '../../src/content';
import { getNamed } from '../../src/content/feeds';
import { useNotes } from '../../src/content/notes';
import { namesIn } from '../../src/content/names';
import { useReading } from '../../src/intelligence/useReading';
import { rank } from '../../src/intelligence/engine';
import { reader, track } from '../../src/intelligence/store';
import { isNoise, topicKey, topicsOf } from '../../src/intelligence/topics';
import { togglePassage, usePassages } from '../../src/library/passages';
import { useSaved } from '../../src/library/saved';
import { listen, stopListening, useListening } from '../../src/reading/listen';
import { GUTTER } from '../../src/theme';
import { useCard } from '../../src/ui/light';
import { Appearance } from '../../src/ui/Appearance';
import { ArticleBody } from '../../src/ui/ArticleBody';
import { BackBar, Button, Chip, FeedSkeleton, Icon, IconButton, Notice, Page, Row, Scroll, Press, SectionTitle, SignalLine, T, tap } from '../../src/ui/core';
import { lessLike, moreLike, offerNotifications, saveStory, shareStory, Sheet, showToast } from '../../src/ui/overlay';
import { ShareCard } from '../../src/ui/ShareCard';
import { Photo, StoryRow } from '../../src/ui/stories';

/** Shorter stories do not need a contents list. */
const LONG_WORDS = 1_000;
type Panel = { kind: 'look' | 'sections' | 'share' } | { kind: 'passage'; text: string };

export default function ArticleScreen() {
  const { id: param } = useLocalSearchParams<{ id: string }>();
  const id = Number(param);
  return <Story key={id} id={id} />;
}

function Story({ id }: { id: number }) {
  const card = useCard();
  const router = useRouter();
  const [article, setArticle] = useState<Article | undefined>(() => peekArticle(id));
  const [error, setError] = useState('');
  const [related, setRelated] = useState<Article[]>([]);
  const [verdict, setVerdict] = useState<'more' | 'less'>();
  const [earlier, setEarlier] = useState<Article[]>([]);
  const [panel, setPanel] = useState<Panel>();
  const [attempt, setAttempt] = useState(0);
  const saved = useSaved().some((item) => item.id === id);
  const notes = useNotes(id);
  const reading = useReading(article, offerNotifications);

  useEffect(() => {
    let active = true;
    setError('');
    getArticle(id).then((full) => {
      if (!active) return;
      setArticle(full);
      track({ type: 'open', article: full });
      const section = full.categories[0]?.id;
      getArticles({ perPage: 12, categoryId: section }).then(({ items }) => {
        if (!active) return;
        const others = items.filter((item) => item.id !== id);
        setRelated(rank({ articles: others, ...reader() }).slice(0, 4).map((item) => item.article));
      }).catch(() => undefined);
    }).catch((problem: Error & { status?: number }) => {
      if (active) setError(problem.status === 404 ? 'This story is no longer available on TFN.' : problem.message);
    });
    return () => { active = false; };
  }, [id, attempt]);

  const names = useMemo(() => (article?.html ? namesIn(article) : []), [article]);
  const company = names[0];
  useEffect(() => {
    if (!company) { setEarlier([]); return undefined; }
    let active = true;
    getNamed(company).then(({ items }) => { if (active) setEarlier(items.map((item) => item.article).filter((item) => item.id !== id).slice(0, 3)); }).catch(() => undefined);
    return () => { active = false; };
  }, [company, id]);

  const passages = usePassages();
  const kept = useMemo(() => new Set(passages.filter((item) => item.article.id === id).map((item) => item.text)), [passages, id]);
  const onHold = useCallback((text: string) => { tap(); setPanel({ kind: 'passage', text }); }, []);

  const scroll = useRef<ScrollViewInstance>(null);
  const bodyTop = useRef(0);
  const [headings, setHeadings] = useState<{ title: string; y: number }[]>([]);
  const onHeading = useCallback((title: string, y: number) => setHeadings((items) => [...items.filter((item) => item.title !== title), { title, y }].sort((a, b) => a.y - b.y)), []);
  const insets = useSafeAreaInsets();
  const long = Boolean(article?.html) && headings.length > 2 && wordCount(article!.html) > LONG_WORDS;

  const listening = useListening();
  const speaking = listening?.queue[listening.index]?.id === id;
  const close = () => setPanel(undefined);
  const openName = (name: string) => router.push({ pathname: '/name/[name]', params: { name } });

  return (
    <Page bar={(
      <>
      <BackBar>
        {article?.html ? <IconButton name={speaking ? 'stop-circle' : 'headset-outline'} label={speaking ? 'Stop listening' : 'Listen to this story'} active={speaking} onPress={() => (speaking ? stopListening() : listen([article]))} /> : null}
        <IconButton name="text" label="Text size and theme" onPress={() => setPanel({ kind: 'look' })} />
        {article ? <IconButton name={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? 'Remove from saved' : 'Save story'} active={saved} onPress={() => saveStory(article)} /> : null}
        {article ? <IconButton name="share-outline" label="Share story" onPress={() => setPanel({ kind: 'share' })} /> : null}
      </BackBar>
      <SignalLine progress={reading.progress} height={2.5} track={false} />
      </>
    )}>
      {error && !article?.html ? (
        <Scroll><Notice icon="cloud-offline-outline" title="Story didn’t load" body={error} action="Try again" onAction={() => setAttempt((n) => n + 1)} second="Go to Home" onSecond={() => router.replace('/home')} /></Scroll>
      ) : !article ? <Scroll><FeedSkeleton /></Scroll> : (
        <Scroll key="story" ref={scroll} onScroll={reading.onScroll} scrollEventThrottle={64}>
          <View style={styles.head}>
            <View style={styles.topicLine}>
              {article.categories.slice(0, 2).map((category) => (
                <Press key={category.id} accessibilityRole="link" hitSlop={10} onPress={() => router.push(`/topic/c${category.id}` as never)}>
                  <T v="label" c="amberText">{category.name}</T>
                </Press>
              ))}
            </View>
            <T v="title" accessibilityRole="header" selectable>{article.title}</T>
            <View style={styles.byline}>
              {article.author ? (
                <Press accessibilityRole="link" hitSlop={8} onPress={() => router.push({ pathname: '/author/[id]', params: { id: String(article.author!.id), name: article.author!.name } })}>
                  <T v="meta">{article.author.name}</T>
                </Press>
              ) : null}
              <T v="meta" c="muted">{timeAgo(article.publishedAt)}</T>
              {article.html ? <T v="meta" c="muted">{readingMinutes(article.html)} min read</T> : null}
            </View>
          </View>
          {article.image ? <View style={{ paddingHorizontal: GUTTER }}><Photo image={article.image} radius={24} ratio={article.image.width && article.image.height ? Math.max(1.2, article.image.width / article.image.height) : 16 / 9} /></View> : null}
          <View onLayout={(event) => { bodyTop.current = event.nativeEvent.layout.y; reading.onBodyLayout(event); }} style={{ paddingTop: 24, minHeight: 200 }}>
            {article.html && notes ? (
              <View style={[card, styles.points]}>
                <T v="headline" accessibilityRole="header">Key points</T>
                {notes.points.map((point) => <View key={point} style={{ flexDirection: 'row', gap: 16 }}><T c="amberText">•</T><T style={{ flex: 1 }}>{point}</T></View>)}
              </View>
            ) : null}
            {long ? (
              <Press accessibilityLabel="Jump to section" onPress={() => setPanel({ kind: 'sections' })} style={[card, styles.jump]}>
                <Icon name="list" size={20} c="amberText" />
                <T v="label" style={{ flex: 1 }}>Jump to section</T>
                <T v="meta" c="muted">{headings.length} sections</T>
              </Press>
            ) : null}
            {article.html ? <ArticleBody html={article.html} title={article.title} kept={kept} onHold={onHold} onHeading={onHeading} /> : <FeedSkeleton lead={false} />}
          </View>

          {article.html ? (
            <>
              <View style={[card, styles.verdict]}>
                <T v="headline">{verdict === 'more' ? 'Noted. More like this is on its way.' : verdict === 'less' ? 'Noted. You’ll see less of this.' : 'Want more stories like this?'}</T>
                {verdict ? null : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button kind="secondary" icon="thumbs-up-outline" label="More" onPress={() => { setVerdict('more'); moreLike(article); }} style={{ flex: 1 }} />
                    <Button kind="secondary" icon="thumbs-down-outline" label="Less" onPress={() => { setVerdict('less'); lessLike(article); }} style={{ flex: 1 }} />
                  </View>
                )}
              </View>
              {names.length ? (
                <>
                  <SectionTitle title={earlier.length ? `More on ${company}` : 'In this story'} action={earlier.length ? 'See all' : undefined} onAction={() => openName(company!)} />
                  {earlier.map((item) => <StoryRow key={item.id} article={item} />)}
                  <View style={[styles.tags, { marginTop: 8 }]}>{names.map((name) => <Chip key={name} label={name} onPress={() => openName(name)} />)}</View>
                </>
              ) : null}
              {article.tags.length ? (
                <View style={styles.tags}>
                  {article.tags.filter((tag) => tag.id && !isNoise(tag.slug) && !names.some((name) => topicKey(tag.slug).includes(topicKey(name)))).slice(0, 5).map((tag) => <Chip key={tag.id} label={tag.name} onPress={() => router.push({ pathname: '/topic/[id]', params: { id: `t${tag.id}`, name: tag.name, slug: tag.slug } })} />)}
                </View>
              ) : null}
              {related.length ? (
                <>
                  <SectionTitle title="Read next" note={topicsOf(article)[0] ? `More on ${topicsOf(article)[0].label}` : undefined} />
                  {related.map((item) => <StoryRow key={item.id} article={item} onHide={() => setRelated((items) => items.filter((other) => other.id !== item.id))} />)}
                </>
              ) : null}
            </>
          ) : null}
        </Scroll>
      )}
      <Sheet open={Boolean(panel)} onClose={close}>
        <View style={{ paddingHorizontal: GUTTER, paddingBottom: 8, gap: 16 }}>
          {panel?.kind === 'look' ? <Appearance /> : null}
          {panel?.kind === 'share' && article ? (
            <>
              <ShareCard article={article} onDone={close} />
              <Button kind="secondary" icon="link" label="Share link" onPress={() => { close(); setTimeout(() => void shareStory(article), 350); }} />
            </>
          ) : null}
          {panel?.kind === 'passage' && article ? (
            <>
              <T v="brief" numberOfLines={4}>{panel.text}</T>
              <Button icon="pencil" label={kept.has(panel.text) ? 'Remove highlight' : 'Highlight'} onPress={() => { showToast(togglePassage(article, panel.text) ? 'Kept in Highlights, under You' : 'Highlight removed'); close(); }} />
              <Button kind="secondary" icon="copy-outline" label="Copy" onPress={() => { void Clipboard.setStringAsync(panel.text).then(() => showToast('Copied')); close(); }} />
            </>
          ) : null}
        </View>
        {panel?.kind === 'sections' ? (
          <ScrollView style={{ maxHeight: 440 }}>
            {headings.map((item, index) => (
              <Row
                key={item.title} label={item.title} last={index === headings.length - 1} right={<View />}
                // Closing the panel gives focus back to its button, so the jump waits for that.
                onPress={() => { close(); setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, bodyTop.current + item.y - insets.top - 64), animated: true }), 350); }}
              />
            ))}
          </ScrollView>
        ) : null}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 24, gap: 8 },
  topicLine: { flexDirection: 'row', gap: 16 },
  byline: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 2 },
  points: { marginHorizontal: GUTTER, marginBottom: 24, padding: 16, gap: 8 },
  jump: { marginHorizontal: GUTTER, marginBottom: 24, paddingHorizontal: 16, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 16 },
  verdict: { marginHorizontal: GUTTER, padding: 16, gap: 16, marginTop: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER, marginTop: 24 },
});
