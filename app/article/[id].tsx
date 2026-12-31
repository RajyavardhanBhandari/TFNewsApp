import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { getArticle, getArticles, peekArticle, readingMinutes, timeAgo, type Article } from '../../src/content';
import { useReading } from '../../src/intelligence/useReading';
import { rank } from '../../src/intelligence/engine';
import { brain, track } from '../../src/intelligence/store';
import { topicsOf } from '../../src/intelligence/topics';
import { useSaved } from '../../src/library/saved';
import { GUTTER } from '../../src/theme';
import { useCard } from '../../src/ui/light';
import { ArticleBody } from '../../src/ui/ArticleBody';
import { BackBar, Button, Chip, FeedSkeleton, IconButton, Notice, Page, Scroll, Press, SectionTitle, SignalLine, T } from '../../src/ui/core';
import { lessLike, moreLike, saveStory, shareStory, showToast } from '../../src/ui/overlay';
import { Photo, StoryRow } from '../../src/ui/stories';
import { preferences, updatePreferences } from '../../src/user/preferences';

const SCALES = [1, 1.15, 1.3, 0.9];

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
  const [attempt, setAttempt] = useState(0);
  const saved = useSaved().some((item) => item.id === id);
  const reading = useReading(article);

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
        setRelated(rank({ articles: others, brain: brain.get(), interests: preferences.get().interests.map((item) => item.key), now: Date.now() }).slice(0, 4).map((item) => item.article));
      }).catch(() => undefined);
    }).catch((problem: Error & { status?: number }) => {
      if (active) setError(problem.status === 404 ? 'This story is no longer available on TFN.' : problem.message);
    });
    return () => { active = false; };
  }, [id, attempt]);

  const cycleText = () => {
    const next = SCALES[(SCALES.indexOf(preferences.get().textScale) + 1) % SCALES.length];
    updatePreferences({ textScale: next });
    showToast(`Text size ${Math.round(next * 100)}%`);
  };

  return (
    <Page bar={(
      <>
      <BackBar>
        <IconButton name="text" label="Change text size" onPress={cycleText} />
        {article ? <IconButton name={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? 'Remove from saved' : 'Save story'} active={saved} onPress={() => saveStory(article)} /> : null}
        {article ? <IconButton name="share-outline" label="Share story" onPress={() => void shareStory(article)} /> : null}
      </BackBar>
      <SignalLine progress={reading.progress} height={2.5} track={false} />
      </>
    )}>
      {error && !article?.html ? (
        <Scroll><Notice icon="cloud-offline-outline" title="Story didn’t load" body={error} action="Try again" onAction={() => setAttempt((n) => n + 1)} second="Go to Home" onSecond={() => router.replace('/home')} /></Scroll>
      ) : !article ? <Scroll><FeedSkeleton /></Scroll> : (
        <Scroll onScroll={reading.onScroll} scrollEventThrottle={64}>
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
          {article.image ? <View style={{ paddingHorizontal: GUTTER }}><Photo image={article.image} full radius={24} ratio={article.image.width && article.image.height ? Math.max(1.2, article.image.width / article.image.height) : 16 / 9} /></View> : null}
          <View onLayout={reading.onBodyLayout} style={{ paddingTop: 24, minHeight: 200 }}>
            {article.html ? <ArticleBody html={article.html} title={article.title} /> : <FeedSkeleton lead={false} />}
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
              {article.tags.length ? (
                <View style={styles.tags}>
                  {article.tags.slice(0, 8).map((tag) => <Chip key={tag.id} label={tag.name} onPress={() => router.push({ pathname: '/topic/[id]', params: { id: `t${tag.id}`, name: tag.name, slug: tag.slug } })} />)}
                </View>
              ) : null}
              {article.author?.bio ? (
                <Press accessibilityRole="link" onPress={() => router.push({ pathname: '/author/[id]', params: { id: String(article.author!.id), name: article.author!.name } })} style={styles.author}>
                  <T v="headline">{article.author.name}</T>
                  <T v="small" c="muted" numberOfLines={3}>{article.author.bio}</T>
                </Press>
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
    </Page>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 24, gap: 8 },
  topicLine: { flexDirection: 'row', gap: 16 },
  byline: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, marginTop: 2 },
  verdict: { marginHorizontal: GUTTER, padding: 16, gap: 16, marginTop: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER, marginTop: 24 },
  author: { paddingHorizontal: GUTTER, marginTop: 24, gap: 4 },
});
