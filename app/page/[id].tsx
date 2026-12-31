import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { getSitePage, type SitePage } from '../../src/content';
import { GUTTER } from '../../src/theme';
import { ArticleBody } from '../../src/ui/ArticleBody';
import { BackBar, FeedSkeleton, Notice, Page, Scroll, T } from '../../src/ui/core';

/** Website pages such as About, Contact and Privacy. */
export default function SitePageScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const [page, setPage] = useState<SitePage>();
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); getSitePage(Number(id)).then(setPage).catch((problem: Error) => setError(problem.message)); }, [id]);
  useEffect(load, [load]);
  return (
    <Page bar={<BackBar />}>
      {error ? <Scroll><Notice icon="cloud-offline-outline" title="Page didn’t load" body={error} action="Try again" onAction={load} /></Scroll> : (
        <Scroll>
          <View style={{ paddingHorizontal: GUTTER, paddingBottom: 24 }}><T v="title" accessibilityRole="header">{page?.title ?? title ?? ' '}</T></View>
          {page ? <ArticleBody html={page.html} title={page.title} /> : <FeedSkeleton lead={false} />}
        </Scroll>
      )}
    </Page>
  );
}
