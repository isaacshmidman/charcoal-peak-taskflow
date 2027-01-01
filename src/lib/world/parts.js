// @ts-check
/**
 * @file What can be done on the mountain besides looking round it, and the
 * address of each. They are all the one page (pages/Mountain.jsx):
 *
 *   ?climb=<task>          climb one task, with a clock; empty, pick one
 *   ?view=today            stand on today's way up
 *   ?view=top              stand on the summit
 *   ?view=camp             the end of the day, by the fire
 *   ?view=range            the lookout: every day so far
 *   ?view=training          the clearing: breathing, to settle or get ready
 *   ?view=expeditions      the guides' board; &new=<tag> plans another
 *   ?to=<expedition>       one expedition, on its own mountain
 */
export const MOUNTAIN_PATH = "/Mountain";

/** @param {string} [id]  a task's; without one it asks which */
export const climbPath = (id = "") => `${MOUNTAIN_PATH}?climb=${encodeURIComponent(id)}`;
export const TODAY_PATH = `${MOUNTAIN_PATH}?view=today`;
export const TOP_PATH = `${MOUNTAIN_PATH}?view=top`;
export const CAMP_PATH = `${MOUNTAIN_PATH}?view=camp`;
export const RANGE_PATH = `${MOUNTAIN_PATH}?view=range`;
export const TRAINING_PATH = `${MOUNTAIN_PATH}?view=training`;
export const BOARD_PATH = `${MOUNTAIN_PATH}?view=expeditions`;
/** @param {string} name */
export const expeditionPath = (name) => `${MOUNTAIN_PATH}?to=${encodeURIComponent(name)}`;
/**
 * To breathe for a while first.
 * @param {{ breathe?: string, then?: string }} about  `breathe`: the exercise to suggest. `then`: the task to go back to climbing
 */
export function breathePath({ breathe = "", then = "" }) {
  return `${TRAINING_PATH}${breathe ? `&breathe=${encodeURIComponent(breathe)}` : ""}${then ? `&then=${encodeURIComponent(then)}` : ""}`;
}
/** Setting off, with a tag's name written in already. @param {string} [tag] */
export const setOffPath = (tag = "") => `${BOARD_PATH}&new=${encodeURIComponent(tag)}`;

/** @typedef {"" | "climb" | "today" | "top" | "camp" | "range" | "training" | "expeditions" | "way"} Part */

/** Which part an address is, and of what. @param {URLSearchParams} params @returns {{ part: Part, of: string }} */
export function partOf(params) {
  if (params.has("climb")) return { part: "climb", of: params.get("climb") || "" };
  if (params.get("to")) return { part: "way", of: params.get("to") || "" };
  const view = params.get("view") || "";
  return ["today", "top", "camp", "range", "training", "expeditions"].includes(view) ? { part: /** @type {Part} */ (view), of: "" } : { part: "", of: "" };
}

/** The parts with a panel of their own at the side; the others are somewhere to stand. @param {string} part */
export const hasPanel = (part) => ["climb", "camp", "range", "training", "expeditions", "way"].includes(part);

/**
 * Where an address from before all of this was one mountain leads now, so
 * bookmarks and links in notes go on working.
 * @param {string} pathname  /Climb or /Expeditions
 * @param {string} search
 */
export function movedTo(pathname, search) {
  const params = new URLSearchParams(search);
  if (pathname.toLowerCase().startsWith("/expeditions")) {
    if (params.get("to")) return expeditionPath(params.get("to") || "");
    return params.has("new") ? setOffPath(params.get("new") || "") : BOARD_PATH;
  }
  const view = params.get("view");
  if (view === "wall") return climbPath(params.get("task") || "");
  return view === "camp" ? CAMP_PATH : view === "range" ? RANGE_PATH : TODAY_PATH;
}
