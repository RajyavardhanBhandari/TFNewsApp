import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deal, emptyLog, markDone } from '../src/intelligence/deck';
import { emptyBrain, EXPLORE_EVERY, learn, type Brain } from '../src/intelligence/engine';
import { topicsOf } from '../src/intelligence/topics';
import { NOW, story } from './fixtures';

const DAY = 24;
const stories = [
  ...Array.from({ length: 8 }, (_, i) => story(`Lending note ${i}`, 'Fintech', i + 1)),
  ...Array.from({ length: 8 }, (_, i) => story(`Clinic note ${i}`, 'Healthtech', i + 1)),
  ...Array.from({ length: 30 }, (_, i) => story(`Old lending note ${i}`, 'Fintech', (10 + i) * DAY)),
  ...Array.from({ length: 6 }, (_, i) => story(`Old clinic note ${i}`, 'Healthtech', (10 + i) * DAY)),
];
const lead = (item: { article: (typeof stories)[number] }) => topicsOf(item.article)[0].key;

test('this week comes first, and a card that was dealt never comes back', () => {
  const input = { stories, brain: emptyBrain(), interests: [], now: NOW };
  let log = emptyLog();
  const seen: number[] = [];
  for (let cards = deal({ ...input, log }); cards.length; cards = deal({ ...input, log })) {
    seen.push(cards[0].article.id);
    log = markDone(log, cards[0].article.id, NOW);
  }
  assert.equal(new Set(seen).size, stories.length);
  assert.ok(seen.slice(0, 16).every((id) => stories.findIndex((item) => item.id === id) < 16));
});

test('answers change what comes next, but not the card already in view', () => {
  let brain: Brain = emptyBrain();
  for (const item of stories.slice(0, 3)) brain = learn(brain, { type: 'less', article: item }, NOW);
  for (const item of stories.slice(8, 11)) brain = learn(brain, { type: 'more', article: item }, NOW);
  const cards = deal({ stories, log: emptyLog(), brain, interests: [], now: NOW });
  assert.equal(lead(cards[0]), 'healthtech');
  const keep = cards.find((item) => lead(item) === 'fintech')!;
  const again = deal({ stories, log: emptyLog(), brain, interests: [], now: NOW, keep });
  assert.equal(again[0], keep);
  assert.equal(again.filter((item) => item.article === keep.article).length, 1);
});

test('test stories arrive on rhythm across short visits, and are labelled', () => {
  let log = emptyLog();
  const tests: number[] = [];
  for (let turn = 1; turn <= 12; turn += 1) {
    const [card] = deal({ stories, log, brain: emptyBrain(), interests: ['fintech'], now: NOW });
    if (card.reason?.kind === 'explore') { tests.push(turn); assert.match(card.reason.text, /Healthtech/); }
    log = markDone(log, card.article.id, NOW);
  }
  assert.deepEqual(tests, [EXPLORE_EVERY, EXPLORE_EVERY * 2]);
});

test('a subject turned down is left alone for a week, then tried once more', () => {
  const brain = learn(emptyBrain(), { type: 'less', article: stories[8], test: true }, NOW);
  const tested = (now: number) => deal({ stories, log: { done: {}, dealt: EXPLORE_EVERY - 1 }, brain, interests: ['fintech'], now })[0].reason;
  assert.notEqual(tested(NOW + 2 * DAY * 3_600_000)?.kind, 'explore');
  assert.equal(tested(NOW + 8 * DAY * 3_600_000)?.text, 'Another look at Healthtech?');
});

test('an answer about a test story counts for more', () => {
  const score = (probe: boolean) => learn(emptyBrain(), { type: 'more', article: stories[8], test: probe }, NOW).topics.healthtech.score;
  assert.ok(score(true) > score(false));
});
