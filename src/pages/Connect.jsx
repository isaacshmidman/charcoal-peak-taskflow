// @ts-nocheck
/**
 * @file The consent page for "Sign in with Zephyrly": an AI app (claude.ai,
 * ChatGPT, Gemini…) sent the person here to be allowed in
 * (backend/ai/oauth.js). Reached as /connect/<id> from /api/oauth/authorize;
 * sign-in comes first if needed, and returns here (it keeps the path).
 *
 * The app's name is its own claim, so the page also says where the person
 * will be sent back to: a look-alike name can't hide that. Changes are off
 * unless ticked here, or unless this replaces a connection to the same app
 * that already had them (connecting again shouldn't quietly take them
 * away).
 */
import { useEffect, useState } from "react";
import Bridge from "@/components/sky/Bridge";
import { Ground, OpenSky, Wordmark } from "@/components/sky/Outdoors";
import { useParams } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { Checkbox } from "@/components/ui/checkbox";
import PlusPrompt from "@/components/PlusPrompt";
import { useBilling } from "@/hooks/useBilling";

const browserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

export default function Connect() {
  // AI apps are Plus: a Basic account can only say no here (and the server
  // would refuse a yes anyway).
  const { isBasic } = useBilling();
  const { requestId } = useParams();
  // loading | ready (request) | gone (message) | sending | failed (message)
  const [state, setState] = useState({ phase: "loading" });
  const [allowChanges, setAllowChanges] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient.ai
      .connectRequest(requestId)
      .then((request) => {
        if (cancelled) return;
        setAllowChanges(Boolean(request.existing?.can_write));
        setState({ phase: "ready", request });
      })
      .catch((error) => !cancelled && setState({ phase: "gone", message: error?.message || "This sign-in can't be used." }));
    return () => {
      cancelled = true;
    };
  }, [requestId]);

  const answer = async (approve) => {
    const request = state.request;
    setState({ phase: "sending", request });
    try {
      const { redirect_to } = await apiClient.ai.decide(requestId, { approve, can_write: approve && allowChanges, time_zone: browserTimeZone() });
      window.location.assign(redirect_to);
    } catch (error) {
      setState({ phase: "failed", request, message: error?.message || "That didn't go through. Start again from the app." });
    }
  };

  const request = state.request;
  const busy = state.phase === "sending";
  return (
    <Ground
      picture={
        <>
          <OpenSky size={78} top={20} bottom={52} birds={false} />
          <Bridge />
          <Wordmark className="absolute left-5 top-6 sm:left-11" />
          {request && (
            // Who is on each side of the bridge. The heading says it too.
            <p aria-hidden="true" className="absolute inset-x-0 bottom-[54%] mx-auto flex max-w-[52rem] items-end justify-between gap-6 px-5 text-xl font-semibold tracking-tight">
              <span className="min-w-0 truncate">{request.client_name}</span>
              <span className="shrink-0">Your tasks</span>
            </p>
          )}
        </>
      }
    >
        {state.phase === "loading" && <p className="text-sm text-ink-500 dark:text-ink-400">Checking this sign-in…</p>}

        {state.phase === "gone" && (
          <div data-testid="connect-gone">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink-900 dark:text-ink-100">This sign-in can't be used</h1>
            <p className="mt-3 text-base leading-6 text-ink-500 dark:text-ink-400">{state.message}</p>
          </div>
        )}

        {request && (
          <div data-testid="connect-request">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink-900 dark:text-ink-100 leading-snug break-words">
              Connect “{request.client_name}” to your Zephyrly account?
            </h1>
            <p className="mt-3 text-base leading-6 text-ink-600 dark:text-ink-300">
              It will be able to read your tasks and notes. When you're done you'll go back to{" "}
              <strong className="font-semibold text-ink-900 dark:text-ink-100" data-testid="connect-host">
                {request.redirect_host}
              </strong>
              . If that isn't the app you were using, don't allow this.
            </p>
            {request.existing && (
              <p className="mt-3 text-base leading-6 text-ink-600 dark:text-ink-300" data-testid="connect-replaces">
                This replaces the “{request.existing.label}” connection you added on{" "}
                {new Date(request.existing.created_date).toLocaleDateString(undefined, { day: "numeric", month: "long" })}, so
                it stays one connection in Settings.
              </p>
            )}

            <label className="mt-5 flex items-start gap-3 border-y border-white/15 py-3.5">
              <Checkbox
                checked={allowChanges}
                onCheckedChange={setAllowChanges}
                disabled={busy}
                aria-label="Also let it change tasks"
                data-testid="connect-allow-changes"
                className="mt-0.5"
              />
              <span className="text-base leading-5 text-ink-700 dark:text-ink-200">
                Also let it change tasks
                <span className="mt-1 block text-sm leading-5 text-ink-500 dark:text-ink-400">
                  It can't change events from your calendars or delete anything for good, and you can undo its changes in
                  Settings → Connected apps.
                </span>
              </span>
            </label>

            {state.phase === "failed" && <p className="mt-4 text-sm text-red-600 dark:text-red-300">{state.message}</p>}

            {isBasic && <PlusPrompt className="mt-5" feature="Connecting AI apps" />}

            <div className="mt-6 flex flex-wrap gap-2.5">
              {!isBasic && (
              <button
                type="button"
                data-testid="connect-allow"
                disabled={busy}
                onClick={() => answer(true)}
                className="h-12 min-w-[8rem] rounded-full bg-primary px-7 text-primary-foreground text-base font-medium hover:bg-[var(--primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {busy ? "Connecting…" : "Allow"}
              </button>
              )}
              <button
                type="button"
                data-testid="connect-deny"
                disabled={busy}
                onClick={() => answer(false)}
                className="h-12 rounded-full border-[1.5px] border-current px-6 text-ink-100 text-base font-medium hover:bg-white/10 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Don't allow
              </button>
            </div>
          </div>
        )}
    </Ground>
  );
}
