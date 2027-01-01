import { parseDeal } from '../content/deals';

/**
 * Words for notifications TFN schedules on the phone.
 * Rules: a real fact first, then a little fun around it. When there is no unread story to name,
 * the message only says the brief is there. It never hints at news that may not exist.
 */
export type Message = { title: string; body: string };
type Slot = 'morning' | 'evening';

const AROUND: Record<Slot, string[]> = {
  morning: ['With your morning chai ☕', 'Walk into your first meeting knowing this', 'Read this before the inbox wins', 'Small talk, sorted'],
  evening: ['One for the ride home 🌆', 'Dinner can wait two minutes', 'Tomorrow’s conversation starter', 'Laptop closed? Open this'],
};
const PLAIN: Record<Slot, Message[]> = {
  morning: [
    { title: 'Chai first, then your brief ☕', body: 'A few cards and you’re up to date.' },
    { title: 'Swipe before you scroll', body: 'Your brief ends. That’s the best part.' },
    { title: 'Your brief is ready when you are', body: 'Short stories, one tap to read in full.' },
  ],
  evening: [
    { title: 'Day done? Catch up in a few swipes', body: 'Your brief has an end, unlike your inbox.' },
    { title: 'Two quiet minutes for startup news 🌙', body: 'Swipe through your brief before you switch off.' },
    { title: 'Anything you skipped today?', body: 'Your brief keeps your place.' },
  ],
};

export function briefMessage(slot: Slot, date: Date, story?: { title: string }): Message {
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
  if (!story) return PLAIN[slot][day % PLAIN[slot].length];
  const around = AROUND[slot][day % AROUND[slot].length];
  const deal = parseDeal(story);
  return deal ? { title: `${deal.company} raised ${deal.amount} 💸`, body: `${around}. Tap for who backed it.` } : { title: around, body: story.title };
}

export function unfinishedMessage(title: string, depth: number): Message {
  return { title: depth > 0.6 ? 'You were almost done with this one' : 'Still curious? Pick up where you left off', body: title };
}
