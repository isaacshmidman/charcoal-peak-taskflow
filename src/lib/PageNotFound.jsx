// @ts-check
/** @file An address with nothing at it: fog, and the way back. */
import { Link, useLocation } from "react-router-dom";
import { Fog, Wordmark } from "@/components/sky/Outdoors";

/** The address as the person typed it, not as the browser spells it. @param {string} path */
function typed(path) {
  try {
    return decodeURIComponent(path.slice(1));
  } catch {
    return path.slice(1);
  }
}

export default function PageNotFound() {
  const { pathname } = useLocation();
  return (
    <Fog>
      <div className="px-5 pt-6 sm:px-11">
        <Wordmark link />
        <h1 className="mt-14 text-[3.25rem] font-semibold leading-[1.02] tracking-[-0.04em] text-ink-900 dark:text-ink-100 sm:mt-16 sm:text-[5rem]">Lost in<br />the fog</h1>
        <p className="mt-4 max-w-md break-words text-lg text-ink-700 dark:text-ink-200">There&apos;s no page called “{typed(pathname)}”.</p>
        <Link to="/" className="mt-7 inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-medium text-primary-foreground transition-colors hover:bg-[var(--primary-hover)]">
          Back to Zephyrly
        </Link>
      </div>
    </Fog>
  );
}
