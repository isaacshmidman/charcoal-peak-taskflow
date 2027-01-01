// @ts-check
/**
 * @file The ONE global keydown listener (mounted in Layout). Parses
 * every binding and either navigates directly or emits a semantic
 * event for the active page to handle. See lib/shortcuts.js for the
 * architecture notes and guard rules.
 *
 * Bindings (all single keys are typing- and modal-guarded):
 *   1–5            → nav items in navigation order
 *   g then t/a/g/c/d/s/m → Today / All Tasks / Groupings / Calendar /
 *                        Completed / Settings / the climb
 *   n              → new task (page handles, or the form opens over the page)
 *   j k x Shift+X  → down and up a list of tasks, tick, choose (lib/row-keys.js)
 *   f              → fetch: the dog brings something to do (company/Fetch)
 *   u              → unfold the map (components/map)
 *   /              → open + focus search (page handles)
 *   ?              → the list of shortcuts
 *   z or Mod+Z     → undo what was just done, again for the one before (DeleteToast handles)
 *   Mod+Shift+Z    → do again what was just undone, where that can be done
 *   Calendar page only: d/w/m/y views, t today, ←/→ step, r sync
 *
 * n, / and Mod+K pressed while the app was still opening are pressed again
 * here once it is up (lib/early-keys.js).
 *
 * With single keys off (Settings → Appearance) no character does anything
 * by itself; Mod+K, Mod+Z, Mod+Shift+Z, Escape and the arrows still do.
 */
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { askDog } from "@/lib/climb/fetch";
import { climbShown } from "@/lib/climb/shown";
import { unfoldMap } from "@/lib/climb/unfold";
import { isGoToShown, placePath } from "@/lib/navigation";
import { readPref } from "@/lib/device-prefs";
import { newTask } from "@/lib/new-thing";
import { rowKey } from "@/lib/row-keys";
import { takeEarlyKey } from "@/lib/early-keys";
import {
  SHORTCUT_EVENTS,
  G_SEQUENCES,
  SEQUENCE_TIMEOUT_MS,
  isTypingTarget,
  isModalOpen,
  navPathForDigit,
  emitShortcut,
  emitWhenHeard,
} from "@/lib/shortcuts";

/** How long after g before the strip of letters shows, and how long it then waits. */
const STRIP_AFTER_MS = 500;
const STRIP_FOR_MS = 5000;

const CALENDAR_VIEW_KEYS = { d: "day", w: "week", m: "month", y: "year" };

