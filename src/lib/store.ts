import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type Store<T> = {
  get: () => T;
  set: (update: T | ((current: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
  /** Resolves once the saved value has been read from the device. */
  ready: Promise<void>;
};

/** A small observable value that is kept on the device. */
export function persisted<T>(key: string, initial: T, revive: (saved: unknown) => T = (saved) => saved as T): Store<T> {
  let value = initial;
  let touched = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  const ready = AsyncStorage.getItem(key).then((raw) => {
    if (raw && !touched) { value = revive(JSON.parse(raw)); emit(); }
  }).catch(() => undefined);

  return {
    get: () => value,
    set: (update) => {
      const next = typeof update === 'function' ? (update as (current: T) => T)(value) : update;
      if (Object.is(next, value)) return;
      touched = true;
      value = next;
      emit();
      clearTimeout(timer);
      timer = setTimeout(() => { void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined); }, 250);
    },
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    ready,
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
