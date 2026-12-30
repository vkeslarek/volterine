/** A size that is taken up only once it stands still. */

import { useEffect, useState } from "react";

/**
 * `value`, above zero, as it was when it last stayed the same for `milliseconds`; sooner once it is more than twice or
 * less than half of that, so that what follows it is never far off.
 */
export function useSettled(value: number, milliseconds: number): number {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const wait = setTimeout(() => {
      setSettled(value);
    }, milliseconds);
    return () => {
      clearTimeout(wait);
    };
  }, [value, milliseconds]);
  if (value > settled * 2 || value < settled / 2) {
    setSettled(value);
    return value;
  }
  return settled;
}
