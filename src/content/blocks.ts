import { parseDocument } from 'htmlparser2';

/** Article HTML, reduced to the pieces the app knows how to draw. Anything executable is dropped. */
export type Inline = { text: string; bold?: boolean; italic?: boolean; href?: string };
export type Block =
  | { kind: 'paragraph' | 'quote'; inlines: Inline[] }
  | { kind: 'heading'; level: 2 | 3 | 4; inlines: Inline[] }
  | { kind: 'list'; ordered: boolean; start: number; items: { inlines: Inline[]; depth: number }[] }
  | { kind: 'image'; url: string; alt?: string; caption?: string; ratio?: number }
  | { kind: 'table'; rows: { header: boolean; cells: Inline[][] }[] }
  | { kind: 'embed'; url: string; provider: string; thumbnail?: string }
  | { kind: 'rule' };

type Node = { type: string; name?: string; data?: string; attribs?: Record<string, string>; children?: Node[] };

const SKIP = new Set(['script', 'style', 'noscript', 'form', 'button', 'input', 'svg', 'object', 'embed', 'template', 'select', 'textarea', 'nav']);
/** Site furniture that plugins add inside the post body. */
const FURNITURE = /\b(sharedaddy|jp-relatedposts|addtoany|social-share|ez-toc|lwptoc|toc_container|rank-math-toc|related-posts|wp-block-buttons|newsletter|adsbygoogle|code-block)\b/i;
const INLINE = new Set(['a', 'b', 'strong', 'i', 'em', 'span', 'u', 'small', 'sub', 'sup', 'mark', 'code', 'br', 'cite', 'abbr', 'time', 'font', 's', 'del', 'ins', 'label']);

export const blockText = (inlines: Inline[]) => inlines.map((item) => item.text).join('').trim();

export function parseBlocks(html: string): Block[] {
  const root = parseDocument(html) as unknown as Node;
  const blocks: Block[] = [];
  walk(root.children ?? [], blocks);
  return blocks;
}

function walk(nodes: Node[], blocks: Block[]) {
  let run: Inline[] = [];
  const flush = (kind: 'paragraph' | 'quote' = 'paragraph') => {
    const inlines = tidy(run);
    run = [];
    if (inlines.length) blocks.push({ kind, inlines });
  };
  for (const node of nodes) {
    if (node.type === 'text') { run.push({ text: node.data ?? '' }); continue; }
    const name = node.name;
    if (!name || SKIP.has(name) || FURNITURE.test(`${node.attribs?.class ?? ''} ${node.attribs?.id ?? ''}`)) continue;
    const children = node.children ?? [];
    if (INLINE.has(name) && !contains(node, ['img', 'iframe', 'p', 'div', 'figure'])) { collect([node], {}, run); continue; }
    flush();
    if (/^h[1-6]$/.test(name)) {
      const inlines = tidy(collect(children, {}, []));
      if (inlines.length) blocks.push({ kind: 'heading', level: Math.min(4, Math.max(2, Number(name[1]))) as 2 | 3 | 4, inlines });
    } else if (name === 'ul' || name === 'ol') {
      const items: { inlines: Inline[]; depth: number }[] = [];
      collectList(node, 0, items);
      if (items.length) blocks.push({ kind: 'list', ordered: name === 'ol', start: Number(node.attribs?.start) || 1, items });
    } else if (name === 'blockquote') {
      const inner: Block[] = [];
      walk(children, inner);
      inner.forEach((block) => blocks.push(block.kind === 'paragraph' ? { ...block, kind: 'quote' } : block));
    } else if (name === 'figure') {
      const before = blocks.length;
      const caption = find(node, 'figcaption');
      walk(children.filter((child) => child !== caption), blocks);
      const added = blocks[before];
      const text = caption ? plain(caption) : '';
      if (added?.kind === 'image' && text) added.caption = text;
    } else if (name === 'img') {
      const image = toImage(node);
      if (image) blocks.push(image);
    } else if (name === 'iframe') {
      const embed = toEmbed(node.attribs?.src ?? node.attribs?.['data-src'] ?? '');
      if (embed) blocks.push(embed);
    } else if (name === 'table') {
      const rows = findAll(node, 'tr').map((row) => {
        const cells = (row.children ?? []).filter((cell) => cell.name === 'td' || cell.name === 'th');
        return { header: cells.length > 0 && cells.every((cell) => cell.name === 'th'), cells: cells.map((cell) => tidy(collect(cell.children ?? [], {}, []))) };
      }).filter((row) => row.cells.length);
      if (rows.length) blocks.push({ kind: 'table', rows });
    } else if (name === 'hr') {
      blocks.push({ kind: 'rule' });
    } else {
      walk(children, blocks);
    }
  }
  flush();
}

