// @ts-check
/**
 * @file The single settings the big search can go to, each by the name it has
 * on screen, with the plain words people type for it. Going there scrolls to
 * that row and lights it for a moment.
 *
 * A row is found by its id, else by its name, so keep these in step with the
 * settings pages.
 */

/** @type {{ section: string, id?: string, label: string, words: string[] }[]} `id`: the row's element, when it has one */
export const SETTINGS_ROWS = [
  { section: "appearance", id: "set-theme", label: "Theme", words: ["dark mode", "light mode", "dark", "colour", "color", "with the day", "night"] },
  { section: "appearance", id: "set-text-size", label: "Text size", words: ["bigger words", "larger text", "font"] },
  { section: "appearance", id: "set-rows", label: "Rows", words: ["compact", "close rows", "roomy"] },
  { section: "appearance", id: "set-clock", label: "Clock", words: ["24 hour", "12 hour", "time format", "am pm"] },
  { section: "appearance", id: "set-week", label: "Week starts on", words: ["monday", "sunday", "saturday", "first day"] },
  { section: "appearance", id: "set-keys", label: "Single-key shortcuts", words: ["keys", "keyboard", "shortcuts"] },
  { section: "appearance", id: "set-sound", label: "A soft sound when something's done", words: ["sound", "tick sound", "mute"] },
  { section: "appearance", id: "set-motion", label: "Move less", words: ["motion", "animation", "still", "reduce motion"] },
  { section: "appearance", id: "set-numbers", label: "Numbers in the bar", words: ["counts", "badges"] },
  { section: "appearance", id: "set-around", label: "Get around by", words: ["mountain", "links", "navigation"] },
  { section: "appearance", id: "set-start", label: "Start page", words: ["open on", "first page", "home page"] },
  { section: "appearance", id: "set-tasks-view", label: "Tasks opens as", words: ["default tasks view"] },
  { section: "appearance", id: "set-calendar-view", label: "Calendar opens as", words: ["default calendar view"] },
  { section: "appearance", id: "places", label: "Places and views", words: ["order of places", "hide a page", "tabs"] },
  { section: "appearance", id: "set-climb", label: "Show the climb", words: ["mountain off", "climb"] },
  { section: "appearance", id: "set-weather", label: "Weather and seasons", words: ["weather", "snow", "rain", "seasons"] },
  { section: "appearance", id: "set-look", label: "The climber and the dog", words: ["dog", "climber", "jacket", "hat"] },
  { section: "tasks", id: "priorities", label: "Priorities", words: ["priority", "flag colour"] },
  { section: "tasks", id: "tags", label: "Tags", words: ["rename tag", "delete tag", "labels"] },
  { section: "notifications", id: "set-timed", label: "Timed tasks", words: ["reminder time", "remind me before"] },
  { section: "notifications", id: "set-all-day", label: "All-day tasks", words: ["morning reminder"] },
  { section: "notifications", id: "set-missed", label: "Missed reminders", words: ["missed"] },
  { section: "calendars", label: "Calendar order", words: ["sort calendars", "hide a calendar"] },
];

/** How long the row stays lit. */
const LIT_MS = 2200;
/** How long the page is given to show it. */
const PATIENCE_MS = 4000;

/**
 * The row (or labelled group), once it is on the page.
 * @param {{ id?: string, label: string }} row
 * @returns {HTMLElement | null}
 */
function find({ id, label }) {
  const marked = id ? document.getElementById(id) : null;
  if (marked) return marked;
  const name = [...document.querySelectorAll("#page h2, #page label, #page p, #page span")]
    .find((element) => element.textContent?.trim() === label);
  return /** @type {HTMLElement | null} */ (name?.closest(".ds-list > *") || name?.closest("section") || null);
}

/**
 * Scroll to a setting and light it, waiting for its page to arrive.
 * @param {{ id?: string, label: string }} wanted
 */
export function lightSetting(wanted) {
  const until = Date.now() + PATIENCE_MS;
  const look = () => {
    const row = find(wanted);
    if (!row) {
      if (Date.now() < until) window.setTimeout(look, 100);
      return;
    }
    // After the page has put itself at its top.
    window.setTimeout(() => {
      row.scrollIntoView?.({ block: "center" });
      const was = row.style.boxShadow;
      row.style.boxShadow = "inset 0 0 0 3px #ffc02e";
      row.dataset.lit = "true";
      window.setTimeout(() => {
        row.style.boxShadow = was;
        delete row.dataset.lit;
      }, LIT_MS);
    }, 150);
  };
  window.setTimeout(look, 100);
}
