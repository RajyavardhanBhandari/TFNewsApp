import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chooseFor, isQuiet, type Reader } from '../supabase/functions/news-notifier/choose';
import { NOW, story } from './fixtures';

const noon = NOW + 3 * 3_600_000;
const reader = (over: Partial<Reader> = {}): Reader => ({ id: 'r', follows: [], affinity: {}, limit: 3, bigOnly: false, muted: [], sentAt: [], opened: [], ...over });

test('the service uses the same topics and deal reader as the app', () => {
  for (const [app, edge] of [['src/intelligence/topics.ts', 'topics.ts'], ['src/content/deals.ts', 'deals.ts']]) {
    assert.equal(readFileSync(`supabase/functions/news-notifier/${edge}`, 'utf8'), readFileSync(app, 'utf8'), `${app} changed: run npm run sync:edge`);
  }
});

test('quiet from 10 pm to 8 am in India', () => {
  const at = (time: string) => isQuiet(new Date(`2026-12-31T${time}:00+05:30`).getTime());
  assert.deepEqual(['07:59', '08:00', '21:59', '22:00', '00:30'].map(at), [true, false, false, true, true]);
  const breaking = story('Big news', 'Breaking', 0);
  assert.equal(chooseFor(reader(), [breaking], new Date('2026-12-31T23:00:00+05:30').getTime()), null);
});

test('stays silent when nothing fits the reader', () => {
  assert.equal(chooseFor(reader(), [story('A policy note', 'Policy')], noon), null);
  assert.equal(chooseFor(reader({ follows: ['fintech'] }), [story('A policy note', 'Policy')], noon), null);
});

test('a followed deal names who raised and how much, and always shows the headline', () => {
  const deal = story('ZFunds Funding: ₹50 Crore Series A Led by Elevation Capital', 'Funding');
  const choice = chooseFor(reader({ follows: ['funding'] }), [story('Funding tips', 'Funding'), deal], noon);
  assert.equal(choice?.story.id, deal.id);
  assert.equal(choice?.category, 'funding');
  assert.match(choice!.title, /ZFunds/);
  assert.match(choice!.title, /₹50 Cr/);
  assert.equal(choice!.body, deal.title);
});

test('learned interest alone is enough, and disliked topics count against', () => {
  const chips = story('Inside a chip lab', 'Deeptech');
  assert.equal(chooseFor(reader({ affinity: { deeptech: 9, fintech: 2 } }), [chips], noon)?.category, 'personalized');
  assert.equal(chooseFor(reader({ affinity: { deeptech: -4, fintech: 2 } }), [chips], noon), null);
});

test('keeps the number a reader chose, and "only big news" means it', () => {
  const news = [story('UPI news', 'Fintech')];
  const fan = { follows: ['fintech', 'funding'] };
  assert.equal(chooseFor(reader({ ...fan, limit: 0 }), news, noon), null);
  assert.equal(chooseFor(reader({ ...fan, limit: 1, sentAt: [noon - 5 * 3_600_000] }), news, noon), null);
  assert.equal(chooseFor(reader({ ...fan, bigOnly: true }), [...news, story('Acme raises $4 Mn', 'Funding')], noon), null);
  assert.equal(chooseFor(reader({ bigOnly: true }), [story('Acme raises $40 Mn', 'Funding')], noon)?.category, 'funding');
});

test('respects switches, stories already opened, caps and spacing', () => {
  const news = story('UPI news', 'Fintech');
  const fan = { follows: ['fintech'] };
  assert.ok(chooseFor(reader(fan), [news], noon));
  assert.equal(chooseFor(reader({ ...fan, muted: ['radar'] }), [news], noon), null);
  assert.equal(chooseFor(reader({ ...fan, opened: [news.id] }), [news], noon), null);
  assert.equal(chooseFor(reader({ ...fan, sentAt: [noon - 3_600_000] }), [news], noon), null);
  const spread = [4, 8, 12].map((hours) => noon - hours * 3_600_000);
  assert.equal(chooseFor(reader({ ...fan, sentAt: spread }), [news], noon), null);
  const breaking = story('Big news', 'Breaking');
  assert.equal(chooseFor(reader({ sentAt: [noon - 60_000] }), [breaking], noon)?.category, 'breaking');
});
