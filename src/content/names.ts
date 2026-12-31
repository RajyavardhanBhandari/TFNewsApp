import { canonical, isNoise, THEMES, topicKey } from '../intelligence/topics';
import { parseDeal } from './deals';
import { plainText } from './text';
import type { Article } from './types';

const GENERIC = /\b(funding|funds?|startups?|series|seed|ipo|news|business|economy|guide|rounds?|revenue|market|markets|industry|sector|scheme|schemes|technology|tech|platform|brands?|india|indian|bengaluru|mumbai|delhi|gurugram|hyderabad|pune|chennai|sebi|rbi|ai|b2b|b2c|d2c|nbfc|saas|upi|vc|drhp|global)\b/i;
const themes = new Set(THEMES.map((theme) => theme.key));
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Companies, investors and people in a story. TFN tags stories with their names, mixed in with subjects.
 * A tag counts as a name when the story always writes it with capitals. The company that raised comes first.
 */
export function namesIn(article: Article, limit = 5): string[] {
  const body = plainText(article.html.replace(/<h\d[\s\S]*?<\/h\d>/gi, ' '));
  const company = parseDeal(article)?.company;
  const found = new Map<string, { name: string; at: number }>();
  if (company) found.set(topicKey(company), { name: company, at: -1 });
  for (const tag of article.tags) {
    const words = tag.slug.split('-').filter((word) => !/^\d+$/.test(word));
    const plain = words.join(' ');
    if (!plain || isNoise(tag.slug) || GENERIC.test(plain) || themes.has(canonical(topicKey(tag.slug)))) continue;
    const written = body.match(new RegExp(`(?<![\\p{L}\\p{N}])${words.map(escape).join('[\\s.&-]+')}(?![\\p{L}\\p{N}])`, 'giu'));
    if (!written?.length || !written.every((text) => /^\p{Lu}/u.test(text) && text.split(/[\s-]+/).every((word) => !/^\p{Ll}/u.test(word)))) continue;
    const key = topicKey(written[0]);
    if (!found.has(key)) found.set(key, { name: written[0], at: body.indexOf(written[0]) });
  }
  return [...found.values()].sort((a, b) => a.at - b.at).slice(0, limit).map((item) => item.name);
}
