import { useEffect, useState } from 'react';

/** A value outside React that components can read and follow. */
export interface ViewStore<T extends object> {
  get: () => T;
  set: (patch: Partial<T> | ((current: T) => Partial<T>)) => void;
  reset: () => void;
  use: () => T;
}

export function createViewStore<T extends object>(initial: T): ViewStore<T> {
  let current = initial;
  const listeners = new Set<(v: T) => void>();
  // A fresh object each time, or a subscriber's `useState` sees the same
  // reference and has nothing to re-render on.
  const emit = () => {
    const snapshot = { ...current };
    listeners.forEach((l) => l(snapshot));
  };
  return {
    get: () => current,
    set: (patch) => {
      const next = typeof patch === 'function' ? patch(current) : patch;
      current = { ...current, ...next };
      emit();
    },
    reset: () => {
      current = initial;
      emit();
    },
    use: () => {
      const [v, setV] = useState<T>(current);
      useEffect(() => {
        listeners.add(setV);
        setV(current);
        return () => {
          listeners.delete(setV);
        };
      }, []);
      return v;
    },
  };
}
