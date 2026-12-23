// @ts-check
/**
 * @file Going from one page to another is going somewhere: the places are
 * in a row across the land, in the order of the navigation, and the land
 * slides past the way you went, the near hills fast and the far ones
 * hardly at all. Only the picture moves; the page's words are there at once.
 */
import { NAV_LABELS, readNavOrder, TASK_VIEWS } from "@/lib/navigation";

/** Where a page is along the way. Its own places in order, then what is behind More, then Settings at the end. @param {string} path */
export function placeAlong(path) {
  const order = readNavOrder();
  const view = TASK_VIEWS.findIndex((v) => v.path === path);
  // Completed is one of the ways to look at Tasks: a step on from the others.
  if (view >= 0) return order.indexOf("/Active") + view * 0.2;
  const at = order.indexOf(path);
  if (at >= 0) return at;
  return Object.keys(NAV_LABELS).length + ["/Climb", "/Expeditions", "/RecentlyDeleted", "/Settings"].indexOf(path) + 1;
}

/**
 * Which way the land comes in from: 1 from the right (you went on), -1 from
 * the left (you came back), 0 on arriving.
 * @param {string | null} from @param {string} to
 */
export const wayFrom = (from, to) => (from == null || from === to ? 0 : Math.sign(placeAlong(to) - placeAlong(from)) || 1);

/** The way last gone, for what arrives with a page. */
let way = 0;
export const lastWay = () => way;

/**
 * Set off: pages that open from now on come in from that side, and the
 * land behind them slides past.
 * @param {number} next
 */
export function travel(next) {
  way = next;
  const root = document.documentElement;
  root.style.setProperty("--travel", String(next));
  if (!next || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  root.querySelectorAll("[data-testid=scenery] [data-slides]").forEach((hill) => {
    hill.animate?.(
      [{ transform: `translateX(${next * Number(hill.getAttribute("data-slides"))}px)` }, { transform: "none" }],
      { duration: 900, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
  });
}
