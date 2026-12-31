/**
 * Words for notifications TFN schedules on the phone.
 * Rules: short, a little playful, never a false alarm, never guilt about not reading.
 */
export type Message = { title: string; body: string };

const MORNING: ((topic?: string) => Message)[] = [
  (topic) => ({ title: 'Chai ready? So is your brief ☕', body: topic ? `${topic} and the rest of the startup world, in about 3 minutes.` : 'The startup world in about 3 minutes.' }),
  () => ({ title: 'Someone got funded while you slept 💸', body: 'See who raised, how much and who wrote the cheque.' }),
  (topic) => ({ title: 'Your 9 am meeting will thank you', body: topic ? `Walk in knowing what’s new in ${topic}.` : 'Walk in knowing what’s new.' }),
  () => ({ title: 'Swipe before you scroll', body: 'Quick has this morning’s startup news in a few cards.' }),
  (topic) => ({ title: 'Fresh batch, just out 🔥', body: topic ? `New stories picked around ${topic}. Best served early.` : 'New stories on founders, funding and what’s next.' }),
  () => ({ title: 'Small talk, sorted', body: 'One good startup story before the day gets loud.' }),
  (topic) => ({ title: 'We read the news so standup is shorter', body: topic ? `Start with ${topic}.` : 'The stories worth knowing, picked for you.' }),
];

const EVENING: ((topic?: string) => Message)[] = [
  () => ({ title: 'Day done? Here’s what you missed', body: 'Today’s startup news, short enough for the ride home.' }),
  (topic) => ({ title: 'Dinner’s 30 minutes away. This takes 3.', body: topic ? `Catch up on ${topic} while you wait.` : 'Catch up while you wait.' }),
  () => ({ title: 'One founder story before you switch off 🌙', body: 'No pitch decks. Just how someone built something.' }),
  (topic) => ({ title: 'Your feed has been busy', body: topic ? `New in ${topic} and a few surprises.` : 'New stories and a few surprises.' }),
  () => ({ title: 'Who raised today? 👀', body: 'The day’s deals, all in one place.' }),
  () => ({ title: 'Close the laptop, open this', body: 'The best of TFN today, minus the jargon.' }),
  (topic) => ({ title: 'Tomorrow’s conversation starter', body: topic ? `Something new on ${topic} is waiting.` : 'A good read is waiting.' }),
];

/** Picks by calendar day, so a line never repeats within a week. */
export function briefMessage(slot: 'morning' | 'evening', date: Date, topic?: string): Message {
  const lines = slot === 'morning' ? MORNING : EVENING;
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
  return lines[day % lines.length](topic);
}

export function unfinishedMessage(title: string, depth: number): Message {
  return { title: depth > 0.6 ? 'You were almost done with this one' : 'Still curious? Pick up where you left off', body: title };
}
