import { useEffect, useState } from 'react';

/** A clock that ticks on an interval, so relative timestamps stay honest. */
export function useNow(intervalMs = 10000) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return now;
}
