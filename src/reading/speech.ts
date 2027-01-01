import { parseBlocks } from '../content/blocks';

/** The story as sentences to say. Tables, photos and embeds are left out. */
export function spokenText(html: string): string[] {
  const text = (inlines: { text: string }[]) => inlines.map((item) => item.text).join('').replace(/\s+/g, ' ').trim();
  return parseBlocks(html).flatMap((block) => {
    if (block.kind === 'paragraph' || block.kind === 'quote' || block.kind === 'heading') return [text(block.inlines)];
    if (block.kind === 'list') return block.items.map((item) => text(item.inlines));
    return [];
  }).filter(Boolean).map((line) => say(/[.!?:]$/.test(line) ? line : `${line}.`));
}

/** Money the way people say it. */
export const say = (text: string) => text
  .replace(/(?:₹|Rs\.?|INR)\s?([\d,.]*\d)(\s?(?:crores?|cr|lakhs?|million|mn|billion|bn)\b)?/gi, '$1$2 rupees')
  .replace(/(?:US)?\$\s?([\d,.]*\d)(\s?(?:million|mn|billion|bn|k|m|b)\b)?/gi, '$1$2 dollars')
  .replace(/(\d)\s?cr\b/gi, '$1 crore').replace(/(\d)\s?(?:mn|m)\b/gi, '$1 million').replace(/(\d)\s?(?:bn|b)\b/gi, '$1 billion').replace(/(\d)k\b/gi, '$1 thousand');
