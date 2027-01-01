// This file must not import anything: the notification service runs a copy of it (see scripts/sync-edge.mjs).
type Story = { title: string };

export type Deal<A extends Story = Story> = { article: A; company: string; amount: string; round?: string };

const AMOUNT = /(₹|Rs\.?|INR|US\$|\$|€|£)\s?(\d[\d,]*(?:\.\d+)?)\s?(crores?|cr|lakhs?|million|mn|billion|bn|m|b|k)\b/i;
const ROUND = /\b(pre-?seed|seed|pre-?series\s[a-h]|series\s[a-h]\d?|bridge|angel|debt|venture debt|ipo|growth)\b(?:\s(?:round|funding))?/i;
const VERB = /\b(raises?|raised|secures?|secured|bags?|bagged|closes?|closed|lands?|nets?|gets|mops up|picks up|receives?)\b/i;
/** Guides and roundups mention money too. They are not deals. */
const NOT_A_DEAL = /\b(up to|how to|what|why|guide|top \d+|best|scheme|grant|vs|revenue|loss|profit|valuation of)\b/i;

const UNITS: Record<string, string> = {
  crore: 'Cr', crores: 'Cr', cr: 'Cr', lakh: 'L', lakhs: 'L', million: 'Mn', mn: 'Mn', m: 'Mn', billion: 'Bn', bn: 'Bn', b: 'Bn', k: 'K',
};

/** Reads a funding deal out of a headline such as "ZFunds Funding: ₹50 Crore Series A Led by Elevation Capital". */
export function parseDeal<A extends Story>(article: A): Deal<A> | null {
  const { title } = article;
  const amount = AMOUNT.exec(title);
  if (!amount || NOT_A_DEAL.test(title)) return null;
  const label = /^(.{2,40}?)\s(?:funding|fundraise)(?=\s*[:–—-])/i.exec(title);
  const verb = VERB.exec(title);
  if (!label && !verb) return null;
  const company = (label?.[1] ?? title.slice(0, verb!.index))
    .replace(/^.*\b(?:startup|platform|firm|company|brand|maker)\s+(?=[A-Z0-9])/, '')
    .replace(/[\s,:–—-]+$/, '')
    .trim();
  if (!company || company.length > 40) return null;
  const symbol = /^(rs|inr)/i.test(amount[1]) ? '₹' : amount[1].replace(/us\$/i, '$');
  const round = ROUND.exec(title)?.[1];
  return {
    article,
    company,
    amount: `${symbol}${amount[2]} ${UNITS[amount[3].toLowerCase()] ?? amount[3]}`.replace(/ K$/, 'K'),
    round: round ? round.toLowerCase().replace(/\bipo\b/, 'IPO').replace(/^\w/, (c) => c.toUpperCase()).replace(/(series )([a-h])/i, (_, s, l) => `${s}${l.toUpperCase()}`) : undefined,
  };
}

/** A rough size, for telling a very large round from the rest. Uses 85 rupees to a dollar. */
export function inCrore(amount: string): number {
  const [, symbol, digits, unit] = /^(\D+)([\d.,]+) ?(\w+)$/.exec(amount) ?? [];
  if (!digits) return 0;
  const value = Number(digits.replace(/,/g, ''));
  const units: Record<string, number> = { K: 1e3, L: 1e5, Mn: 1e6, Cr: 1e7, Bn: 1e9 };
  const rate = symbol.includes('₹') ? 1 : 85;
  return (value * (units[unit] ?? 1) * rate) / 1e7;
}

export function findDeals<A extends Story>(articles: A[], limit = 12): Deal<A>[] {
  const seen = new Set<string>();
  const deals: Deal<A>[] = [];
  for (const article of articles) {
    const deal = parseDeal(article);
    const key = deal?.company.toLowerCase();
    if (!deal || !key || seen.has(key)) continue;
    seen.add(key);
    deals.push(deal);
    if (deals.length === limit) break;
  }
  return deals;
}
