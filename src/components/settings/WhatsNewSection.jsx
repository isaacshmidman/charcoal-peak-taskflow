// @ts-nocheck
/**
 * @file Settings → What's new: a few plain lines for each round of changes,
 * newest first. Read when wanted; nothing ever pops up.
 */
import { SettingsSection } from "./parts";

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

export default function WhatsNewSection() {
  return ROUNDS.map(({ when, lines }) => (
    <SettingsSection key={when} label={when}>
      <ul className="ds-list">
        {lines.map((line) => (
          <li key={line} className="px-4 py-3 text-sm text-ink-900 dark:text-ink-100">{line}</li>
        ))}
      </ul>
    </SettingsSection>
  ));
}
