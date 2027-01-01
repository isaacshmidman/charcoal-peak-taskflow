// @ts-check
/**
 * @file Every section of Settings that has an address of its own,
 * `/Settings?section=<id>`, and every single setting, each by the name it
 * has on screen with the plain words people type for it. Settings' search
 * and the big search both read this one list.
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

/**
 * @typedef {{ label: string, section: string, part?: string, fallback?: string, words: string }} SettingItem
 * `part` is the element's id on that page; `fallback` is lit when the part
 * isn't shown just now (reminders off, say). `section` "" is Settings itself.
 */

/** @param {string} section @returns {(label: string, part: string, words: string, fallback?: string) => SettingItem} */
const on = (section) => (label, part, words, fallback) => ({ label, section, part, words, fallback });
const look = on("appearance");
const tags = on("tasks");
const bell = on("notifications");
const arriving = on("advancedNotifications");
const calendars = on("calendars");
const apps = on("connected");

/** Every single setting, for the search at the top of Settings. @type {SettingItem[]} */
export const SETTINGS_ITEMS = [
  look("Theme", "set-theme", "dark mode light mode night colour color sky with the day"),
  look("Text size", "set-text-size", "font bigger larger words letters zoom read small"),
  look("Rows", "set-rows", "compact close roomy spacing dense height"),
  look("Clock", "set-clock", "24 hour 12 hour am pm time format military"),
  look("Week starts on", "set-week", "monday sunday saturday first day calendar"),
  look("Single-key shortcuts", "set-keys", "keyboard keys hotkeys"),
  look("A soft sound when something's done", "set-sound", "tick audio noise volume mute quiet finish complete"),
  look("Move less", "set-motion", "motion animation animations still calm reduce movement dizzy"),
  look("Numbers in the bar", "set-numbers", "counts badges count today tasks navigation"),
  look("Get around by", "set-around", "mountain links navigation menu 3d"),
  look("Start page", "set-start", "home opens open first launch default page"),
  look("Tasks opens as", "set-tasks-view", "list board completed default view", "set-opens"),
  look("Calendar opens as", "set-calendar-view", "day week month year default view", "set-opens"),
  look("Places and views", "places", "hide show pages order navigation tabs remove turn off board completed"),
  look("Show the climb", "set-climb", "climber dog game turn off"),
  look("Weather and seasons", "set-weather", "snow rain clouds leaves"),
  look("The climber and the dog", "set-look", "jacket hat pack skin name colour color avatar", "set-climb"),
  look("Design: before the mountain", "set-design", "old look earlier version sidebar"),
  look("Put it all back to how it came", "set-reset", "reset restore defaults undo appearance original"),
  tags("Priorities", "priorities", "priority high normal low colour color flag rename"),
  tags("Tags", "tags", "labels rename merge delete unused find"),
  tags("New tag", "set-new-tag", "add create label"),
  bell("Notifications", "set-notifications", "reminders alerts push turn on off"),
  bell("Reminders on this device", "set-this-device", "allow permission phone computer push", "set-notifications"),
  bell("Send a test notification", "set-test", "try reminder ring check", "set-notifications"),
  bell("When to remind about timed tasks", "set-timed", "before minutes early reminder time", "set-notifications"),
  bell("All-day tasks reminder", "set-all-day", "morning time daily", "set-notifications"),
  bell("Missed reminders", "set-missed", "late offline", "set-notifications"),
  bell("Reminders for calendar events", "set-events", "google apple meetings", "set-notifications"),
  arriving("Keep a reminder on screen", "set-persist", "persistence stay dismiss notification"),
  arriving("Vibration", "set-vibrate", "vibrate buzz haptic notification"),
  arriving("Preview in a reminder", "set-preview", "description notification text private"),
  arriving("Mute reminder sound", "set-mute", "silent sound quiet chime notification"),
  arriving("Snooze button", "set-snooze", "later notification"),
  arriving("Mark done button", "set-done-button", "finish complete notification"),
  calendars("Connect Google or Apple Calendar", "calendar-integrations", "icloud sync disconnect default calendar"),
  calendars("Calendar order", "set-calendar-order", "hide calendar sort calendars", "calendar-integrations"),
  apps("AI apps", "set-ai", "claude chatgpt gemini connected disconnect allow changes"),
  apps("Set up an app yourself", "set-token", "connect token siri shortcuts mcp api cursor scripts"),
  apps("Recent changes by AI apps", "set-ai-changes", "undo history log"),
  on("files")("Find a file", "set-files", "attachments search download photos"),
  on("files")("Storage", "set-storage", "space room used full attachments"),
  on("export")("Export everything", "set-export", "backup download zip csv json copy last"),
  on("export")("Restore from an export", "set-restore", "import upload bring back backup"),
  on("devices")("Signed-in devices", "set-devices", "sessions security sign out phone lost password account"),
  on("devices")("Sign out everywhere else", "set-sign-out-others", "sessions security devices", "set-devices"),
  on("whats-new")("Something not right?", "set-trouble", "help support report bug problem version browser contact"),
  on("")("Log out", "set-logout", "sign out leave account"),
  { label: "Recently deleted", section: "recentlyDeleted", words: "trash bin bring back restore deleted undo" },
  { label: "Zephyrly Plus", section: "plus", words: "upgrade pay price billing subscription buy" },
  { label: "What's new", section: "whats-new", words: "version changes updates release notes" },
];

/** @param {string} words */
const wordsIn = (words) => words.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * The settings that have every typed word (as the start of a word of theirs),
 * those named for it first.
 * @param {string} typed
 */
export function findSettings(typed) {
  const wanted = wordsIn(typed);
  if (!wanted.length) return [];
  /** @param {string[]} has */
  const all = (has) => wanted.every((word) => has.some((each) => each.startsWith(word)));
  return SETTINGS_ITEMS
    .map((item) => {
      const named = wordsIn(item.label);
      const rank = all(named) ? 0 : all([...named, ...wordsIn(item.words), ...wordsIn(sectionName(item.section))]) ? 1 : 2;
      return { item, rank };
    })
    .filter(({ rank }) => rank < 2)
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

/** The page a setting is on, as it is called. @param {string} id */
export function sectionName(id) {
  if (!id) return "Settings";
  if (id === "recentlyDeleted") return "Your data";
  if (id === "advancedNotifications") return "Notifications";
  return SETTINGS_SECTIONS.find((section) => section.id === id)?.label || "Settings";
}
