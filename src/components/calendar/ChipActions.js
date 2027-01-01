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
