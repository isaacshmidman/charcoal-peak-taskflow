// @ts-check
/**
 * @file Every section of Settings that has an address of its own,
 * `/Settings?section=<id>`, with the plain words people type when they are
 * looking for it (the big search reads them).
 */

/** @type {{ id: string, label: string, words: string[] }[]} */
export const SETTINGS_SECTIONS = [
  { id: "appearance", label: "Appearance", words: ["theme", "dark mode", "light mode", "colour", "color", "text size", "font", "bigger words", "rows", "compact", "week starts on", "monday", "sunday", "shortcuts", "keys", "keyboard", "start page", "tabs", "order of places", "hide a page", "design", "dog", "climber", "weather"] },
  { id: "tasks", label: "Tasks and Notes", words: ["priority", "priorities", "tags", "rename tag", "delete tag", "labels"] },
  { id: "notifications", label: "Notifications", words: ["reminders", "alerts", "push", "sound", "vibrate", "snooze", "test"] },
  { id: "calendars", label: "Calendars", words: ["google", "apple", "icloud", "sync", "connect calendar", "disconnect", "default calendar"] },
  { id: "connected", label: "Connected apps", words: ["ai", "claude", "chatgpt", "gemini", "siri", "token", "mcp", "api"] },
  { id: "files", label: "Files", words: ["attachments", "storage", "space", "uploads", "photos"] },
  { id: "export", label: "Export & restore", words: ["export", "import", "backup", "download", "zip", "restore"] },
  { id: "plus", label: "Zephyrly Plus", words: ["upgrade", "pay", "price", "billing", "subscription"] },
  { id: "devices", label: "Signed-in devices", words: ["password", "security", "sessions", "sign out", "log out", "account", "wifi"] },
  { id: "whats-new", label: "What's new", words: ["version", "changes", "updates", "release notes"] },
];

/**
 * @param {string} [id] a section's id; none is the list of settings
 * @param {Record<string, string>} [more] e.g. `{ tag: "work" }`, or `{ part: "places" }` to scroll to it
 */
export function settingsPath(id, more = {}) {
  if (!id) return "/Settings";
  return `/Settings?${new URLSearchParams({ section: id, ...more })}`;
}
