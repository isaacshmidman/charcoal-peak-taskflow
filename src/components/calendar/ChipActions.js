import { createContext } from "react";

/**
 * What a chip can do besides open and tick, handed down by the page so it
 * need not pass through every view: `nudge(task, { days, minutes })`, the
 * keyboard's way to move one. Null where chips are not moved (the drag
 * overlay, a test).
 */
export const ChipActions = createContext(null);

/**
 * The block in the hours that a finger has chosen by holding it, which shows
 * a handle at each end: `{ id, choose(id) }`.
 */
export const ChosenBlock = createContext({ id: null, choose: () => {} });

/**
 * What a press on a chip can bring up, and which chip a search is on:
 * `peek(task, element)` the small card, `shut()` it away, `menu(task, event)`
 * the right-press menu, `found` the id of the match looked at. Null where a
 * press only opens the form.
 */
export const ChipPress = createContext(
  /** @type {null | { peek: (task: any, at: Element) => void, shut: () => void, menu: (task: any, event: any) => void, found: string | null }} */ (null),
);
