// @ts-check
/**
 * @file A small menu that opens where you right-press (or beside the focused
 * thing, by the Menu key or Shift+F10), made from the app's own dropdown.
 *
 *   const menu = usePointMenu();
 *   <li onContextMenu={menu.onContextMenu}>…</li>
 *   <PointMenu menu={menu} label="Buy milk">
 *     <DropdownMenuItem onSelect={…}>Open</DropdownMenuItem>
 *   </PointMenu>
 *
 * Words being typed in, links and pictures keep the browser's own menu.
 */
import React, { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** @typedef {{ x: number, y: number }} Point */

export function usePointMenu() {
  const [at, setAt] = useState(/** @type {Point | null} */ (null));
  const from = useRef(/** @type {HTMLElement | null} */ (null));
  const onContextMenu = useCallback((/** @type {React.MouseEvent<HTMLElement>} */ e) => {
    const on = /** @type {HTMLElement} */ (e.target);
    if (e.shiftKey && e.button === 2) return; // Shift asks for the browser's own
    if (on.closest("input:not([type='checkbox']), textarea, [contenteditable='true'], a[href^='http'], img")) return;
    if (window.getSelection()?.toString()) return;
    e.preventDefault();
    e.stopPropagation();
    from.current = /** @type {HTMLElement | null} */ (document.activeElement);
    // The Menu key sends no place worth using: the middle of the thing does.
    const box = on.getBoundingClientRect();
    setAt(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: box.left + 24, y: box.bottom });
  }, []);
  const close = useCallback(() => setAt(null), []);
  return { at, close, onContextMenu, from };
}

/** @param {{ menu: ReturnType<typeof usePointMenu>, label: string, children: React.ReactNode }} props */
export default function PointMenu({ menu, label, children }) {
  if (!menu.at) return null;
  return (
    <DropdownMenu open onOpenChange={(open) => { if (!open) menu.close(); }} modal={false}>
      {/* Out on the body: inside a row that is moved by a transform, "fixed" would count from the row. */}
      {createPortal(
        <DropdownMenuTrigger asChild>
          <span aria-hidden="true" className="pointer-events-none fixed h-0 w-0" style={{ left: menu.at.x, top: menu.at.y }} />
        </DropdownMenuTrigger>,
        document.body,
      )}
      <DropdownMenuContent
        align="start"
        sideOffset={4}
        aria-label={label}
        className="min-w-[200px]"
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => { e.preventDefault(); menu.from.current?.focus?.({ preventScroll: true }); }}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
