// @ts-check
/** @file An address with nothing at it: fog, and the way back. */
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Fog, Wordmark } from "@/components/sky/Outdoors";
import { nearestPage } from "@/lib/nearest-page";
import { startPath } from "@/lib/navigation";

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
  const navigate = useNavigate();
  const near = nearestPage(pathname);
  return (
    <Fog>
      <div className="px-5 pt-6 sm:px-11">
        <Wordmark link />
        <h1 className="mt-14 text-[3.25rem] font-semibold leading-[1.02] tracking-[-0.04em] text-ink-900 dark:text-ink-100 sm:mt-16 sm:text-[5rem]">Lost in<br />the fog</h1>
        <p className="mt-4 max-w-md break-words text-lg text-ink-700 dark:text-ink-200">There&apos;s no page called “{typed(pathname)}”.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to={near?.path || "/"} className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-medium text-primary-foreground transition-colors hover:bg-[var(--primary-hover)]">
            {near ? `Go to ${near.name}` : "Back to Zephyrly"}
          </Link>
          <button
            type="button"
            onClick={() => navigate(startPath(), { state: { search: true } })}
            className="inline-flex h-12 items-center rounded-full border-[1.5px] border-ink-900 px-6 text-base font-medium text-ink-900 transition-colors hover:bg-selected dark:border-ink-200 dark:text-ink-100"
          >
            Search
          </button>
        </div>
      </div>
    </Fog>
  );
}