export function useGlobalShortcuts() {
  const navigate = useNavigate();
  const location = useLocation();
  const [helpOpen, setHelpOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Pending `g` prefix: { until: epochMs } or null.
  const pendingGRef = useRef(null);
  const [goStrip, setGoStrip] = useState(false);
  const stripTimers = useRef([]);
  // Track the route without re-binding the listener on every navigation.
  const pathRef = useRef(location.pathname);
  pathRef.current = location.pathname;

  useEffect(() => {
    const endG = () => {
      pendingGRef.current = null;
      stripTimers.current.forEach(clearTimeout);
      stripTimers.current = [];
      setGoStrip(false);
    };
    const startG = () => {
      endG();
      pendingGRef.current = { until: Date.now() + SEQUENCE_TIMEOUT_MS };
      stripTimers.current = [
        setTimeout(() => {
          // Time to read it.
          pendingGRef.current = { until: Date.now() + STRIP_FOR_MS };
          setGoStrip(true);
        }, STRIP_AFTER_MS),
        setTimeout(endG, STRIP_AFTER_MS + STRIP_FOR_MS),
      ];
    };

    /** @param {KeyboardEvent} e */
    const onKeyDown = (e) => {
      if (e.defaultPrevented) return;
      // No Alt combos (OS/browser menus, AltGr typing on EU layouts).
      if (e.altKey) return;

      const mod = e.metaKey || e.ctrlKey;
      const typing = isTypingTarget(e.target);
      const modal = isModalOpen();

      // Mod+K → command palette. Standard palette behavior: fires even
      // while typing in a field; suppressed only when a dialog is open.
      if (mod && !e.shiftKey && (e.key === "k" || e.key === "K")) {
        if (modal) return;
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }

      // Mod+Z → toast undo. Only when NOT typing (text fields own their
      // undo) and no modal (dialogs own their keys).
      if (mod && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
        if (typing || modal) return;
        emitShortcut(SHORTCUT_EVENTS.undoDelete);
        return;
      }
      // Mod+Shift+Z → do again what was just undone, by the same rules.
      if (mod && e.shiftKey && (e.key === "z" || e.key === "Z")) {
        if (typing || modal) return;
        e.preventDefault();
        emitShortcut(SHORTCUT_EVENTS.redo);
        return;
      }
      // All remaining bindings are bare keys — never with Mod held.
      if (mod) return;
      if (typing || modal) {
        endG();
        return;
      }

      const key = e.key;
      if (readPref("singleKeys") === "off" && key.length === 1) return;

      // ── pending g-sequence resolution ──
      const pending = pendingGRef.current;
      if (pending && Date.now() <= pending.until) {
        endG();
        const path = G_SEQUENCES[key.toLowerCase()];
        // A page turned off in Settings has no "go to" key either.
        if (path && isGoToShown(path)) {
          e.preventDefault();
          // "Go to Tasks" opens Tasks the way the person set it to open.
          navigate(placePath(path));
          return;
        }
        // Unrecognized second key: fall through (the `g` is forgotten).
      } else if (pending) {
        endG(); // expired
      }

      if (key === "g" || key === "G") {
        startG();
        return;
      }

      // ── digits → navigation order ──
      if (key >= "1" && key <= "6") {
        const path = navPathForDigit(key);
        if (path) {
          e.preventDefault();
          navigate(placePath(path));
        }
        return;
      }

      // ── help overlay ──
      if (key === "?") {
        e.preventDefault();
        setHelpOpen(true);
        return;
      }

      // ── search (preventDefault stops Firefox quick-find) ──
      if (key === "/") {
        e.preventDefault();
        emitShortcut(SHORTCUT_EVENTS.search);
        return;
      }

      // ── down a list of tasks: j, k, x, Shift+X ──
      if (rowKey(key)) {
        e.preventDefault();
        return;
      }

      // ── new task ──
      if (key === "n" || key === "N") {
        e.preventDefault(); // or the n lands in the form's title
        if (pathRef.current === "/Notes") emitShortcut(SHORTCUT_EVENTS.newTask);
        else newTask(pathRef.current);
        return;
      }

      // ── fetch ── (the dog leaves with the rest of the climb)
      if (key === "f" || key === "F") {
        if (climbShown()) askDog();
        return;
      }

      // ── the map ──
      if (key === "u" || key === "U") {
        unfoldMap();
        return;
      }

      // ── review (Today handles) ──
      if (key === "v" || key === "V") {
        emitShortcut(SHORTCUT_EVENTS.review);
        return;
      }

      // ── plain z → toast undo ──
      if (key === "z" || key === "Z") {
        emitShortcut(SHORTCUT_EVENTS.undoDelete);
        return;
      }

      // ── Groupings-page-only keys: which board ──
      if (pathRef.current === "/Groupings") {
        const lower = key.toLowerCase?.() ?? key;
        if (lower === "d" || lower === "t") {
          emitShortcut(SHORTCUT_EVENTS.groupingsView, lower === "d" ? "date" : "tag");
          return;
        }
      }

      // ── calendar-page-only keys ──
      if (pathRef.current === "/Calendar") {
        const view = CALENDAR_VIEW_KEYS[key.toLowerCase?.() ?? key];
        if (view) {
          emitShortcut(SHORTCUT_EVENTS.calendarView, view);
          return;
        }
        if (key === "t" || key === "T") {
          emitShortcut(SHORTCUT_EVENTS.calendarToday);
          return;
        }
        if (key === "r" || key === "R") {
          emitShortcut(SHORTCUT_EVENTS.calendarSync);
          return;
        }
        if (key === "ArrowLeft" || key === "ArrowRight") {
          e.preventDefault(); // avoid horizontal page scroll
          emitShortcut(SHORTCUT_EVENTS.calendarStep, key === "ArrowLeft" ? -1 : 1);
          return;
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      endG();
    };
  }, [navigate]);

  // Once there is a page to act on ("/" is only on the way to one).
  const arrived = location.pathname !== "/" && location.pathname !== "/share";
  useEffect(() => {
    if (!arrived) return;
    const early = takeEarlyKey();
    if (!early) return;
    // The page's own search may still be arriving.
    if (early.key === "/") emitWhenHeard(SHORTCUT_EVENTS.search);
    else window.dispatchEvent(new KeyboardEvent("keydown", { cancelable: true, ...early }));
  }, [arrived]);

  return { helpOpen, setHelpOpen, paletteOpen, setPaletteOpen, goStrip };
}
