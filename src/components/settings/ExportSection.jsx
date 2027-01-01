// @ts-nocheck
/**
 * @file "Export & restore" sub-page: one button that downloads a ZIP of
 * everything the user has (see backend/export.js for the contents), when
 * one was last made on this device, and below it the way back in
 * (RestoreSection).
 *
 * The download is a plain link to the export URL, the same way
 * attachments download: the browser sends the session cookie, streams the
 * file straight to disk, and shows its own progress — the server sends a
 * Content-Length — instead of this page holding up to a gigabyte in
 * memory.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileJson, FileSpreadsheet, FileText, Paperclip, ShieldCheck } from "lucide-react";
import { apiClient, exportDownloadUrl } from "@/api/apiClient";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { sayDateTime } from "@/lib/clock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import RestoreSection from "./RestoreSection";
import { cn } from "@/lib/utils";
import { settingsHint, settingsLabel } from "./parts";

// Long enough to cover a double-tap and the server starting the stream;
// the server refuses a second concurrent export anyway.
const RESTART_DELAY_MS = 8000;

/** SI units, matching StorageSection. */
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}

/** When an export was last started here, as an ISO time. Only this device knows. */
export const LAST_EXPORT_KEY = "lastExport";

function readLastExport() {
  try {
    const when = new Date(window.localStorage.getItem(LAST_EXPORT_KEY) || "");
    return Number.isNaN(when.getTime()) ? null : when;
  } catch {
    return null;
  }
}

/** "Last export from this device: Fri, Dec 18 at 2:00 PM." */
function lastExportSays(when) {
  if (!when) return "No export made on this device yet.";
  const year = when.getFullYear() !== new Date().getFullYear() && { year: "numeric" };
  const day = when.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", ...year });
  return `Last export on this device: ${day} at ${sayDateTime(when)}.`;
}

/** What is in the .zip: said in plain words, with the file or folder's own name beside. */
const CONTENTS = [
  { icon: FileJson, name: "data.json", text: "Everything, complete" },
  { icon: FileSpreadsheet, name: "tasks.csv", text: "Your tasks, for a spreadsheet" },
  { icon: FileText, name: "notes", text: "Your notes, each a text file" },
  { icon: Paperclip, name: "attachments", text: "The files on your tasks" },
];

export default function ExportSection() {
  const online = useOnlineStatus();
  const [started, setStarted] = useState(false);
  const [last, setLast] = useState(readLastExport);
  // Attachment bytes dominate the size; the rest is a few hundred KB.
  const { data: usage } = useQuery({
    queryKey: ["storageUsage"],
    queryFn: () => apiClient.attachments.usage(),
    enabled: online,
  });
  const size = formatBytes(usage?.used_bytes);

  useEffect(() => {
    if (!started) return undefined;
    const timer = setTimeout(() => setStarted(false), RESTART_DELAY_MS);
    return () => clearTimeout(timer);
  }, [started]);

  const download = () => {
    const a = document.createElement("a");
    a.href = exportDownloadUrl();
    a.download = "";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setStarted(true);
    const now = new Date();
    try { window.localStorage.setItem(LAST_EXPORT_KEY, now.toISOString()); } catch { /* said for this visit only */ }
    setLast(now);
  };

  return (
    <div className="space-y-4">
      <div id="set-export">
        <h2 className={settingsLabel}>Export</h2>
        <p className={cn(settingsHint, "mt-1.5")}>
          A copy of everything, as one .zip file.
        </p>
      </div>

      <Card className="divide-y divide-[var(--border-hairline)]">
        {CONTENTS.map(({ icon: Icon, name, text }) => (
          <div key={name} className="flex items-start gap-3 px-4 py-3">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" />
            <p className="min-w-0 text-sm font-medium text-ink-900 dark:text-ink-100">
              {text}
              <span className="ml-2 whitespace-nowrap text-xs font-normal text-ink-500 dark:text-ink-400">{name}</span>
            </p>
          </div>
        ))}
      </Card>

      <p className="flex items-start gap-2 px-1 text-xs text-ink-500 dark:text-ink-400">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Passwords and calendar sign-ins are never included.
      </p>

      <div className="space-y-2">
        <p className="text-center text-sm text-ink-700 dark:text-ink-200" data-testid="last-export">{lastExportSays(last)}</p>
        <Button
          type="button"
          onClick={download}
          disabled={!online || started}
          data-testid="export-download"
          className="w-full gap-2 bg-primary text-primary-foreground hover:bg-[var(--primary-hover)]"
        >
          <Download className="h-4 w-4" />
          {started ? "Download started" : "Download everything"}
        </Button>
        <p className="text-center text-xs text-ink-400 dark:text-ink-500" aria-live="polite">
          {!online
            ? "You're offline. Exporting needs a connection."
            : started
              ? "Your browser is saving the file. Check your downloads."
              : size
                ? `About ${size}, mostly attachments.`
                : "\u00a0"}
        </p>
      </div>

      <RestoreSection />
    </div>
  );
}
