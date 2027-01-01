import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planNotifications, serverLimit, type PlanInput } from '../src/notifications/plan';
import { story } from './fixtures';

const local = (hour: number) => new Date(2026, 11, 30, hour, 10).getTime();
const base: PlanInput = { now: local(12), prefs: { enabled: true, morning: true, evening: true, unfinished: true, pace: 'three' }, stories: [] };

test('off means off', () => {
  assert.deepEqual(planNotifications({ ...base, prefs: { ...base.prefs, enabled: false } }), []);
});

test('never in quiet hours, never more than two a day from the phone', () => {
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
  }
});

test('an unfinished story gets one nudge that opens it', () => {
  const article = story('How Acme found its first users', 'Founder stories');
  const nudge = (depth: number) => planNotifications({ ...base, unfinished: { article, depth, at: local(11) }, now: local(12) }).find((item) => item.id === 'tfn-unfinished');
  assert.equal(nudge(0.5)?.url, `/article/${article.id}`);
  assert.equal(nudge(0.95), undefined);
  assert.equal(nudge(0.02), undefined);
});

test('a brief names a real unread story, and promises nothing when there is none', () => {
  const now = local(12);
  const at = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  const deal = { id: 7, title: 'KleeNest Raises $2.4 Million in Seed Funding Led by Sharrp Ventures', publishedAt: at(2) };
  const plan = planNotifications({ ...base, now, stories: [{ id: 8, title: 'Old', publishedAt: at(90) }, deal] });
  assert.match(plan[0].title, /^KleeNest raised \$2\.4 Mn/);
  assert.equal(plan[0].url, '/article/7');
  assert.ok(plan.slice(1).every((item) => item.url === '/brief'));
});

test('phone and server together keep the number that was promised', () => {
  for (const pace of ['one', 'three'] as const) {
    for (const morning of [true, false]) for (const evening of [true, false]) for (const unfinished of [true, false]) {
      const prefs = { enabled: true, morning, evening, unfinished, pace };
      const days = new Map<string, number>();
      for (const item of planNotifications({ ...base, prefs, unfinished: { article: story('Half', 'AI'), depth: 0.5, at: local(11) } })) {
        const day = new Date(item.at).toDateString();
        days.set(day, (days.get(day) ?? 0) + 1);
      }
      assert.ok(Math.max(0, ...days.values()) + serverLimit(prefs) <= (pace === 'one' ? 1 : 3), JSON.stringify(prefs));
    }
  }
  assert.deepEqual(planNotifications({ ...base, prefs: { ...base.prefs, pace: 'big' } }), []);
});
