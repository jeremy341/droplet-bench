import { useState } from "react";

/** A value kept in module scope, so it survives leaving the page. */
export function stored<T>(initial: T) {
  let current = initial;
  return function useStored() {
    const [value, setValue] = useState(current);
    const update = (change: (previous: T) => T) => {
      current = change(current);
      setValue(current);
    };
    return [value, update] as const;
  };
}
