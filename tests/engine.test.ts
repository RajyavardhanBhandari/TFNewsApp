import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentScore, emptyBrain, favouriteHour, learn, localDay, rank, readQuality, streak, topTopics, type Brain } from '../src/intelligence/engine';
import { topicsOf } from '../src/intelligence/topics';
import { NOW, story } from './fixtures';

const DAY = 86_400_000;
const readFully = (brain: Brain, article = story('Payments firm grows', 'Fintech'), at = NOW) =>
  learn(learn(brain, { type: 'open', article }, at), { type: 'read', article, ms: 120_000, depth: 1, expectedMs: 120_000 }, at);

test('topics merge spellings and ignore placement categories', () => {
  assert.equal(topicsOf(story('UPI hits a record', 'UPI'))[0].key, 'fintech');
  assert.deepEqual(topicsOf(story('Morning update', 'Featured')), []);
  assert.ok(!topicsOf(story('Paid to maintain', 'Travel')).some((t) => t.key === 'artificial_intelligence'));
  const weights = topicsOf(story('Dvar AI raises $6 Mn', 'Funding', 1, ['Healthtech']));
  assert.ok(Math.abs(weights.reduce((sum, t) => sum + t.weight, 0) - 1) < 1e-9);
});

test('time spent matters: a full read teaches more than a glance, and a bounce counts against', () => {
  const article = story('Payments firm grows', 'Fintech');
  const after = (ms: number, depth: number) =>
    currentScore(learn(emptyBrain(), { type: 'read', article, ms, depth, expectedMs: 120_000 }, NOW).topics.fintech, NOW);
  assert.ok(after(120_000, 1) > after(20_000, 0.3));
  assert.ok(after(20_000, 0.3) > 0);
  assert.ok(after(2_000, 0.1) < 0);
});

test('flicking to the bottom is not a read', () => {
  assert.ok(readQuality(3_000, 1, 120_000) < 0.15);
  assert.ok(readQuality(100_000, 1, 120_000) > 0.95);
});

test('the feed moves toward what someone reads', () => {
  const fintech = story('New lending rules', 'Fintech', 20);
  const travel = story('Hotels are back', 'Travel', 2);
  const input = { articles: [fintech, travel], interests: [], now: NOW };
  assert.equal(rank({ ...input, brain: emptyBrain() })[0].article, travel);
  const ranked = rank({ ...input, brain: readFully(readFully(emptyBrain())) });
  assert.equal(ranked[0].article, fintech);
  assert.equal(ranked[0].reason?.text, 'You read a lot of Fintech');
});

test('chosen interests work from the first visit', () => {
  const chosen = story('Skincare brand opens stores', 'D2C', 12);
  const ranked = rank({ articles: [story('Hotels are back', 'Travel', 10), chosen], brain: emptyBrain(), interests: ['d2c'], now: NOW });
  assert.equal(ranked[0].article, chosen);
  assert.equal(ranked[0].reason?.kind, 'interest');
});

test('"show less" hides the story and lowers the topic; "more" brings it back', () => {
  const article = story('Token prices jump', 'Crypto');
  const less = learn(emptyBrain(), { type: 'less', article }, NOW);
  assert.equal(rank({ articles: [article], brain: less, interests: [], now: NOW }).length, 0);
  assert.ok(currentScore(less.topics.crypto, NOW) < 0);
  assert.equal(rank({ articles: [article], brain: learn(less, { type: 'more', article }, NOW), interests: [], now: NOW }).length, 1);
});

test('interest fades by half in two weeks', () => {
  const brain = readFully(emptyBrain());
  const before = currentScore(brain.topics.fintech, NOW);
  assert.ok(Math.abs(currentScore(brain.topics.fintech, NOW + 14 * DAY) - before / 2) < 1e-9);
});

test('one favourite topic cannot take over the feed, and new subjects get a slot', () => {
  let brain = emptyBrain();
  for (let i = 0; i < 6; i += 1) brain = readFully(brain);
  const articles = [
    ...Array.from({ length: 10 }, (_, i) => story(`Lending story ${i}`, 'Fintech', i)),
    ...Array.from({ length: 6 }, (_, i) => story(`Hotel story ${i}`, 'Travel', i + 3)),
  ];
  const ranked = rank({ articles, brain, interests: [], now: NOW });
  assert.equal(ranked.length, 16);
  assert.equal(new Set(ranked.map((r) => r.article.id)).size, 16);
  assert.ok(ranked.slice(0, 8).some((r) => topicsOf(r.article)[0].key === 'travel'));
  assert.equal(ranked[5].reason?.kind, 'explore');
});

test('stories already opened or passed over drop down', () => {
  const [a, b] = [story('Story one', 'Travel', 4), story('Story two', 'Travel', 5)];
  let brain = emptyBrain();
  for (let i = 0; i < 3; i += 1) brain = learn(brain, { type: 'impression', article: a, ms: 1_000 }, NOW + i * 1_000);
  assert.equal(brain.seen[a.id].n, 1, 'one visit counts once');
  assert.equal(brain.topics.travel, undefined);
  for (let i = 1; i < 3; i += 1) brain = learn(brain, { type: 'impression', article: a, ms: 1_000 }, NOW + i * DAY);
  assert.ok(brain.topics.travel.score < 0);
  assert.equal(rank({ articles: [a, b], brain, interests: [], now: NOW })[0].article, b);
});

test('streak, daily totals and favourite hour', () => {
  let brain = emptyBrain();
  for (const back of [3, 2, 1]) for (let i = 0; i < 2; i += 1) brain = readFully(brain, undefined, NOW - back * DAY);
  assert.equal(streak(brain, NOW), 3);
  assert.equal(streak(brain, NOW + 2 * DAY), 0);
  assert.equal(brain.days[localDay(NOW - DAY)].stories, 2);
  assert.equal(favouriteHour(brain), new Date(NOW).getHours());
  assert.equal(favouriteHour(emptyBrain()), undefined);
  assert.equal(topTopics(brain, NOW)[0].key, 'fintech');
});
