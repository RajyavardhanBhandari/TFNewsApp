import { decodeHTML } from 'entities';

/** WordPress returns titles and excerpts as HTML with entities (&#8217;). Turn them into plain text. */
export function plainText(html = ''): string {
  return decodeHTML(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '))
    .replace(/[\u00a0\s]+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

export function cleanExcerpt(html = ''): string {
  return plainText(html).replace(/\s*(\[(…|\.\.\.)\]|Read more.*|Continue reading.*)$/i, '…').replace(/…+$/, '…');
}

export function wordCount(html: string): number {
  const text = plainText(html);
  return text ? text.split(' ').length : 0;
}

export function readingMinutes(html: string): number {
  return Math.max(1, Math.round(wordCount(html) / 220));
}

/** First sentences of the body, up to a word budget, without cutting a sentence in half. */
export function briefFrom(html: string, excerpt: string, maxWords = 62): string {
  const paragraphs = Array.from(html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi), (match) => plainText(match[1]))
    .filter((text) => text.split(' ').length > 7);
  const source = paragraphs.length ? paragraphs.join(' ') : excerpt;
  const sentences = source.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*(?:\s|$)/g) ?? [source];
  let brief = '';
  for (const sentence of sentences) {
    const next = `${brief} ${sentence.trim()}`.trim();
    if (brief && next.split(' ').length > maxWords) break;
    brief = next;
  }
  const words = brief.split(' ');
  return words.length > maxWords + 14 ? `${words.slice(0, maxWords).join(' ')}…` : brief;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const minutes = Math.max(0, Math.round((now - then) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', ...(days > 300 ? { year: 'numeric' as const } : null),
  });
}
