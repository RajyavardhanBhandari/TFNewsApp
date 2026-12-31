import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planNotifications, type PlanInput } from '../src/notifications/plan';
import { story } from './fixtures';

const local = (hour: number) => new Date(2026, 11, 30, hour, 10).getTime();
const base: PlanInput = { now: local(12), prefs: { enabled: true, morning: true, evening: true, unfinished: true }, topics: ['Fintech', 'AI'] };

test('off means off', () => {
  assert.deepEqual(planNotifications({ ...base, prefs: { ...base.prefs, enabled: false } }), []);
});

test('never in quiet hours, never more than two a day, no line twice', () => {
  for (const hour of [0, 7, 12, 18, 23]) {
    const plan = planNotifications({ ...base, now: local(hour), morningHour: 3, eveningHour: 23, unfinished: { article: story('Half read', 'AI'), depth: 0.5, at: local(hour) } });
    const perDay = new Map<string, number>();
    for (const item of plan) {
      const date = new Date(item.at);
      assert.ok(item.at > local(hour));
      assert.ok(date.getHours() >= 8 && date.getHours() < 22, date.toString());
      perDay.set(date.toDateString(), (perDay.get(date.toDateString()) ?? 0) + 1);
    }
    assert.ok(Math.max(...perDay.values()) <= 2, `at ${hour}: ${[...perDay.values()]}`);
    assert.equal(new Set(plan.map((item) => item.title)).size, plan.length);
  }
});

test('an unfinished story gets one nudge that opens it', () => {
  const article = story('How Acme found its first users', 'Founder stories');
  const nudge = (depth: number) => planNotifications({ ...base, unfinished: { article, depth, at: local(11) } }).find((item) => item.id === 'tfn-unfinished');
  assert.equal(nudge(0.5)?.url, `/article/${article.id}`);
  assert.equal(nudge(0.95), undefined);
  assert.equal(nudge(0.02), undefined);
});
