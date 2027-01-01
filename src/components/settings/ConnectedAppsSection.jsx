// @ts-nocheck
/**
 * @file Settings → Connected apps: AI apps (Claude, ChatGPT, local
 * models…) that can read this account's tasks and notes, and — only when
 * allowed here — change them (backend/ai/).
 *
 * Four parts: the connections (allow changes, disconnect; one that ended
 * by itself says why), how to connect an app that signs in (Claude,
 * ChatGPT, Gemini), making a token for an app set up by hand (folded until
 * asked for; shown once, with setup lines for each app), and what AI apps
 * changed recently, each with Undo.
 *
 * Online only. Granting or changing access is never queued.
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronDown, Copy } from "lucide-react";
import { settingsHint, settingsLabel, settingsTag } from "./parts";
import { apiClient } from "@/api/apiClient";
import { sayDateTime } from "@/lib/clock";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { signInApps, setupSnippets, siriSetup } from "@/lib/ai-setup";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import SettingsToggle from "@/components/settings/SettingsToggle";
import PlusPrompt from "@/components/PlusPrompt";
import { useBilling } from "@/hooks/useBilling";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

/** "just now", "5 minutes ago", "3 hours ago", "on 28 Sep" */
export function lastUsedLabel(iso, now = Date.now()) {
  if (!iso) return "Not used yet";
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (minutes < 2) return "Used just now";
  if (minutes < 60) return `Used ${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Used ${hours} hour${hours === 1 ? "" : "s"} ago`;
  return `Used on ${new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}

const shortDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** How it connects, so two apps with the same name can be told apart. */
export function connectionDetail(grant) {
  if (grant.kind === "token") return `Token · added ${shortDate(grant.created_date)}`;
  const via = grant.redirect_host ? `Signs in from ${grant.redirect_host}` : "Signs in";
  return `${via} · added ${shortDate(grant.created_date)}`;
}

/** What happened to a connection that ended without the person doing it. */
export function endedMessage(grant) {
  const name = grant.label;
  if (grant.ended_reason === "app") {
    return `${name} disconnected itself on ${shortDate(grant.ended_at)}, usually because it was removed or signed out there. Connect it again from ${name} to use it.`;
  }
  return `Zephyrly ended this connection on ${shortDate(grant.ended_at)} to be safe: a one-time sign-in code was used twice. Connect it again from ${name}.`;
}

function CopyButton({ text, label, onCopied }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onCopied?.(text);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard refused (e.g. not a secure context); the text is selectable.
    }
  };
  return (
    <Button type="button" variant="outline" size="sm" onClick={copy} className="shrink-0 gap-1.5" aria-label={label}>
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function Mono({ children, testId }) {
  return (
    <pre
      data-testid={testId}
      className="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border-hairline bg-ink-50 px-2.5 py-2 font-mono text-xs text-ink-800 dark:bg-night-raised dark:text-ink-200"
    >
      {children}
    </pre>
  );
}

/** A value to paste into Shortcuts, with its own copy button. */
function Paste({ label, value, testId, onCopied }) {
  return (
    <div className="flex items-start gap-2">
      <Mono testId={testId}>{value}</Mono>
      <CopyButton text={value} label={`Copy ${label}`} onCopied={onCopied} />
    </div>
  );
}

/**
 * Siri can't use MCP: it runs Shortcuts, which call the plain HTTP tools
 * (/api/v1) and read out the answer's "spoken" sentence.
 */
function SiriSteps({ created, onCopied }) {
  const siri = siriSetup(created.mcp_url, created.token);
  const step = "text-xs leading-5 text-ink-600 dark:text-ink-300";
  return (
    <div className="space-y-4" data-testid="ai-siri-steps">
      <p className={step}>
        Siri runs shortcuts. Make these in the Shortcuts app on your iPhone. The second one adds tasks, so it needs a token
        that's allowed to change them.
      </p>
      <div className="space-y-2">
        <p className="text-sm font-medium text-ink-900 dark:text-ink-100">What's due in Zephyrly</p>
        <ol className={`list-decimal space-y-2 pl-4 ${step}`}>
          <li>
            Add <strong>Get Contents of URL</strong> with this address:
            <Paste label="agenda address" value={siri.agendaUrl} testId="ai-siri-agenda-url" />
          </li>
          <li>
            Open its options: Method <strong>POST</strong>; under Headers add <strong>Authorization</strong> with this value;
            Request Body <strong>JSON</strong>, left empty.
            <Paste onCopied={onCopied} label="Authorization value" value={siri.authorization} testId="ai-siri-authorization" />
          </li>
          <li>
            Add <strong>Get Dictionary Value</strong>: the value for <strong>spoken</strong> in Contents of URL.
          </li>
          <li>
            Add <strong>Show Result</strong> with the Dictionary Value.
          </li>
          <li>Name it “What's due in Zephyrly”, then ask Siri: “What's due in Zephyrly?”</li>
        </ol>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-ink-900 dark:text-ink-100">Add to Zephyrly</p>
        <ol className={`list-decimal space-y-2 pl-4 ${step}`}>
          <li>
            Add <strong>Ask for Input</strong> (Text): “What's the task?”
          </li>
          <li>
            Add <strong>Ask for Input</strong> (Date): “When is it due?”
          </li>
          <li>
            Add <strong>Format Date</strong> for that date, with a custom format of <strong>yyyy-MM-dd</strong>.
          </li>
          <li>
            Add <strong>Get Contents of URL</strong> with this address, Method <strong>POST</strong>, the same Authorization
            header, and a <strong>JSON</strong> body with two text fields: <strong>title</strong> set to the first Provided
            Input, and <strong>due_date</strong> set to the Formatted Date.
            <Paste label="add-task address" value={siri.addUrl} testId="ai-siri-add-url" />
          </li>
          <li>
            Add <strong>Get Dictionary Value</strong> for <strong>spoken</strong>, then <strong>Show Result</strong>.
          </li>
          <li>Name it “Add to Zephyrly”, then say: “Add to Zephyrly”.</li>
        </ol>
      </div>
    </div>
  );
}

function NewToken({ created, onDone }) {
  // Whether the token has left this page, by a Copy button or by hand.
  const [kept, setKept] = useState(false);
  const [asking, setAsking] = useState(false);
  const heed = (text) => { if (String(text).includes(created.token)) setKept(true); };
  const snippets = [...setupSnippets(created.mcp_url, created.token), { id: "siri", label: "Siri" }];
  const [app, setApp] = useState(snippets[0].id);
  const chosen = snippets.find((s) => s.id === app) || snippets[0];
  return (
    <div
      className="space-y-4 rounded-lg bg-ink-50 px-3 py-3 dark:bg-night-high"
      data-testid="ai-new-token"
      onCopy={() => heed(window.getSelection?.()?.toString() || "")}
    >
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-ink-900 dark:text-ink-100">Copy this token now. It won't be shown again.</p>
        <div className="flex items-start gap-2">
          <Mono testId="ai-token-value">{created.token}</Mono>
          <CopyButton text={created.token} label="Copy token" onCopied={heed} />
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs text-ink-500 dark:text-ink-400">Server address</p>
        <div className="flex items-start gap-2">
          <Mono>{created.mcp_url}</Mono>
          <CopyButton text={created.mcp_url} label="Copy server address" />
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-xs text-ink-500 dark:text-ink-400">Set it up in</p>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="AI app">
          {snippets.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === chosen.id}
              onClick={() => setApp(s.id)}
              className={
                s.id === chosen.id
                  ? "rounded-full border border-chosen bg-chosen px-2.5 py-1 text-xs font-medium text-chosen-foreground"
                  : "rounded-full border border-border-strong px-2.5 py-1 text-xs text-ink-600 hover:text-ink-900 dark:text-ink-300 dark:hover:text-ink-100"
              }
            >
              {s.label}
            </button>
          ))}
        </div>
        {chosen.id === "siri" ? (
          <SiriSteps created={created} onCopied={heed} />
        ) : (
          <>
            <p className="text-xs text-ink-600 dark:text-ink-300">{chosen.where}</p>
            <div className="flex items-start gap-2">
              <Mono testId="ai-setup-snippet">{chosen.text}</Mono>
              <CopyButton text={chosen.text} label={`Copy ${chosen.label} setup`} onCopied={heed} />
            </div>
          </>
        )}
      </div>
      <Button type="button" variant="outline" className="w-full" onClick={() => (kept ? onDone() : setAsking(true))}>
        Done
      </Button>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Have you copied it?</AlertDialogTitle>
            <AlertDialogDescription>It can't be shown again.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not yet</AlertDialogCancel>
            <AlertDialogAction onClick={onDone}>Yes, done</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function GrantRow({ grant, online, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e?.message || "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 px-4 py-3" data-testid={`ai-grant-${grant.id}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-medium text-ink-900 dark:text-ink-100">{grant.label}</p>
            {grant.status === "needs_reconnect" && (
              <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-night-high dark:text-amber-300" data-testid="ai-grant-needs-reconnect">
                Needs reconnecting
              </span>
            )}
          </div>
          <p className="text-xs text-ink-500 dark:text-ink-400">
            {grant.can_write ? "Can read and change tasks" : "Can read"} · {lastUsedLabel(grant.last_used_at)}
          </p>
          <p className="text-xs text-ink-400 dark:text-ink-500" data-testid="ai-grant-detail">
            {connectionDetail(grant)}
          </p>
          {grant.status === "needs_reconnect" && (
            <p className="mt-1 text-xs leading-5 text-amber-700 dark:text-amber-300">
              {grant.label} has been turned away when renewing its sign-in. If it can't reach Zephyrly, connect it again from{" "}
              {grant.label}. That replaces this connection and keeps its settings.
            </p>
          )}
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" disabled={!online || busy} className="shrink-0 pt-0.5 text-xs font-medium text-red-600 hover:underline disabled:opacity-40 dark:text-red-400">
              Disconnect
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Disconnect {grant.label}?</AlertDialogTitle>
              <AlertDialogDescription>It stops working straight away. Changes it already made stay, and can still be undone below.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => run(() => apiClient.ai.revoke(grant.id))}>Disconnect</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-700 dark:text-ink-200">Allow changes to tasks</p>
        <SettingsToggle
          checked={grant.can_write}
          disabled={!online || busy}
          label={`Allow ${grant.label} to change tasks`}
          onChange={(next) => run(() => apiClient.ai.setCanWrite(grant.id, next))}
        />
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

