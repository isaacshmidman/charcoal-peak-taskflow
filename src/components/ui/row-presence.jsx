// @ts-nocheck
import { Children, useReducer } from "react";
import { AnimatePresence } from "framer-motion";

/**
 * AnimatePresence for a list of rows that can come straight back (Undo).
 *
 * On its own it can lose one. When a row's way out ends, AnimatePresence
 * queues "draw the list without it". If the row is put back before React
 * gets to that, which a quick Undo can do, the row is drawn and then the
 * queued list takes it away again: it is counted in the heading and is
 * nowhere to be seen until something else changes. So once every way out
 * has ended, the list is looked at once more.
 *
 * @param {import("react").PropsWithChildren<import("framer-motion").AnimatePresenceProps>} props
 */
export function RowPresence({ children, onExitComplete, ...props }) {
  const [, lookAgain] = useReducer((n) => n + 1, 0);
  return (
    <AnimatePresence {...props} onExitComplete={() => { lookAgain(); onExitComplete?.(); }}>
      {/* A new array each time, or AnimatePresence sees nothing to look at. */}
      {Children.toArray(children)}
    </AnimatePresence>
  );
}
