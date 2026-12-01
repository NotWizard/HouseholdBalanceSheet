import { useRef, useState } from 'react';

// Keep a rejected native command visible at its trigger; block repeated clicks
// synchronously, including the interval before React renders disabled=true.
export function useUpdateAction() {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(task: () => Promise<unknown>, failure: string) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError(null);
    try { await task(); } catch { setError(failure); }
    finally { lock.current = false; setPending(false); }
  }
  return { pending, error, clearError: () => setError(null), run };
}