/** A connection that ended without the person doing it: says why, until cleared. */
function EndedRow({ grant, online, onChanged }) {
  const [busy, setBusy] = useState(false);
  const clear = async () => {
    setBusy(true);
    try {
      await apiClient.ai.revoke(grant.id);
      await onChanged();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-start gap-3 px-4 py-3" data-testid={`ai-grant-${grant.id}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium text-ink-500 dark:text-ink-400">{grant.label}</p>
          <span className={settingsTag}>Disconnected</span>
        </div>
        <p className="mt-0.5 text-xs leading-5 text-ink-500 dark:text-ink-400" data-testid="ai-grant-ended">
          {endedMessage(grant)}
        </p>
      </div>
      <button
        type="button"
        disabled={!online || busy}
        onClick={clear}
        className="shrink-0 pt-0.5 text-xs font-medium text-ink-500 hover:underline disabled:opacity-40 dark:text-ink-400"
      >
        Clear
      </button>
    </div>
  );
}

/** Claude, ChatGPT and Gemini sign in: the address, and where it goes in each. */
function SignInApps({ mcpUrl }) {
  const apps = signInApps();
  const [app, setApp] = useState(apps[0].id);
  const chosen = apps.find((a) => a.id === app) || apps[0];
  return (
    <Card className="space-y-3 px-4 py-3" data-testid="ai-sign-in-apps">
      <div className="space-y-1.5">
        <p className="text-xs text-ink-500 dark:text-ink-400">Server address</p>
        <div className="flex items-start gap-2">
          <Mono testId="ai-sign-in-url">{mcpUrl}</Mono>
          <CopyButton text={mcpUrl} label="Copy server address" />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="App that signs in">
        {apps.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={a.id === chosen.id}
            onClick={() => setApp(a.id)}
            className={
              a.id === chosen.id
                ? "rounded-full border border-chosen bg-chosen px-2.5 py-1 text-xs font-medium text-chosen-foreground"
                : "rounded-full border border-border-strong px-2.5 py-1 text-xs text-ink-600 hover:text-ink-900 dark:text-ink-300 dark:hover:text-ink-100"
            }
          >
            {a.label}
          </button>
        ))}
      </div>
      <ol className="list-decimal space-y-1 pl-4 text-xs leading-5 text-ink-600 dark:text-ink-300" data-testid="ai-sign-in-steps">
        {chosen.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="text-xs leading-5 text-ink-500 dark:text-ink-400">Zephyrly then asks you to approve it.</p>
    </Card>
  );
}

