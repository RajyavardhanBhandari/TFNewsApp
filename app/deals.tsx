import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { findDeals, getArticles, getCategories, type Article } from '../src/content';
import { mergeSections } from '../src/intelligence/sections';
import { GUTTER, useColors } from '../src/theme';
import { BackBar, FeedSkeleton, List, Notice, Page, T } from '../src/ui/core';
import { DealRow } from '../src/ui/stories';

/** Every funding round TFN has reported, as a list of who raised and how much. */
export default function Deals() {
  const colors = useColors();
  const [articles, setArticles] = useState<Article[]>([]);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ loading: boolean; more: boolean; error?: string }>({ loading: true, more: true });

  const load = useCallback(async (next: number) => {
    setState((current) => ({ ...current, loading: true, error: undefined }));
    try {
      const funding = mergeSections(await getCategories().catch(() => [])).find((item) => item.key === 'funding');
      const result = await getArticles({ page: next, perPage: 40, categoryId: funding?.ids });
      setArticles((current) => (next === 1 ? result.items : [...current, ...result.items]));
      setPage(next);
      setState({ loading: false, more: result.hasNextPage });
    } catch (problem) {
      setState({ loading: false, more: false, error: (problem as Error).message });
    }
  }, []);
  useEffect(() => { void load(1); }, [load]);

  const deals = findDeals(articles, 500);
  return (
    <Page bar={<BackBar />}>
      <List
        data={deals} keyExtractor={(deal) => String(deal.article.id)} renderItem={({ item }) => <DealRow deal={item} />}
        ListHeaderComponent={<View style={{ paddingHorizontal: GUTTER, paddingBottom: 16, gap: 8 }}><T v="title" accessibilityRole="header">Who raised</T><T c="muted">Funding rounds reported by TFN, newest first. Tap one for the full story.</T></View>}
        ListEmptyComponent={state.loading ? <FeedSkeleton lead={false} /> : state.error ? <Notice icon="cloud-offline-outline" title="Deals didn’t load" body={state.error} action="Try again" onAction={() => void load(1)} /> : <Notice icon="cash-outline" title="No deals yet" body="Funding rounds will be listed here as TFN reports them." />}
        ListFooterComponent={state.loading && deals.length ? <ActivityIndicator color={colors.amber} style={{ padding: 32 }} /> : <View style={{ height: 40 }} />}
        onEndReached={() => { if (!state.loading && state.more) void load(page + 1); }} onEndReachedThreshold={1}
      />
    </Page>
  );
}
