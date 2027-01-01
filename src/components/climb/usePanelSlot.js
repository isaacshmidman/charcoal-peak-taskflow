// @ts-check
/**
 * @file A place for something of ours inside one of the mountain's panels
 * (components/world/parts), which are drawn on their own and late. The
 * element is made once the panel is there, put where asked, and taken away
 * with it.
 */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { MOUNTAIN_PATH } from "@/lib/world/parts";

/**
 * @param {string} panel  selector of the panel, or of a part of it
 * @param {(inside: Element, slot: HTMLElement) => void} put  where in it the slot goes
 * @returns {HTMLElement | null}  to portal into, or null while there is no such panel
 */
export function usePanelSlot(panel, put) {
  const here = useLocation().pathname === MOUNTAIN_PATH;
  const [slot, setSlot] = useState(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    if (!here) return undefined;
    const made = document.createElement("div");
    const look = () => {
      const inside = document.querySelector(panel);
      if (!inside) { made.remove(); setSlot(null); return; }
      if (inside.contains(made)) return;
      put(inside, made);
      setSlot(made);
    };
    look();
    const watcher = new MutationObserver(look);
    watcher.observe(document.body, { childList: true, subtree: true });
    return () => { watcher.disconnect(); made.remove(); setSlot(null); };
  // `put` only says where, and is written in place each time.
  }, [here, panel]);
  return here ? slot : null;
}
