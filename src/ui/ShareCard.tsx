import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useRef } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, Rect, Text } from 'react-native-svg';
import { parseDeal } from '../content/deals';
import type { Article } from '../content/types';
import { SITE_HOST } from '../config';
import { track } from '../intelligence/store';
import { fonts } from '../theme';
import { Button } from './core';
import { showToast } from './overlay';

const WIDE = 320;
const TALL = 400;
// The picture always looks the same, whatever theme the phone uses.
const INK = '#0C1A2E';
const AMBER = '#E4A245';

function wrap(text: string, letters: number, most: number): string[] {
  const lines: string[] = [''];
  for (const word of text.split(' ')) {
    const last = lines.length - 1;
    if (lines[last] && `${lines[last]} ${word}`.length > letters) lines.push(word);
    else lines[last] = `${lines[last]} ${word}`.trim();
  }
  return lines.length > most ? [...lines.slice(0, most - 1), `${lines[most - 1]}…`] : lines;
}

/** A picture of the story for WhatsApp and LinkedIn: for a deal, who raised and how much. */
export function ShareCard({ article, onDone }: { article: Article; onDone: () => void }) {
  const picture = useRef<Svg>(null);
  const deal = parseDeal(article);
  const title = wrap(article.title, deal ? 36 : 22, deal ? 4 : 7);
  const company = deal ? wrap(deal.company, 18, 2) : [];

  const share = () => {
    picture.current?.toDataURL((base64) => {
      void send(base64.replace(/^data:image\/png;base64,/, ''), article).then((shared) => {
        if (shared) track({ type: 'share', article });
        onDone();
      }).catch(() => showToast('The picture could not be made. Share the link instead.'));
    }, { width: WIDE * 3, height: TALL * 3 });
  };

  return (
    <View style={{ gap: 16, alignItems: 'center' }}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Picture to share: ${article.title}`} style={{ borderRadius: 16, overflow: 'hidden' }}>
        <Svg ref={picture} width={WIDE} height={TALL} viewBox={`0 0 ${WIDE} ${TALL}`}>
          <Rect width={WIDE} height={TALL} fill={INK} />
          <Text x={24} y={56} fill="#FFFFFF" fontFamily={fonts.mark} fontWeight="800" fontSize={32}>TFN</Text>
          <Rect x={24} y={64} width={40} height={3} rx={1.5} fill={AMBER} />
          <Circle cx={68} cy={65.5} r={4} fill={AMBER} />
          {deal ? (
            <>
              {company.map((line, index) => <Text key={line} x={24} y={136 + index * 28} fill="#FFFFFF" fontFamily={fonts.bold} fontWeight="700" fontSize={22}>{line}</Text>)}
              <Text x={24} y={156 + company.length * 28} fill="#FFFFFF" fontFamily={fonts.heavy} fontWeight="800" fontSize={32}>{`raised ${deal.amount}`}</Text>
              {deal.round ? <Text x={24} y={188 + company.length * 28} fill={AMBER} fontFamily={fonts.bold} fontWeight="700" fontSize={17}>{deal.round}</Text> : null}
              {title.map((line, index) => <Text key={line} x={24} y={280 + index * 20} fill="#B8C2D0" fontFamily={fonts.regular} fontSize={13}>{line}</Text>)}
            </>
          ) : title.map((line, index) => <Text key={line} x={24} y={128 + index * 32} fill="#FFFFFF" fontFamily={fonts.bold} fontWeight="700" fontSize={22}>{line}</Text>)}
          <Text x={24} y={376} fill={AMBER} fontFamily={fonts.bold} fontWeight="700" fontSize={13}>{SITE_HOST}</Text>
        </Svg>
      </View>
      <Button icon="share-outline" label="Share picture" onPress={share} style={{ alignSelf: 'stretch' }} />
    </View>
  );
}

async function send(base64: string, article: Article): Promise<boolean> {
  const name = `tfn-${article.id}.png`;
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${base64}`;
    link.download = name;
    link.click();
    showToast('Picture saved');
    return true;
  }
  const file = new File(Paths.cache, name);
  file.write(base64, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: article.title });
  return true;
}
