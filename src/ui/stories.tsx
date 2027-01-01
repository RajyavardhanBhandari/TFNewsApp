import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { timeAgo } from '../content/text';
import type { Deal as DealOf } from '../content/deals';
import type { Article, Image as ArticleImage } from '../content/types';
import type { Reason } from '../intelligence/engine';
import { topicsOf } from '../intelligence/topics';
import { fonts, GUTTER, SIZE, useColors } from '../theme';
import { Icon, Press, SignalLine, T } from './core';
import { Glass, useCard } from './light';
import { openStoryMenu } from './overlay';

export function useOpenStory() {
  const router = useRouter();
  return (article: Article) => router.push({ pathname: '/article/[id]', params: { id: String(article.id) } });
}

export function Photo({ image, ratio, radius = 8, width = '100%', fill }: { image?: ArticleImage; ratio: number; fill?: boolean; radius?: number; width?: number | `${number}%`}) {
  const colors = useColors();
  const [broken, setBroken] = useState<string>();
  const small = image && (typeof width === 'number' && width <= 100 ? image.thumbUrl : image.cardUrl);
  const uri = image && (small === broken ? image.url : small);
  return (
    <View style={{ width, ...(fill ? { flex: 1 } : { aspectRatio: ratio }), borderRadius: radius, overflow: 'hidden', backgroundColor: colors.placeholder, alignItems: 'center', justifyContent: 'center' }}>
      {image
        ? <Image source={{ uri }} onError={() => setBroken(small)} accessibilityLabel={image.alt} contentFit="cover" transition={150} cachePolicy="memory-disk" style={StyleSheet.absoluteFill} />
        : <T c="muted" style={{ fontFamily: fonts.mark }}>TFN</T>}
    </View>
  );
}

export function StoryMeta({ article }: { article: Article }) {
  const topic = topicsOf(article)[0]?.label ?? article.categories[0]?.name;
  return (
    <View style={styles.meta}>
      {topic ? <T v="meta" numberOfLines={1} style={{ flexShrink: 1 }}>{topic}</T> : null}
      <T v="meta" c="muted" numberOfLines={1}>{timeAgo(article.publishedAt)}</T>
    </View>
  );
}

type StoryProps = { article: Article; reason?: Reason; onHide?: () => void; read?: boolean };

function Footer({ article, reason, onHide }: StoryProps) {
  return (
    <View style={styles.footer}>
      <View style={{ flex: 1, gap: 2 }}>
        <StoryMeta article={article} />
        {reason ? <T v="meta" c="muted" numberOfLines={1} style={{ fontFamily: fonts.regular }}>{reason.text}</T> : null}
      </View>
      <Press accessibilityLabel={`Options for ${article.title}`} hitSlop={10} onPress={() => openStoryMenu(article, reason, onHide)} style={styles.more}>
        <Icon name="ellipsis-horizontal" size={19} c="muted" />
      </Press>
    </View>
  );
}

/** The one big story on a screen: its headline sits on glass, floating over the photo. */
export function LeadStory(props: StoryProps) {
  const open = useOpenStory();
  const { article } = props;
  return (
    <View style={styles.lead}>
      <Press accessibilityRole="link" accessibilityLabel={article.title} onPress={() => open(article)} onLongPress={() => openStoryMenu(article, props.reason, props.onHide)}>
        <Photo image={article.image} ratio={16 / 9} radius={24} />
      </Press>
      <Glass floating radius={24} style={styles.leadPane}>
        <Press importantForAccessibility="no-hide-descendants" onPress={() => open(article)} style={{ gap: 8 }}>
          <T v="lead" numberOfLines={4}>{article.title}</T>
        </Press>
        <Footer {...props} />
      </Glass>
    </View>
  );
}

export function StoryRow(props: StoryProps) {
  const open = useOpenStory();
  const colors = useColors();
  const { article, read } = props;
  return (
    <View style={[styles.storyRow, { borderTopColor: colors.line }]}>
      <View style={styles.storyCopy}>
        <Press accessibilityRole="link" accessibilityLabel={article.title} onPress={() => open(article)} onLongPress={() => openStoryMenu(article, props.reason, props.onHide)}>
          <T v="headline" c={read ? 'muted' : 'text'} numberOfLines={4}>{article.title}</T>
        </Press>
        <Footer {...props} />
      </View>
      {article.image ? <Press accessible={false} tabIndex={-1} onPress={() => open(article)}><Photo image={article.image} ratio={1} width={96} radius={16} /></Press> : null}
    </View>
  );
}

/** Funding as a tape: who raised, how much, which round. Read from TFN headlines. */
type Deal = DealOf<Article>;

export function DealStrip({ deals }: { deals: Deal[] }) {
  const colors = useColors();
  const open = useOpenStory();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER }}>
      {deals.map((deal, index) => (
        <Press key={deal.article.id} accessibilityRole="link" accessibilityLabel={`${deal.company}, ${deal.amount} ${deal.round ?? ''}`} onPress={() => open(deal.article)}
          style={[styles.deal, index > 0 && { borderLeftWidth: 1, borderLeftColor: colors.line, paddingLeft: 16 }]}>
          <T v="label" numberOfLines={1}>{deal.company}</T>
          <T c="money" style={styles.amount}>{deal.amount}</T>
          <T v="meta" c="muted" numberOfLines={1}>{deal.round ?? timeAgo(deal.article.publishedAt)}</T>
        </Press>
      ))}
    </ScrollView>
  );
}

export function DealRow({ deal }: { deal: Deal }) {
  const colors = useColors();
  const open = useOpenStory();
  return (
    <Press accessibilityRole="link" accessibilityLabel={deal.article.title} onPress={() => open(deal.article)} style={[styles.dealRow, { borderTopColor: colors.line }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <T v="headline" numberOfLines={1}>{deal.company}</T>
        <T v="meta" c="muted">{[deal.round, timeAgo(deal.article.publishedAt)].filter(Boolean).join(', ')}</T>
      </View>
      <T c="money" style={styles.amount}>{deal.amount}</T>
    </Press>
  );
}

export function ContinueCard({ article, depth }: { article: Article; depth: number }) {
  const card = useCard();
  const open = useOpenStory();
  const percent = Math.round(depth * 100);
  return (
    <Press accessibilityRole="link" accessibilityLabel={`Continue reading ${article.title}, ${percent} percent read`} onPress={() => open(article)} style={[card, styles.continue]}>
      <Photo image={article.image} ratio={1} width={64} />
      <View style={{ flex: 1, gap: 8 }}>
        <T v="meta" c="muted">Continue reading</T>
        <T v="label" numberOfLines={2}>{article.title}</T>
        <SignalLine progress={depth} height={2.5} />
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  more: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  lead: { paddingHorizontal: GUTTER, paddingTop: 16, paddingBottom: 24 },
  leadPane: { marginHorizontal: 8, marginTop: -72, padding: 16, gap: 8 },
  storyRow: { marginHorizontal: GUTTER, paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 16 },
  storyCopy: { flex: 1, minHeight: 96, justifyContent: 'space-between', gap: 8 },
  deal: { width: 144, paddingRight: 16, gap: 4 },
  amount: { fontFamily: fonts.heavy, fontSize: SIZE.lead, lineHeight: 28, letterSpacing: -0.4 },
  dealRow: { marginHorizontal: GUTTER, paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 16 },
  continue: { marginHorizontal: GUTTER, marginBottom: 24, padding: 16, flexDirection: 'row', gap: 16, alignItems: 'center' },
});
