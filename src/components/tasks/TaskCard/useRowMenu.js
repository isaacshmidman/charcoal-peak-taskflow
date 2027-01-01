// @ts-check
/**
 * @file The right-press menu's opening, for a row: PointMenu's own rules, and
 * two more for rows. A finger held still chooses the row where choosing is to
 * be had, so it opens nothing there; and a press in a pop-up that hangs off
 * the row is not a press on the row.
 */
import { useState } from "react";
import { usePointMenu } from "@/components/PointMenu";

/**
 * @param {{ held?: boolean }} [options]  `held`: a long press means something else here
 */
export function useRowMenu({ held = false } = {}) {
  const menu = usePointMenu();
  // Once used it stays mounted, for a question it may go on to ask.
  const [used, setUsed] = useState(false);
  /** @param {React.MouseEvent<HTMLElement>} e */
  const onContextMenu = (e) => {
    if (!e.currentTarget.contains(/** @type {Node} */ (e.target))) return;
    const native = /** @type {any} */ (e.nativeEvent);
    if (held && native.pointerType === "touch") return;
    menu.onContextMenu(e);
    if (e.isDefaultPrevented()) setUsed(true);
  };
  return { menu, used, onContextMenu };
}