function collect(nodes: Node[], style: Omit<Inline, 'text'>, into: Inline[]): Inline[] {
  for (const node of nodes) {
    if (node.type === 'text') { into.push({ ...style, text: node.data ?? '' }); continue; }
    if (!node.name || SKIP.has(node.name)) continue;
    if (node.name === 'br') { into.push({ ...style, text: '\n' }); continue; }
    const next = { ...style };
    if (node.name === 'b' || node.name === 'strong') next.bold = true;
    if (node.name === 'i' || node.name === 'em' || node.name === 'cite') next.italic = true;
    if (node.name === 'a') { const href = node.attribs?.href?.trim(); if (href && /^(https?:|mailto:|\/)/i.test(href)) next.href = href; }
    collect(node.children ?? [], next, into);
    if (node.name === 'p' || node.name === 'div') into.push({ text: ' ' });
  }
  return into;
}

function collectList(node: Node, depth: number, items: { inlines: Inline[]; depth: number }[]) {
  for (const item of node.children ?? []) {
    if (item.name !== 'li') continue;
    const isList = (child: Node) => child.name === 'ul' || child.name === 'ol';
    const inlines = tidy(collect((item.children ?? []).filter((child) => !isList(child)), {}, []));
    if (inlines.length) items.push({ inlines, depth });
    (item.children ?? []).filter(isList).forEach((child) => collectList(child, depth + 1, items));
  }
}

/** Collapse HTML whitespace across neighbouring runs, and trim both ends. */
function tidy(inlines: Inline[]): Inline[] {
  const result: Inline[] = [];
  let atSpace = true;
  for (const inline of inlines) {
    let text = inline.text === '\n' ? '\n' : inline.text.replace(/[\s\u00a0]+/g, ' ');
    if (atSpace && text !== '\n') text = text.replace(/^ /, '');
    if (!text) continue;
    if (text === '\n' && !result.length) continue;
    atSpace = /[ \n]$/.test(text);
    const last = result[result.length - 1];
    if (last && last.bold === inline.bold && last.italic === inline.italic && last.href === inline.href) last.text += text;
    else result.push({ ...inline, text });
  }
  while (result.length) {
    const last = result[result.length - 1];
    last.text = last.text.replace(/\s+$/, '');
    if (last.text) break;
    result.pop();
  }
  return result;
}

function contains(node: Node, names: string[]): boolean {
  return (node.children ?? []).some((child) => (child.name && names.includes(child.name)) || contains(child, names));
}
function findAll(node: Node, name: string): Node[] {
  return (node.children ?? []).flatMap((child) => (child.name === name ? [child] : findAll(child, name)));
}
const find = (node: Node, name: string): Node | undefined => findAll(node, name)[0];
const plain = (node: Node): string => tidy(collect(node.children ?? [], {}, [])).map((item) => item.text).join('');

function toImage(node: Node): Block | undefined {
  const { attribs = {} } = node;
  const url = [attribs['data-src'], attribs['data-lazy-src'], attribs.src].find((value) => value && /^https?:\/\//i.test(value));
  const width = Number(attribs.width);
  const height = Number(attribs.height);
  if (!url || (width > 0 && width < 40)) return undefined;
  return { kind: 'image', url, alt: attribs.alt || undefined, ratio: width > 0 && height > 0 ? width / height : undefined };
}

function toEmbed(src: string): Block | undefined {
  const url = src.startsWith('//') ? `https:${src}` : src;
  if (!/^https:\/\//i.test(url)) return undefined;
  const video = /(?:youtube(?:-nocookie)?\.com\/embed\/|youtu\.be\/)([\w-]{6,})/i.exec(url)?.[1];
  if (video) return { kind: 'embed', url: `https://www.youtube.com/watch?v=${video}`, provider: 'YouTube', thumbnail: `https://i.ytimg.com/vi/${video}/hqdefault.jpg` };
  if (/open\.spotify\.com\/embed/i.test(url)) return { kind: 'embed', url: url.replace('/embed', ''), provider: 'Spotify' };
  const host = /^https:\/\/(?:www\.)?([^/?#]+)/i.exec(url)?.[1];
  return host ? { kind: 'embed', url, provider: host } : undefined;
}
