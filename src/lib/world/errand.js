// @ts-check
/**
 * @file The mountain (components/world) and the paper map (components/map)
 * telling each other things: where on the mountain you are, and, when the
 * map is unfolded up there, where you pressed. Kept apart from both, so
 * neither has to load the other.
 */

/** @type {{ where: () => string, go: (id: string) => boolean } | null} */
let mountain = null;

/** The mountain is on the screen. @param {NonNullable<typeof mountain>} it @returns {() => void} what to call when it no longer is */
export function onMountain(it) {
  mountain = it;
  return () => { if (mountain === it) mountain = null; };
}

/** The place you are at on the mountain, or "" when you aren't on it. */
export const whereOnMountain = () => mountain?.where() || "";

/** Go to a place on the mountain. False when that isn't where you are, or it isn't there. @param {string} id */
export const sendOnMountain = (id) => Boolean(mountain?.go(id));
