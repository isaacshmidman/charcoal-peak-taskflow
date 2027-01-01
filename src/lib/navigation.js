import { climbShown } from "./climb/shown.js";

/**
 * The app's map. Five places in the navigation; the board and the list of
 * finished tasks are two more ways of looking at Tasks, not places of
 * their own, so they sit behind a switch at the top of the Tasks page.
 */
export const VALID_NAV_ROUTES = ["/Home", "/Today", "/Calendar", "/Active", "/Notes"];

/** Where the app opens for someone who never chose a page. */
export const FALLBACK_ROUTE = "/Home";

export const DEFAULT_NAV_ORDER = [...VALID_NAV_ROUTES];

/** What each page is called, wherever it is named. */
export const NAV_LABELS = {
  "/Home": "Home",
  "/Today": "Today",
  "/Calendar": "Calendar",
  "/Active": "Tasks",
  "/Notes": "Notes",
  "/Groupings": "Tasks: board",
  "/Completed": "Tasks: completed",
  "/Mountain": "The mountain",
};

/**
 * How a person gets around (Settings → Appearance): from the mountain
 * (pages/Mountain.jsx), which has every page on it, or by the links along
 * the top of the page and the phone's tabs.
 */
export const GETTING_AROUND_KEY = "gettingAround";
export const MOUNTAIN = "/Mountain";

/** @returns {"mountain" | "links"} */
export const gettingAround = () => (read(GETTING_AROUND_KEY) === "links" ? "links" : "mountain");

/** @param {"mountain" | "links"} how */
export function saveGettingAround(how) {
  try { window.localStorage.setItem(GETTING_AROUND_KEY, how); } catch { /* storage refused: it stays as it was */ }
  window.dispatchEvent(new Event("navOrderChanged"));
}

/** The three views of Tasks, in the order the switch shows them. */
export const TASK_VIEWS = [
  { path: "/Active", label: "List" },
  { path: "/Groupings", label: "Board" },
  { path: "/Completed", label: "Completed" },
];

/**
 * Tasks opens in whichever of its views the person chose (Settings →
 * Appearance), kept on this device like the rest of Appearance.
 */
export const TASKS_VIEW_KEY = "defaultTasksView";
export const TASKS_VIEW_OPTIONS = [
  { value: "list", label: "List", path: "/Active" },
  { value: "board", label: "Board", path: "/Groupings" },
  { value: "completed", label: "Completed", path: "/Completed" },
];

/**
 * The view Tasks was last looked at in, the list or the board: "Tasks" leads
 * back to it. Completed is looked at and left, so it isn't kept.
 */
export const LAST_TASKS_VIEW_KEY = "lastTasksView";
const KEPT_VIEWS = ["/Active", "/Groupings"];

/** @param {string} pathname  the page now open */
export function rememberTasksView(pathname) {
  if (!KEPT_VIEWS.includes(pathname) || read(LAST_TASKS_VIEW_KEY) === pathname) return;
  try { window.localStorage.setItem(LAST_TASKS_VIEW_KEY, pathname); } catch { /* the chosen view, then */ }
  window.dispatchEvent(new Event("navOrderChanged"));
}

/** @param {unknown} value @returns {"list" | "board" | "completed"} */
export function sanitizeTasksView(value) {
  return /** @type {any} */ (TASKS_VIEW_OPTIONS.find((option) => option.value === value)?.value || "list");
}

