// @ts-nocheck
/**
 * @file Settings → Server: the backups and how fast the server answers,
 * shown only to the server's admin (GET /server-status,
 * backend/routes/server-status.js).
 *
 *   Last backup   Today, 03:12 · 14 kept · on the second drive
 *   Last rehearsal  Passed, Yesterday, 02:00
 *   Last hour     1,204 requests, 95% under 28 ms
 *
 * Red, the colour for trouble only, when the newest backup is over 48
 * hours old, its check failed, the copy to the second drive failed, or
 * the last weekly rehearsal of putting one back failed.
 * There is no button that makes or restores a backup: a restore stays a
 * deliberate act at the terminal (docs/backups.md).
 */
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { cn } from "@/lib/utils";

/** Past this, a daily backup has stopped: one missed day is allowed. */
export const STALE_HOURS = 48;

/** "Today, 03:12", "Yesterday, 03:12", "28 Nov, 03:12" in this device's time. */
export function whenLabel(iso, now = new Date()) {
  const when = new Date(iso);
  const time = when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const startOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(when)) / 86_400_000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return `${when.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, ${time}`;
}

/**
 * What the backup line says, and whether it is trouble.
 * @returns {{ text: string, trouble: string[] }}
 */
export function describeBackups(backup, now = new Date()) {
  if (!backup) return { text: "Unknown", trouble: [] };
  if (!backup.on && !backup.newest) return { text: "Off on this server (TASKFLOW_BACKUPS)", trouble: [] };
  if (!backup.newest) return { text: "None yet", trouble: backup.on ? [] : ["Backups are off on this server."] };
  const parts = [whenLabel(backup.newest, now), `${backup.count} kept`];
  const trouble = [];
  if (backup.second_drive?.newest && !backup.second_drive.failure) parts.push("on the second drive");
  if (backup.age_hours > STALE_HOURS) {
    trouble.push(`No new backup for ${Math.floor(backup.age_hours / 24)} days. Look at the server's log: docker compose logs taskflow | grep backup`);
  }
  if (backup.sound === false) trouble.push(`The newest backup failed its check: ${(backup.problems || []).join(" ")}`);
  if (backup.second_drive?.failure) trouble.push(`The copy to the second drive failed: ${backup.second_drive.failure}`);
  return { text: parts.join(" · "), trouble };
}

/**
 * What the rehearsal line says: the weekly proof that the newest backup
 * can be put back (backend/backup.js, rehearseIfDue).
 * @returns {{ text: string, trouble: string[] }}
 */
export function describeRehearsal(rehearsal, now = new Date()) {
  if (!rehearsal) return { text: "Not yet: once a week, 02:00–05:00 server time", trouble: [] };
  const when = whenLabel(rehearsal.at, now);
  if (rehearsal.ok) return { text: `Passed, ${when}`, trouble: [] };
  return {
    text: `Failed, ${when}`,
    trouble: [`Putting back ${rehearsal.backup} failed: ${(rehearsal.problems || []).join(" ")} Try it at the terminal: docker compose exec taskflow node backend/scripts/backup.js rehearse`],
  };
}

/** "1,204 requests, 95% under 28 ms" */
export function describeTimings(timings) {
  if (!timings) return "Unknown";
  if (!timings.requests) return "Nothing asked yet";
  const count = timings.requests.toLocaleString("en-US");
  const extra = [timings.slow ? `${timings.slow} slow` : "", timings.failed ? `${timings.failed} failed` : ""].filter(Boolean);
  return `${count} ${timings.requests === 1 ? "request" : "requests"}, 95% under ${timings.p95_ms} ms${extra.length ? ` · ${extra.join(" · ")}` : ""}`;
}

function Row({ label, value, trouble = [], testId }) {
  const bad = trouble.length > 0;
  return (
    <div className="px-4 py-2.5" data-testid={testId} data-trouble={bad ? "true" : "false"}>
      <div className="flex min-h-[2rem] items-center justify-between gap-4">
        <p className="text-sm font-medium text-ink-900 dark:text-ink-100">{label}</p>
        <p className={cn("text-right text-sm", bad ? "text-red-600 dark:text-red-400" : "text-ink-600 dark:text-ink-300")}>{value}</p>
      </div>
      {trouble.map((line) => (
        <p key={line} className="mt-1 text-xs leading-5 text-red-600 dark:text-red-400">{line}</p>
      ))}
    </div>
  );
}

export default function ServerSection() {
  const { data, error, isLoading } = useQuery({
    queryKey: ["serverStatus"],
    queryFn: () => apiClient.server.status(),
    // Worth a fresh look each time Settings opens, and not otherwise.
    staleTime: 60_000,
    retry: false,
  });

  if (isLoading) {
    return <div className="ds-list"><Row label="Last backup" value="…" /></div>;
  }
  if (error) {
    return (
      <div className="ds-list">
        <Row label="Server" value="Couldn’t ask the server" />
      </div>
    );
  }
  const backups = describeBackups(data.backup);
  const rehearsal = describeRehearsal(data.backup?.rehearsal);
  return (
    <div className="ds-list" data-testid="server-status">
      <Row label="Last backup" value={backups.text} trouble={backups.trouble} testId="server-status-backup" />
      {data.backup?.on || data.backup?.rehearsal ? (
        <Row label="Last rehearsal" value={rehearsal.text} trouble={rehearsal.trouble} testId="server-status-rehearsal" />
      ) : null}
      <Row label="Last hour" value={describeTimings(data.timings)} testId="server-status-timings" />
    </div>
  );
}
