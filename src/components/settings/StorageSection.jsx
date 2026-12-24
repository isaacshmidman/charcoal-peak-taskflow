// @ts-nocheck
/**
 * @file Storage usage sub-page (Pri 1 of deferred attachment work).
 *
 * Shows:
 *   - The room used, as ground rising up a strip of sky
 *   - Numeric "X MB of Y MB used" + "Z MB free"
 *   - Top 10 tasks by total attachment size — title + count + size each.
 *     A task in Recently deleted still holds its files, and is marked so.
 *
 * Read-only — there's no destructive UI here. Users free up space by
 * removing attachments from individual tasks, or by deleting a task from
 * Recently deleted.
 */
import { useQuery } from "@tanstack/react-query";
import { Database, FileText, Loader2 } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { cn } from "@/lib/utils";
import { SettingsSection, settingsHint } from "./parts";
import { Hills } from "@/components/sky/Scene";
import { hillPath, ridge, treesOn } from "@/lib/sky";
import PlusPrompt from "@/components/PlusPrompt";
import { useBilling } from "@/hooks/useBilling";

/**
 * SI units (1 KB = 1000 bytes, 1 MB = 10^6, 1 GB = 10^9) so the
 * displayed number matches what users mean by "1 GB". With binary
 * units (2^30 = 1.073e9), 82 KB used would display as "1023.9 MB
 * free of 1 GB", which reads as "more than 1 GB free of 1 GB"
 * — confusing nonsense.
 */
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

const BEHIND = [{ on: 1, y: 86, amp: 40, seed: 31 }];
const GROUND = ridge({ width: 640, y: 9, amp: 12, seed: 14 });
const GROUND_BODY = hillPath(GROUND, 170);
const GROUND_TREES = treesOn(GROUND, { count: 8, height: 26, seed: 14 });

/**
 * How much room is used, as land rising up a strip of sky: a little ground
 * at first, no sky left once it is full. It warms past four fifths, and
 * again when there is hardly any.
 * @param {{ pct: number }} props
 */
function RoomLeft({ pct }) {
  return (
    <div
      aria-hidden="true"
      className="relative h-32 overflow-hidden rounded-[1.4rem]"
      style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 55%, var(--sky-low))" }}
    >
      <Hills hills={BEHIND} height={128} width={640} className="opacity-70" />
      <svg viewBox="0 0 640 128" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <g transform={`translate(0 ${(104 - pct * 1.04).toFixed(1)})`} className="transition-transform duration-500 motion-reduce:transition-none">
          <path d={GROUND_TREES} fill="var(--hill-4)" />
          <path d={GROUND_BODY} fill={pct >= 95 ? "#c43a12" : pct >= 80 ? "#d98324" : "var(--hill-4)"} />
        </g>
      </svg>
    </div>
  );
}

export default function StorageSection() {
  const { isBasic } = useBilling();
  const { data, isLoading, error } = useQuery({
    queryKey: ["storageUsage"],
    queryFn: () => apiClient.attachments.usage(),
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-xs text-ink-400 dark:text-ink-500">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading storage usage…
      </div>
    );
  }

  if (error) {
    return (
      <p className="text-xs text-amber-600 dark:text-amber-300">
        Couldn't load storage usage: {error.message || "network error"}
      </p>
    );
  }

  const used = data?.used_bytes ?? 0;
  const max = data?.max_bytes ?? 1;
  const pct = Math.min(100, Math.max(0, (used / max) * 100));
  const free = Math.max(0, max - used);
  const biggestTasks = data?.biggest_tasks ?? [];

  return (
    <div className="space-y-8">
      {isBasic && pct >= 80 && <PlusPrompt feature="More room for files" detail="Plus has 1 GB." />}
      <SettingsSection label="Storage">
        <RoomLeft pct={pct} />
        <p className="mt-3 px-1 text-sm text-ink-600 dark:text-ink-300">
          <span className="font-medium text-ink-900 dark:text-ink-100">{formatBytes(used)} of {formatBytes(max)} used</span>
          , {formatBytes(free)} free. The ground fills up as you add files.
        </p>
        <p className={cn(settingsHint, "mt-1")}>
          Removing a file frees its space straight away. A deleted task
          keeps its files in Recently deleted, where they still count,
          until it's restored or deleted for good.
        </p>
      </SettingsSection>

      <SettingsSection label="Largest tasks">
        {biggestTasks.length === 0 ? (
          <p className={settingsHint}>
            No files yet. Add one to any task and it shows up here.
          </p>
        ) : (
          <ul className="ds-list">
            {biggestTasks.map((task) => (
              <li
                key={`${task.task_id}:${task.in_recently_deleted ? "deleted" : "live"}`}
                className="flex items-center gap-3 px-4 py-3"
              >
                <FileText className="w-4 h-4 text-ink-400 dark:text-ink-500 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink-900 dark:text-ink-100 truncate" title={task.task_title}>
                    {task.task_title}
                  </p>
                  <p className="text-xs text-ink-500 dark:text-ink-400 mt-0.5">
                    {task.file_count} file{task.file_count === 1 ? "" : "s"}
                    {task.in_recently_deleted && " · in Recently deleted"}
                  </p>
                </div>
                <p className="text-xs font-medium text-ink-700 dark:text-ink-200 shrink-0">
                  {formatBytes(task.total_bytes)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>
    </div>
  );
}

/**
 * Mini-icon for the Settings card next to the Database lucide glyph.
 * Exported so Settings.jsx can colour-tag the icon if it wants to.
 */
export { Database as StorageIcon };
