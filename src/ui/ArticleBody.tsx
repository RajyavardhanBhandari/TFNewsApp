import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { blockText, parseBlocks, type Block, type Inline } from '../content/blocks';
import { openLink } from '../lib/links';
import { fonts, GUTTER, SIZE, useColors } from '../theme';
import { usePreferences } from '../user/preferences';
import { Icon, Press, T } from './core';

type Hold = { kept?: Set<string>; onHold?: (text: string) => void };

type BodyProps = {
  html: string; title?: string; kept?: Set<string>;
  /** A paragraph was pressed and held. */
  onHold?: (text: string) => void;
  /** Where each main heading sits, so a long guide can jump to it. */
  onHeading?: (title: string, y: number) => void;
};

export const ArticleBody = memo(function ArticleBody({ html, title, kept, onHold, onHeading }: BodyProps) {
  const { textScale } = usePreferences();
  const blocks = useMemo(() => {
    const parsed = parseBlocks(html);
    // Some posts repeat their headline as the first line of the body.
    const first = parsed[0];
    const repeats = first?.kind === 'heading' && title && blockText(first.inlines).toLowerCase() === title.toLowerCase();
    return repeats ? parsed.slice(1) : parsed;
  }, [html, title]);
  return <View>{blocks.map((block, index) => (
    <View key={index} onLayout={block.kind === 'heading' && block.level === 2 && onHeading ? (event) => onHeading(blockText(block.inlines), event.nativeEvent.layout.y) : undefined}>
      <BlockView block={block} scale={textScale} kept={kept} onHold={onHold} />
    </View>
  ))}</View>;
});

function Inlines({ inlines, serif = true }: { inlines: Inline[]; serif?: boolean }) {
  const colors = useColors();
  const router = useRouter();
  return inlines.map((inline, index) => (
    <Text
      key={index}
      accessibilityRole={inline.href ? 'link' : undefined}
      onPress={inline.href ? () => void openLink(router, inline.href!) : undefined}
      style={[
        inline.bold && { fontFamily: serif ? fonts.serifBold : fonts.bold },
        inline.italic && serif && { fontFamily: fonts.serifItalic },
        inline.href ? { textDecorationLine: 'underline', textDecorationColor: colors.amber } : null,
      ]}
    >{inline.text}</Text>
  ));
}

function BlockView({ block, scale, kept, onHold }: { block: Block; scale: number } & Hold) {
  const colors = useColors();
  const reading = { fontFamily: fonts.serif, fontSize: SIZE.body * scale, lineHeight: 28 * scale };
  switch (block.kind) {
    case 'paragraph': {
      const text = blockText(block.inlines);
      const copy = (
        <T selectable={!onHold} style={[reading, styles.block]}>
          <Text style={kept?.has(text) ? { backgroundColor: colors.highlight } : undefined}><Inlines inlines={block.inlines} /></Text>
        </T>
      );
      return onHold ? <Pressable accessibilityHint="Press and hold to keep or copy this paragraph" onLongPress={() => onHold(text)}>{copy}</Pressable> : copy;
    }
    case 'quote':
      return (
        <View style={[styles.quote, { borderLeftColor: colors.amber }]}>
          <T style={{ fontFamily: fonts.serifItalic, fontSize: SIZE.lead * scale, lineHeight: 32 * scale }}><Inlines inlines={block.inlines} /></T>
        </View>
      );
    case 'heading': {
      const size = (block.level === 2 ? SIZE.lead : SIZE.body) * scale;
      return <T accessibilityRole="header" style={[styles.heading, { fontFamily: fonts.bold, fontSize: size, lineHeight: (block.level === 2 ? 28 : 24) * scale, letterSpacing: -0.3 }]}><Inlines inlines={block.inlines} serif={false} /></T>;
    }
    case 'list': {
      let number = block.start - 1;
      return (
        <View style={[styles.block, { gap: 8 }]}>
          {block.items.map((item, index) => {
            if (item.depth === 0) number += 1;
            return (
              <View key={index} style={{ flexDirection: 'row', paddingLeft: item.depth * 20 }}>
                {block.ordered && item.depth === 0
                  ? <T style={[reading, { minWidth: 32 * scale }]}>{number}.</T>
                  : <View style={{ width: 24, height: 32 * scale, justifyContent: 'center' }}><View style={[styles.bullet, { backgroundColor: colors.amber }]} /></View>}
                <T selectable style={[reading, { flex: 1 }]}><Inlines inlines={item.inlines} /></T>
              </View>
            );
          })}
        </View>
      );
    }
    case 'image':
      return <BodyImage block={block} />;
    case 'table':
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER }} style={{ marginBottom: 24 }}>
          <View style={{ borderTopWidth: 1, borderColor: colors.line }}>
            {block.rows.map((row, index) => (
              <View key={index} style={[styles.tableRow, { borderColor: colors.line }]}>
                {row.cells.map((cell, position) => (
                  <T key={position} v="small" style={[styles.cell, { width: row.cells.length > 2 ? 136 : 168 }, (row.header || index === 0) && { fontFamily: fonts.bold }]}><Inlines inlines={cell} serif={false} /></T>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    case 'embed':
      return <Embed block={block} />;
    case 'rule':
      return <View style={[styles.rule, { backgroundColor: colors.line }]} />;
  }
}

function BodyImage({ block }: { block: Extract<Block, { kind: 'image' }> }) {
  const colors = useColors();
  const [ratio, setRatio] = useState(block.ratio);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <View style={{ marginBottom: 24, gap: 8 }}>
      <Image
        source={{ uri: block.url }} accessibilityLabel={block.alt} contentFit="cover" transition={150}
        onLoad={({ source }) => { if (!ratio && source.width && source.height) setRatio(source.width / source.height); }}
        onError={() => setFailed(true)}
        style={{ width: '100%', aspectRatio: ratio ?? 16 / 9, backgroundColor: colors.surface }}
      />
      {block.caption ? <T v="small" c="muted" style={{ paddingHorizontal: GUTTER }}>{block.caption}</T> : null}
    </View>
  );
}

function Embed({ block }: { block: Extract<Block, { kind: 'embed' }> }) {
  const colors = useColors();
  const router = useRouter();
  return (
    <Press accessibilityRole="link" accessibilityLabel={`Open on ${block.provider}`} onPress={() => void openLink(router, block.url)} style={[styles.embed, { backgroundColor: colors.surface }]}>
      {block.thumbnail ? <Image source={{ uri: block.thumbnail }} contentFit="cover" style={{ width: '100%', aspectRatio: 16 / 9 }} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16 }}>
        <Icon name={block.thumbnail ? 'play-circle' : 'open-outline'} size={24} />
        <T v="label">{block.thumbnail ? 'Watch on' : 'Open on'} {block.provider}</T>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  block: { paddingHorizontal: GUTTER, marginBottom: 24 },
  heading: { paddingHorizontal: GUTTER, marginTop: 16, marginBottom: 16 },
  quote: { marginHorizontal: GUTTER, paddingLeft: 16, borderLeftWidth: 3, marginBottom: 24, marginTop: 4 },
  bullet: { width: 8, height: 8, borderRadius: 4 },
  tableRow: { flexDirection: 'row', borderBottomWidth: 1 },
  cell: { paddingVertical: 8, paddingRight: 16 },
  embed: { marginHorizontal: GUTTER, borderRadius: 16, overflow: 'hidden', marginBottom: 24 },
  rule: { height: 1, marginHorizontal: GUTTER, marginVertical: 16, marginBottom: 32 },
});
