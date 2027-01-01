// @ts-nocheck
/**
 * @file Settings → What's new: a few plain lines for each round of changes,
 * newest first. Read when wanted; nothing ever pops up. At the foot,
 * "Something not right?": what whoever helps would ask, ready to paste.
 */
import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import { sayDateTime } from "@/lib/clock";
import { LAST_TROUBLE_KEY } from "@/lib/report-error";
import { SettingsSection, settingsHint } from "./parts";

const ROUNDS = [
  {
    when: "December 2026",
    lines: [
      "Undo is there for ticking, moving and deleting, and messages stay long enough to read.",
      "Pressing Back closes what you opened and keeps you on the page.",
      "Search everything also finds finished tasks, events, tags and settings.",
      "Choose several tasks and finish, move or delete them together.",
      "Notes can be pinned, copied and linked to.",
      "Drag across empty hours in the calendar to make a task that long, and choose which day your week starts on.",
      "Appearance has text size, closer rows and a switch for single-key shortcuts.",
      "Tags can be renamed and merged, and every task follows.",
    ],
  },
];

/** Which build this is, which browser, and the last thing that broke here. */
export function troubleReport() {
  let last = "none noted";
  try {
    const kept = JSON.parse(window.localStorage.getItem(LAST_TROUBLE_KEY) || "null");
    if (kept?.message) {
      const when = new Date(kept.at);
      last = `${when.toLocaleDateString(undefined, { month: "short", day: "numeric" })} at ${sayDateTime(when)} on ${kept.page}: ${kept.message}`;
    }
  } catch { /* unreadable: none */ }
  return [
    `Zephyrly version: ${import.meta.env.VITE_BUILD_ID || import.meta.env.MODE}`,
    `Browser: ${navigator.userAgent}`,
    `Last trouble: ${last}`,
  ].join("\n");
}

function SomethingNotRight() {
  const { appPublicSettings } = useAuth();
  const email = appPublicSettings?.support_email;
  const [said, setSaid] = useState("");
  // Shown only when the browser won't copy for them.
  const [text, setText] = useState("");
  const copy = async () => {
    const report = troubleReport();
    try {
      await navigator.clipboard.writeText(report);
      setText("");
      setSaid("Copied. Paste it into your message.");
    } catch {
      setText(report);
      setSaid("Select the words below and copy them.");
    }
  };
  return (
    <SettingsSection id="set-trouble" label="Something not right?">
      <div className="space-y-2">
        <Button type="button" variant="outline" className="w-full gap-2" onClick={copy}>
          <Copy className="h-4 w-4" />
          Copy version, browser and last trouble
        </Button>
        <p role="status" className={settingsHint}>{said}</p>
        {text && <pre className="select-all whitespace-pre-wrap break-all rounded-lg border border-border-hairline px-3 py-2 text-xs">{text}</pre>}
        {email && (
          <p className="px-1 text-sm text-ink-700 dark:text-ink-200">
            Write to <a href={`mailto:${email}`} className="underline underline-offset-2">{email}</a>.
          </p>
        )}
      </div>
    </SettingsSection>
  );
}

export default function WhatsNewSection() {
  return (
    <>
      {ROUNDS.map(({ when, lines }) => (
        <SettingsSection key={when} label={when}>
          <ul className="ds-list">
            {lines.map((line) => (
              <li key={line} className="px-4 py-3 text-sm text-ink-900 dark:text-ink-100">{line}</li>
            ))}
          </ul>
        </SettingsSection>
      ))}
      <SomethingNotRight />
    </>
  );
}
