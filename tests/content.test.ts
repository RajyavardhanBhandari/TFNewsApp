import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseBlocks } from '../src/content/blocks';
import { parseDeal } from '../src/content/deals';
import { imageFrom, tagSlugs } from '../src/content/light';
import { mergeSections } from '../src/intelligence/sections';
import { briefFrom, cleanExcerpt, plainText, timeAgo } from '../src/content/text';
import { NOW, story } from './fixtures';

const deal = (title: string) => {
  const result = parseDeal(story(title, 'Funding'));
  return result && [result.company, result.amount, result.round];
};

test('reads deals out of real TFN headlines', () => {
  assert.deepEqual(deal('ZFunds Funding: ₹50 Crore Series A Led by Elevation Capital'), ['ZFunds', '₹50 Cr', 'Series A']);
  assert.deepEqual(deal('Dvar AI Funding: Raises $6 Mn Led by General Catalyst'), ['Dvar AI', '$6 Mn', undefined]);
  assert.deepEqual(deal('Fintech startup Acme raises Rs 12.5 crore in pre-seed round'), ['Acme', '₹12.5 Cr', 'Pre-seed']);
});

test('does not invent deals', () => {
  assert.equal(deal('iDEX Defence Startup Funding: Get Up to ₹1.5 Crore'), null);
  assert.equal(deal('India vs US Startup Funding Ecosystem: The Real Comparison Nobody Gives You'), null);
  assert.equal(deal('Acme revenue closes at ₹90 crore'), null);
});

test('cleans WordPress text', () => {
  assert.equal(plainText('What&#8217;s Next &amp; <em>why</em>&nbsp;now'), 'What’s Next & why now');
  assert.equal(cleanExcerpt('<p>The city is changing [&hellip;]</p>'), 'The city is changing…');
});

test('briefs keep whole sentences and decimals', () => {
  const body = '<p>Acme raised $6.5 Mn on Monday from two funds. It will hire 40 people this year in Pune.</p><p>The round took nine weeks to close, the founders said in a call.</p>';
  assert.equal(briefFrom(body, '', 18), 'Acme raised $6.5 Mn on Monday from two funds. It will hire 40 people this year in Pune.');
  assert.equal(briefFrom('', 'Only an excerpt here.'), 'Only an excerpt here.');
});

test('relative time', () => {
  assert.equal(timeAgo(new Date(NOW - 30_000 * 10).toISOString(), NOW), '5m ago');
  assert.equal(timeAgo('nonsense', NOW), '');
});

test('article HTML becomes native blocks, without scripts or share widgets', () => {
  const blocks = parseBlocks(`
    <p>Acme <strong>raised</strong> <a href="https://a.test/x">₹50&nbsp;crore</a> &amp; grew.</p>
    <script>alert(1)</script><div class="sharedaddy"><p>Share this</p></div>
    <h2>Why it matters</h2>
    <ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul>
    <figure class="wp-block-image"><img src="https://a.test/i.jpg" width="1200" height="600" alt="Team"/><figcaption>The team</figcaption></figure>
    <blockquote><p>We kept going.</p></blockquote>
    <figure class="wp-block-embed"><iframe src="https://www.youtube.com/embed/abcdef12345?feature=oembed"></iframe></figure>
    <table><tr><th>Year</th><th>Raised</th></tr><tr><td>2025</td><td>$4 Mn</td></tr></table>
    <p><a href="javascript:alert(1)">bad link</a></p><p>&nbsp;</p>`);
  assert.deepEqual(blocks.map((block) => block.kind), ['paragraph', 'heading', 'list', 'image', 'quote', 'embed', 'table', 'paragraph']);
  assert.deepEqual((blocks[0] as { inlines: unknown }).inlines, [
    { text: 'Acme ' }, { text: 'raised', bold: true }, { text: ' ' }, { text: '₹50 crore', href: 'https://a.test/x' }, { text: ' & grew.' },
  ]);
  assert.deepEqual((blocks[2] as { items: { depth: number }[] }).items.map((item) => item.depth), [0, 0, 1]);
  assert.equal((blocks[3] as { caption?: string }).caption, 'The team');
  assert.deepEqual((blocks[7] as { inlines: unknown }).inlines, [{ text: 'bad link' }]);
});

test('light lists give small photos, safe addresses and tags', () => {
  const image = imageFrom({ url: 'https://x.test/a-₹50-1024x576.png', width: 1024, height: 576 });
  assert.equal(image?.thumbUrl, 'https://x.test/a-%E2%82%B950-300x200.png');
  assert.equal(image?.cardUrl, 'https://x.test/a-%E2%82%B950-768x432.png');
  assert.deepEqual(tagSlugs(['post', 'category-funding', 'tag-elevation-capital']), ['elevation-capital']);
});

test('sections about one subject are merged and placement sections are left out', () => {
  const list = [['Just In', 'just-in'], ['Funding News', 'funding-news'], ['Funding', 'funding']].map(([name, slug], index) => ({ id: index + 1, name, slug }));
  assert.deepEqual(mergeSections(list), [{ key: 'funding', label: 'Funding', ids: '2,3' }]);
});