function ActivityRow({ entry, online, onUndone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const undo = async () => {
    setBusy(true);
    setError("");
    try {
      await apiClient.ai.undo(entry.id);
      await onUndone();
    } catch (e) {
      setError(e?.message || "That couldn't be undone.");
    } finally {
      setBusy(false);
    }
  };
  const time = sayDateTime(new Date(entry.created_date));
  return (
    <li className="space-y-1 px-4 py-3" data-testid={`ai-activity-${entry.id}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-900 dark:text-ink-100">{entry.summary}</p>
          <p className="text-xs text-ink-500 dark:text-ink-400">
            {entry.app} · {time}
          </p>
        </div>
        {entry.undo === "available" && (
          <Button type="button" variant="outline" size="sm" disabled={!online || busy} onClick={undo}>
            Undo
          </Button>
        )}
        {entry.undo === "undone" && <span className="shrink-0 pt-1 text-xs text-ink-400 dark:text-ink-500">Undone</span>}
        {entry.undo === "recently_deleted" && (
          <Link to="/RecentlyDeleted" className="shrink-0 pt-1 text-xs font-medium text-ink-600 underline dark:text-ink-300">
            In Recently deleted
          </Link>
        )}
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </li>
  );
}

/** Group log entries under a heading per day, newest first. */
function byDay(activity) {
  const groups = [];
  for (const entry of activity) {
    const day = new Date(entry.created_date).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
}

export default function ConnectedAppsSection() {
  const online = useOnlineStatus();
  const [grants, setGrants] = useState(null);
  const [mcpUrl, setMcpUrl] = useState("");
  const [activity, setActivity] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [label, setLabel] = useState("");
  const [allowChanges, setAllowChanges] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [created, setCreated] = useState(null);
  // The by-hand way is folded away; open when the search came for it.
  const asked = useSearchParams()[0].get("part") === "set-token";
  const [byHand, setByHand] = useState(asked);
  useEffect(() => { if (asked) setByHand(true); }, [asked]);
  // AI apps are Plus (the server enforces it; this only says so).
  const { isBasic } = useBilling();

  const load = useCallback(async () => {
    try {
      const [list, log] = await Promise.all([apiClient.ai.grants(), apiClient.ai.activity()]);
      setGrants(list.grants || []);
      setMcpUrl(list.mcp_url || "");
      setActivity(log || []);
      setLoadError("");
    } catch (e) {
      setLoadError(e?.message || "Couldn't load connected apps.");
    }
  }, []);

  useEffect(() => {
    if (online) load();
  }, [online, load]);

  const create = async (event) => {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    try {
      const result = await apiClient.ai.createToken({ label: label.trim(), can_write: allowChanges, time_zone: browserTimeZone() });
      setCreated(result);
      setLabel("");
      setAllowChanges(false);
      await load();
    } catch (e) {
      setCreateError(e?.message || "The token wasn't made. Try again.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <div id="set-ai" className="space-y-3">
        <h2 className={settingsLabel}>AI apps</h2>
        <p className={cn(settingsHint, "!mt-1.5")}>
          Let AI apps read your tasks and notes, and change them if you say so.
        </p>
        {!online && <p className="text-xs text-ink-400 dark:text-ink-500">You're offline. Connected apps need a connection.</p>}
        {loadError && <p className="text-xs text-red-600 dark:text-red-400">{loadError}</p>}
        {grants && grants.length === 0 && <p className={settingsHint} data-testid="ai-no-grants">Nothing connected yet.</p>}
        {grants && grants.length > 0 && (
          <Card className="divide-y divide-ink-100 dark:divide-night-line" data-testid="ai-grants">
            {grants.map((grant) =>
              grant.status === "ended" ? (
                <EndedRow key={grant.id} grant={grant} online={online} onChanged={load} />
              ) : (
                <GrantRow key={grant.id} grant={grant} online={online} onChanged={load} />
              )
            )}
          </Card>
        )}
      </div>

      <div className="space-y-3">
        <h2 className={settingsLabel}>Connect Claude, ChatGPT or Gemini</h2>
        <p className={cn(settingsHint, "!mt-1.5")}>Add Zephyrly inside the app, and sign in there.</p>
        {!isBasic && mcpUrl && <SignInApps mcpUrl={mcpUrl} />}
      </div>

      <div id="set-token" className="space-y-3">
        {isBasic ? (
          <PlusPrompt feature="Connecting AI apps" detail="Claude, ChatGPT, Gemini, local models and Siri." />
        ) : (
          <>
            <div className="ds-list">
              <button
                type="button"
                aria-expanded={byHand}
                onClick={() => setByHand((was) => !was)}
                className="flex min-h-[3.25rem] w-full items-center justify-between gap-4 bg-surface-card px-4 py-2.5 text-left text-sm font-medium text-ink-900 dark:text-ink-100"
              >
                Set up an app yourself
                <ChevronDown aria-hidden="true" className={cn("h-4 w-4 shrink-0 text-ink-500 dark:text-ink-400", byHand && "rotate-180")} />
              </button>
            </div>
            {/* A token just made stays in sight: it is shown only once. */}
            {(byHand || created) && (
              <>
                <p className={settingsHint}>
                  With a token you make here: for apps you set up yourself, and Siri through Shortcuts.
                </p>
                {created ? (
                  <NewToken created={created} onDone={() => setCreated(null)} />
                ) : (
                  <form onSubmit={create} className="space-y-3">
                    <Input
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="Name it, e.g. Claude Code"
                      maxLength={100}
                      aria-label="Token name"
                      data-testid="ai-token-label"
                    />
                    <label className="flex items-center gap-2.5 text-sm text-ink-700 dark:text-ink-200">
                      <Checkbox checked={allowChanges} onCheckedChange={setAllowChanges} aria-label="Allow changes to tasks" data-testid="ai-token-allow-changes" />
                      Allow changes to tasks
                    </label>
                    <Button type="submit" className="w-full" disabled={!online || creating || !label.trim()} data-testid="ai-token-create">
                      {creating ? "Making the token…" : "Create token"}
                    </Button>
                    {createError && <p className="text-xs text-red-600 dark:text-red-400">{createError}</p>}
                  </form>
                )}
              </>
            )}
          </>
        )}
      </div>

      <div id="set-ai-changes" className="space-y-3">
        <h2 className={settingsLabel}>Recent changes by AI apps</h2>
        {activity.length === 0 ? (
          <p className={cn(settingsHint, "!mt-1.5")}>No changes yet.</p>
        ) : (
          byDay(activity).map((group) => (
            <div key={group.day} className="space-y-1.5">
              <p className="text-xs font-medium text-ink-500 dark:text-ink-400">{group.day}</p>
              <Card>
                <ul className="divide-y divide-ink-100 dark:divide-night-line">
                  {group.entries.map((entry) => (
                    <ActivityRow key={entry.id} entry={entry} online={online} onUndone={load} />
                  ))}
                </ul>
              </Card>
            </div>
          ))
        )}
      </div>
    </>
  );
}
