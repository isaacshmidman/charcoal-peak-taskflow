// @ts-check
/**
 * @file What a chip on the calendar can ask of the page it is on, so the
 * views in between don't have to carry it down. Without a page to answer
 * (a test, the earlier design) a chip simply doesn't offer it.
 */
import { createContext } from "react";

/** @type {import("react").Context<null | ((task: any, by: { days?: number, minutes?: number }) => void)>} */
export const ChipActions = createContext(/** @type {any} */ (null));