/** A storage that may be missing or refuse (private windows): read as null. */
function read(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Pages someone can turn off (Settings → Appearance → Places and views):
 * every place, and each of the three views of Tasks. A page that is off
 * leaves the navigation, the phone's tabs and More, the command palette,
 * the keyboard's "go to" keys and the start-page choices. It still opens
 * from a link (a Home block's "Open in Calendar", a bookmark), because a
 * link that stopped working would be a broken link, not a preference.
 *
 * Tasks is on while any of its views is on, and leads to the first of
 * them that is. At least one page always stays on.
 */
export const HIDEABLE_VIEWS = ["/Home", "/Today", "/Calendar", "/Active", "/Groupings", "/Completed", "/Notes"];
export const HIDDEN_VIEWS_KEY = "hiddenViews";

/**
 * The pages that are off, cleaned up: known pages only, once each. A list
 * that would turn everything off (hand-edited, or from a newer version)
 * turns nothing off instead.
 * @param {unknown} value
 * @returns {string[]}
 */
export function sanitizeHiddenViews(value) {
  if (!Array.isArray(value)) return [];
  const hidden = [...new Set(value.filter((path) => HIDEABLE_VIEWS.includes(path)))];
  return hidden.length >= HIDEABLE_VIEWS.length ? [] : hidden;
}

/** @returns {string[]} */
export function readHiddenViews() {
  try {
    return sanitizeHiddenViews(JSON.parse(read(HIDDEN_VIEWS_KEY) || "[]"));
  } catch {
    return [];
  }
}

/**
 * Keep which pages are off, and tell the navigation so it follows at once.
 * Refuses (keeps the old list) a change that would turn everything off.
 * @param {string[]} hidden
 * @returns {string[]} what is now off
 */
export function saveHiddenViews(hidden) {
  const wanted = [...new Set((Array.isArray(hidden) ? hidden : []).filter((path) => HIDEABLE_VIEWS.includes(path)))];
  if (wanted.length >= HIDEABLE_VIEWS.length) return readHiddenViews();
  const clean = sanitizeHiddenViews(wanted);
  try {
    window.localStorage.setItem(HIDDEN_VIEWS_KEY, JSON.stringify(clean));
  } catch { /* storage refused: the choice lasts for this visit only */ }
  window.dispatchEvent(new Event("navOrderChanged"));
  return clean;
}

/**
 * Whether one page is on. For the views of Tasks this is the view itself:
 * "/Active" here is the list.
 * @param {string} path
 * @param {string[]} [hidden]
 */
export function isViewShown(path, hidden = readHiddenViews()) {
  return !hidden.includes(path);
}

/** The views of Tasks that are on, in the switch's order. @param {string[]} [hidden] */
export function shownTaskViews(hidden = readHiddenViews()) {
  return TASK_VIEWS.filter((view) => isViewShown(view.path, hidden));
}

/**
 * Whether a place belongs in the navigation. Tasks does while any of its
 * views is on; every other place is a single page.
 * @param {string} path
 * @param {string[]} [hidden]
 */
export function isPlaceShown(path, hidden = readHiddenViews()) {
  if (path === "/Active") return shownTaskViews(hidden).length > 0;
  if (path === MOUNTAIN) return gettingAround() === "mountain";
  return isViewShown(path, hidden);
}

/**
 * Whether a "go to" (the command palette, the keyboard's g-keys) is
 * offered for a page: never for one that is off. "/Active" there means
 * Tasks, the place. Pages that can't be turned off always are.
 * @param {string} path
 * @param {string[]} [hidden]
 */
export function isGoToShown(path, hidden = readHiddenViews()) {
  // The climb has a switch of its own (lib/climb/shown.js).
  if (path.startsWith("/Mountain?")) return climbShown();
  if (!HIDEABLE_VIEWS.includes(path)) return true;
  return isPlaceShown(path, hidden);
}

/** The person's order of places, from this device. */
export function readNavOrder() {
  try {
    const saved = read("navOrder");
    if (saved) return sanitizeNavOrder(JSON.parse(saved));
  } catch { /* unreadable: the default order */ }
  return DEFAULT_NAV_ORDER;
}

/**
 * The places in the navigation: the person's order, without the ones
 * that are off.
 * @param {string[]} [order]
 * @param {string[]} [hidden]
 */
export function shownPlaces(order = readNavOrder(), hidden = readHiddenViews()) {
  return order.filter((path) => isPlaceShown(path, hidden));
}

/**
 * The page the app opens on, and the view Tasks opens in.
 *
 * The opening page used to be able to name the board or Completed
 * directly. Now it names a place, and Tasks has its own setting; an old
 * choice of "Tasks: board" reads as "Tasks, opening as the board" unless
 * a view has been chosen since.
 * @returns {{ start: string, tasksView: "list" | "board" | "completed" }}
 */
export function readStartSettings() {
  const kept = read("defaultNav");
  // Never chosen: the mountain, for someone who gets around by it.
  const saved = sanitizeNavRoute(kept || (gettingAround() === "mountain" ? MOUNTAIN : null));
  const start = navRouteFor(saved);
  const chosen = read(TASKS_VIEW_KEY);
  const fromOld = TASKS_VIEW_OPTIONS.find((option) => option.path === saved)?.value;
  return { start, tasksView: sanitizeTasksView(chosen || fromOld) };
}

/**
 * Keep a choice of opening page and of Tasks' view. The page is always
 * saved as a place, so an old "Tasks: board" is tidied the first time
 * either is changed. Tells the navigation so its links follow at once.
 * @param {{ start?: string, tasksView?: string }} change
 */
export function saveStartSettings(change) {
  const now = readStartSettings();
  const start = navRouteFor(sanitizeNavRoute(change.start ?? now.start));
  const tasksView = sanitizeTasksView(change.tasksView ?? now.tasksView);
  try {
    window.localStorage.setItem("defaultNav", start);
    window.localStorage.setItem(TASKS_VIEW_KEY, tasksView);
    // A view just chosen in Settings is where Tasks opens next.
    if (change.tasksView) window.localStorage.removeItem(LAST_TASKS_VIEW_KEY);
  } catch { /* storage refused: the choice lasts for this visit only */ }
  window.dispatchEvent(new Event("navOrderChanged"));
  return { start, tasksView };
}

/**
 * The address of Tasks: the list or the board, whichever was looked at last;
 * before either has been, the view chosen for it in Settings. If that view
 * is off, the first of its views that is on.
 */
export function tasksPath() {
  const { tasksView } = readStartSettings();
  const last = read(LAST_TASKS_VIEW_KEY);
  const hidden = readHiddenViews();
  const chosen = (last && KEPT_VIEWS.includes(last) && isViewShown(last, hidden) && last)
    || TASKS_VIEW_OPTIONS.find((option) => option.value === tasksView)?.path || "/Active";
  if (isViewShown(chosen, hidden)) return chosen;
  return shownTaskViews(hidden)[0]?.path || chosen;
}

/**
 * Where a place in the navigation leads: itself, except Tasks, which
 * leads to the view it is set to open in.
 * @param {string} path
 */
export function placePath(path) {
  return path === "/Active" ? tasksPath() : path;
}

/**
 * Where a tag in the navigation leads from outside Tasks: the tag's open
 * tasks, on the board for someone who opens Tasks as the board and on
 * the list otherwise (a tag's count is of open tasks, so never Completed).
 */
export function tagsPath() {
  const hidden = readHiddenViews();
  const preferred = tasksPath() === "/Groupings" ? "/Groupings" : "/Active";
  if (isViewShown(preferred, hidden)) return preferred;
  return preferred === "/Active" ? "/Groupings" : "/Active";
}

/**
 * Whether tags belong in the navigation: a tag opens its open tasks on the
 * list or the board, so with both of those off there is nowhere to show them.
 */
export function tagsShown(hidden = readHiddenViews()) {
  return isViewShown("/Active", hidden) || isViewShown("/Groupings", hidden);
}

/**
 * The place the app opens on: the chosen one, or, if it is off, the first
 * place in the navigation (so turning Home off moves the start along).
 */
export function startPlace() {
  const { start } = readStartSettings();
  return isPlaceShown(start) ? start : shownPlaces()[0] || start;
}

/** The address the app opens on. */
export function startPath() {
  return placePath(startPlace());
}

/** Pages the app may open on: every place, and the two other task views. */
export const VALID_DEFAULT_ROUTES = [MOUNTAIN, ...VALID_NAV_ROUTES, "/Groupings", "/Completed"];

/**
 * The navigation entry a page belongs to: the board and Completed light up
 * Tasks.
 * @param {string} pathname
 */
export function navRouteFor(pathname) {
  return TASK_VIEWS.some((view) => view.path === pathname) ? "/Active" : pathname;
}

/**
 * A path inside the app taken from a link's next= value, or null. Only
 * this site's own pages, and never a path the router would read as
 * another site: "//evil.com" (or "/\\evil.com", which URLs turn into it)
 * would send someone already signed in straight to a look-alike page.
 * @param {unknown} raw
 * @param {string} [origin]
 * @returns {string | null}
 */
export function safeInAppPath(raw, origin = window.location.origin) {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return null;
    const path = `${url.pathname}${url.search}${url.hash}`;
    if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return null;
    return path;
  } catch {
    return null;
  }
}

/**
 * @param {unknown} route
 */
export function sanitizeNavRoute(route) {
  return typeof route === "string" && VALID_DEFAULT_ROUTES.includes(route) ? route : FALLBACK_ROUTE;
}

/**
 * @param {unknown} order
 */
export function sanitizeNavOrder(order) {
  /** @type {string[]} */
  const normalized = Array.isArray(order) ? order.filter((path) => VALID_NAV_ROUTES.includes(path)) : [];
  const deduped = [...new Set(normalized)];

  // A place added since the order was saved goes where it sits by
  // default: straight after the place it follows there (first, if it
  // leads). So Home, new in November 2026, arrives at the top of an
  // order saved before it existed rather than at the bottom.
  DEFAULT_NAV_ORDER.forEach((path, index) => {
    if (deduped.includes(path)) return;
    const after = index === 0 ? -1 : deduped.indexOf(DEFAULT_NAV_ORDER[index - 1]);
    deduped.splice(after + 1, 0, path);
  });

  return deduped;
}
