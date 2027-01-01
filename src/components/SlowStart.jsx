/**
 * @file The sky while the app is starting, which says so if it takes long:
 * after eight seconds, "This is taking a while" and a way to try again.
 */
import { useEffect, useState } from "react";
import { Waking } from "@/components/sky/Outdoors";

export const SLOW_MS = 8000;

export default function SlowStart() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <Waking />
      {slow && (
        <div role="status" className="fixed inset-x-0 bottom-[18vh] z-10 flex justify-center px-4">
          <div className="flex flex-col items-center gap-3 rounded-[1.75rem] bg-surface-page px-6 py-5 text-center">
            <p className="text-[17px] font-medium text-ink-900 dark:text-ink-100">This is taking a while</p>
            <button type="button" onClick={() => window.location.reload()} className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-[var(--primary-hover)]">
              Try again
            </button>
          </div>
        </div>
      )}
    </>
  );
}
