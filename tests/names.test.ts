import assert from 'node:assert/strict';
import { test } from 'node:test';
import { namesIn } from '../src/content/names';
import { emptyBrain, learn, rank } from '../src/intelligence/engine';
import { mentions, nameKey, topicLabel } from '../src/intelligence/topics';
import { say, spokenText } from '../src/reading/speech';
import { chooseFor } from '../supabase/functions/news-notifier/choose';
import { NOW, story } from './fixtures';

const deal = {
  ...story('KleeNest Raises $2.4 Million in Seed Funding Led by Sharrp Ventures', 'Funding', 5, ['Kleenest', 'Jatin Mahendru', 'Cleaning products', 'Seed funding', 'Sharrp Ventures']),
  html: '<p>KleeNest makes cleaning products. Sharrp Ventures led the round, and Jatin Mahendru will hire.</p>',
};

test('names are the company, investors and people, not subjects', () => {
  assert.deepEqual(namesIn(deal), ['KleeNest', 'Sharrp Ventures', 'Jatin Mahendru']);
});

test('a followed name lifts its stories in the feed and in notifications', () => {
  const key = nameKey('Sharrp Ventures');
  assert.ok(mentions(deal, key) && !mentions(story('Sharrpen your pitch', 'Funding'), key));
  assert.equal(topicLabel(key), 'Sharrp Ventures');
  const other = story('Payments firm grows', 'Fintech', 1);
  let brain = emptyBrain();
  for (let i = 0; i < 3; i += 1) brain = learn(brain, { type: 'more', article: story('UPI', 'Fintech') }, NOW);
  const [first] = rank({ articles: [other, deal], brain, interests: [key], now: NOW });
  assert.equal(first.article, deal);
  assert.equal(first.reason?.text, 'You follow Sharrp Ventures');
  const reader = { id: 'r', follows: [key], affinity: {}, limit: 3, bigOnly: false, muted: ['funding'], sentAt: [], opened: [] };
  assert.equal(chooseFor(reader, [deal], NOW + 3_600_000 * 3), null, 'a muted category stays muted');
  assert.ok(chooseFor({ ...reader, muted: [] }, [deal], NOW + 3_600_000 * 3));
});

test('a role tilts a first feed, and reading outweighs it', () => {
  const [a, b] = [story('Creator tips', 'Creator economy'), story('A policy note', 'Policy')];
  const first = (brain = emptyBrain()) => rank({ articles: [a, b], brain, interests: [], lean: ['policy'], now: NOW })[0].article;
  assert.equal(first(), b);
  assert.equal(first(learn(emptyBrain(), { type: 'more', article: a }, NOW)), a);
});

test('money is read aloud the way people say it', () => {
  assert.equal(say('It raised ₹50 Cr and $2.4 Mn.'), 'It raised 50 crore rupees and 2.4 million dollars.');
  assert.deepEqual(spokenText('<h2>Plans</h2><p>Hire <b>ten</b> people.</p><ul><li>Pune</li></ul>'), ['Plans.', 'Hire ten people.', 'Pune.']);
});
