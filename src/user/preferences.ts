import { persisted, useStore } from '../lib/store';
import type { Interest } from '../intelligence/topics';
import type { Pace } from '../notifications/plan';

export type Preferences = {
  onboarded: boolean;
  interests: Interest[];
  /** One of ROLES. Asked at the start, and can be skipped. */
  role?: string;
  /** TFN News Intelligence: learn from reading. When off, nothing is recorded. */
  learning: boolean;
  textScale: number;
  /** `asked`: TFN has offered notifications once, so it does not ask again on its own. */
  notifications: { enabled: boolean; morning: boolean; evening: boolean; unfinished: boolean; pace: Pace; asked: boolean };
};

const defaults: Preferences = {
  onboarded: false,
  interests: [],
  learning: true,
  textScale: 1,
  notifications: { enabled: false, morning: true, evening: true, unfinished: true, pace: 'three', asked: false },
};

export const preferences = persisted<Preferences>('tfn:preferences', defaults, (saved) => {
  const value = saved as Partial<Preferences>;
  return { ...defaults, ...value, notifications: { ...defaults.notifications, ...value.notifications } };
});

export const usePreferences = () => useStore(preferences);

export function updatePreferences(patch: Partial<Preferences>) {
  preferences.set((current) => ({ ...current, ...patch }));
}

export const isFollowing = (interests: Interest[], key: string) => interests.some((item) => item.key === key);
