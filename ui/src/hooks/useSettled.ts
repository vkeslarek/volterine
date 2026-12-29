/** A value that is taken up only once it stands still. */

import { useEffect, useState } from "react";

/** `value` as it was when it last stayed the same for `milliseconds`. */
export function useSettled<Value>(value: Value, milliseconds: number): Value {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const wait = setTimeout(() => {
      setSettled(() => value);
    }, milliseconds);
    return () => {
      clearTimeout(wait);
    };
  }, [value, milliseconds]);
  return settled;
}
