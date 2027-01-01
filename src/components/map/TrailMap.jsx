// @ts-nocheck
/**
 * @file The map: the whole app on one sheet of paper, unfolded over
 * whatever page you are on. Base camp, today's mountain, a mountain for
 * every tag that grows with what is finished on it, the routes of your
 * expeditions, and every page a place along the trails. Press a place and
 * you walk there, and the map folds itself away behind you.
 *
 * The letters that follow g lead to the same places while it is open, and
 * each name shows its letter. On a phone the small print waits for a
 * closer look: two fingers apart, or on the place you are at.
 *
 * The country is drawn once on a canvas (land.js, from lib/climb/map.js);
 * the places are ordinary links lying on it, so they can be tabbed
 * through, read out and opened in a new tab.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import { MapPin, X } from "lucide-react";
import { format } from "date-fns/format";
import { useClimb } from "@/components/climb/ClimbContext";
import { HikerMark } from "@/components/climb/Profile";
import { usePitchClock } from "@/components/climb/usePitchClock";
import { clockOf } from "@/lib/climb/pitch";
import { climbPath, expeditionPath } from "@/lib/world/parts";
import { useHiddenViews, useNavItems } from "@/components/nav/useNav";
import { readPref, usePref } from "@/lib/device-prefs";
import { isGoToShown, placePath } from "@/lib/navigation";
import { G_SEQUENCES } from "@/lib/shortcuts";
import { useExpeditions } from "@/hooks/useExpeditions";
import { useSize } from "@/hooks/useSize";
import { taskPagePath } from "@/hooks/useTagFilter";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { bend, mapFor, placeOf, tagsOnMap, wayBetween } from "@/lib/climb/map";
import * as sound from "@/lib/climb/sound";
import { cn } from "@/lib/utils";
import Glyph, { Storm } from "./Glyph";
import { cut, fold } from "./folding";
import { drawLand } from "./land";
import { usePages } from "./usePages";
import { sendOnMountain, whereOnMountain } from "@/lib/world/errand";
import "./map.css";

/** The last sheet drawn, to be unfolded again without drawing it again. */
let drawn = { key: "", canvas: null };
/** As many pixels as a phone will put up with. */
const PIXELS = 2_600_000;
const SHUT = 84;

const n = (count) => count.toLocaleString("en-US");

/** The place on the map each letter after g goes to, where its page is drawn on it. */
const PLACE_OF_LETTER = { h: "home", t: "today", a: "tasks", g: "tasks", c: "calendar", d: "completed", n: "notes", s: "settings", m: "climb", e: "expeditions" };
/** The one written beside each name: the first that leads there. */
const LETTER_OF = Object.fromEntries(Object.entries(PLACE_OF_LETTER).reverse().map(([letter, id]) => [id, letter]));
/** How long after g a second letter may follow, as it does everywhere else. */
const AFTER_G_MS = 600;
/** How far a phone is pinched before the small print comes out. */
const CLOSER = 1.35;

/** Whether the person has come closer to the sheet with two fingers. */
function useCloser() {
  const [closer, setCloser] = useState(() => (window.visualViewport?.scale || 1) >= CLOSER);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return undefined;
    const look = () => setCloser(view.scale >= CLOSER);
    view.addEventListener("resize", look);
    return () => view.removeEventListener("resize", look);
  }, []);
  return closer;
}

/** One place: a drawing, a mountain's top or a flag, with its name under it. */
function Place({ place, letter, here, delay, onGo, onLook }) {
  const { kind, x, y, name, sub, to, late, way, done } = place;
  const peak = kind === "tag" || kind === "way";
  return (
    <li className="map-place" data-kind={kind} style={{ left: x, top: y, "--delay": `${delay}ms` }}>
      <Link
        to={to}
        onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); onGo(place); } }}
        onPointerEnter={() => onLook(place)}
        onPointerLeave={() => onLook(null)}
        onFocus={() => onLook(place)}
        onBlur={() => onLook(null)}
        aria-current={here ? "page" : undefined}
        aria-keyshortcuts={letter}
        aria-label={[name, sub, late ? `${late} late` : ""].filter(Boolean).join(", ")}
        className="map-link"
      >
        <span className="map-mark" aria-hidden="true">
          {peak || kind === "unclimbed" ? (
            kind === "way" ? <svg viewBox="0 0 26 30" className="map-flag"><path d="M5 29V3" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><path d="M5 29V3" stroke="#4b2f1a" strokeWidth="1.8" strokeLinecap="round" /><path className="map-cloth" d="M6 3.5 23 8.5 6 14.5z" fill={way.stored.reached ? "#ffc02e" : "#e2521f"} /></svg>
              : kind === "unclimbed" ? <span className="map-blank">?</span>
                : <span className="map-top" />
          ) : <Glyph kind={kind} className="h-full w-full" />}
          {late > 0 && <Storm className="map-storm" />}
        </span>
        <span className="map-name" aria-hidden="true">
          <b>{name}{letter && <kbd className="map-letter">{letter}</kbd>}</b>
          <i>{sub}{late > 0 && <em>, {late} late</em>}</i>
          {peak && done > 0 && !way && <u>{n(done)} done</u>}
        </span>
      </Link>
    </li>
  );
}

/** The sheet itself, inside the dialog that holds it. `closer` is given what folds it. */
function Sheet({ phase, setPhase, closer, keys, onClose }) {
  const still = useReducedMotion();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { route, shown, tasks: everything, hidden: hiddenCalendars, todayStart } = useClimb();
  const { tags: saved, all: ways, today } = useExpeditions();
  const { tagsTo, showTags } = useNavItems();
  const singleKeys = usePref("singleKeys") === "on";
  const hiddenViews = useHiddenViews();
  const tasks = useMemo(() => everything.filter((t) => !hiddenCalendars.has(calendarKeyForTask(t))), [everything, hiddenCalendars]);
  const pages = usePages({ route, shown, tasks });
  const { pitch, seconds, left, over, resting, since } = usePitchClock();

  const [frame, { width, height }] = useSize();
  const { sheet, rest } = useMemo(() => {
    const { shown: on, rest: off } = tagsOnMap(showTags ? saved : saved.filter((t) => t.expedition_json), showTags ? tasks : [], today);
    return {
      rest: off,
      sheet: width ? mapFor({
        width, height, pages, tags: on, ways: shown ? ways : [], route: shown ? route : null,
        tagPath: (tag) => taskPagePath(tagsTo, tag), wayPath: expeditionPath,
      }) : null,
    };
  }, [width, height, pages, saved, tasks, today, shown, ways, route, tagsTo, showTags]);
  const places = useMemo(() => new Map((sheet?.places || []).map((p) => [p.id, p])), [sheet]);
  const hereId = whereOnMountain() || placeOf(pathname, search);
  // A tag past the edge of the map is found from base camp.
  const here = places.get(hereId) || places.get("home") || sheet?.places[0];

  // ── Drawing it, and unfolding it ──
  const dark = document.documentElement.classList.contains("dark");
  const folds = !sheet || sheet.wide ? 6 : width < 560 ? 3 : 4;
  const scale = sheet ? Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS / (sheet.W * sheet.H))) : 1;
  const land = useRef(null);
  const world = useRef(null);
  const strips = useRef(null);
  const scroller = useRef(null);
  const stop = useRef(() => {});
  /** "walking" to a place, "folding" away, or neither. */
  const going = useRef("");
  const drawing = useMemo(() => {
    if (!sheet) return "";
    return JSON.stringify([sheet.W, sheet.H, scale, dark, sheet.places.map((p) => [p.id, Math.round(p.x), Math.round(p.y), p.r && Math.round(p.r), p.high && p.high.toFixed(2)])]);
  }, [sheet, scale, dark]);

  const latest = useRef("");
  latest.current = drawing;
  const draw = useCallback(async () => {
    if (drawn.key !== drawing) {
      const canvas = await drawLand(sheet, { dark, scale, folds, edge: sheet.wide ? 24 : 12, clear: sheet.wide ? { x: 350, y: 185 } : { x: 300, y: 118 } });
      // Something changed while it was being drawn, and that is being drawn too.
      if (latest.current !== drawing) return canvas;
      drawn = { key: drawing, canvas };
    }
    drawn.canvas.className = "map-land";
    land.current?.replaceChildren(drawn.canvas);
    return drawn.canvas;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing]);

  const began = useRef(false);
  useLayoutEffect(() => {
    if (!sheet || !drawing) return undefined;
    // Something changed while it lies open: the same sheet, drawn again.
    if (began.current) { draw(); return undefined; }
    // A narrow sheet opens where you are.
    const eyes = Math.max(0, Math.min(sheet.H - height, here.y - height * 0.52));
    scroller.current.scrollTop = eyes;
    let folded = false;
    // The cover comes out while the land is being drawn, and is there long enough to be seen.
    Promise.all([draw(), new Promise((seen) => { setTimeout(seen, still ? 0 : 380); })]).then(([canvas]) => {
      if (folded || going.current) return;
      began.current = true;
      if (still) { setPhase("open"); return; }
      sound.paper();
      cut(strips.current, canvas, { folds, width, height, scroll: eyes, scale });
      setPhase("unfolding");
      stop.current = fold(strips.current, { from: SHUT, to: 0, ms: 780, width, opening: true, onDone: () => setPhase("open") });
    });
    return () => { folded = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing]);
  useEffect(() => () => stop.current(), []);
  useEffect(() => { if (phase === "open") strips.current?.replaceChildren(); }, [phase]);

  const close = useCallback(() => {
    if (going.current === "folding") return;
    going.current = "folding";
    stop.current();
    if (still || !began.current || !drawn.canvas || !strips.current) { onClose(); return; }
    sound.paper();
    cut(strips.current, drawn.canvas, { folds, width, height, scroll: scroller.current?.scrollTop || 0, scale });
    setPhase("folding");
    stop.current = fold(strips.current, { from: 0, to: SHUT, ms: 380, width, onDone: onClose });
  }, [still, folds, width, height, scale, onClose, setPhase]);
  closer.current = close;

  // "You are here" is written on whichever side of the climber has room for it.
  const label = useRef(null);
  useLayoutEffect(() => {
    if (phase !== "open" || !label.current) return;
    const sheetBox = world.current.getBoundingClientRect();
    const mine = world.current.querySelector("[aria-current]")?.getBoundingClientRect();
    if (mine) label.current.style.setProperty("--under", `${mine.bottom - sheetBox.top - here.y}px`);
    const names = [...world.current.querySelectorAll(".map-link:not([aria-current]) :is(.map-name > *, .map-mark), [aria-current] .map-name > *")].map((el) => el.getBoundingClientRect());
    const inTheWay = (side) => {
      label.current.dataset.side = side;
      const box = label.current.getBoundingClientRect();
      const out = Math.max(0, sheetBox.left + 24 - box.left) + Math.max(0, box.right - sheetBox.right + 24);
      return names.reduce((sum, b) => sum + Math.max(0, Math.min(box.right, b.right) - Math.max(box.left, b.left) + 6) * Math.max(0, Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top)), out * 40);
    };
    const [best] = ["", "right", "beside", "above", "under"].map((side) => ({ side, much: inTheWay(side) })).sort((a, b) => a.much - b.much);
    label.current.dataset.side = best.side;
  }, [phase, sheet, here]);

  // ── Going somewhere on it ──
  const climber = useRef(null);
  const steps = useRef(null);
  const [look, setLook] = useState(null);
  const wayTo = useCallback((place) => {
    if (!sheet || !here || !place || place.id === here.id) return [];
    const way = wayBetween(sheet.trails, here.id, place.id);
    return way.length ? way : bend(here, place);
  }, [sheet, here]);
  const line = (points) => (points.length ? `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}` : "");

  const go = (place, { other = false } = {}) => {
    // On the mountain itself the map is for finding your way: you go there, and the page is yours to open.
    const arrive = () => { if (!sendOnMountain(place.id)) navigate(place.to); close(); };
    if (going.current) { if (going.current === "walking") { stop.current(); arrive(); } return; }
    // `other`: another page at the same place, the board where the list is.
    if (place.id === hereId && !other) { close(); return; }
    const points = wayTo(place);
    if (still || points.length < 2) { arrive(); return; }
    going.current = "walking";
    setLook(null);
    // How far along each point is, to walk at an even pace.
    const along = [0];
    for (let i = 1; i < points.length; i += 1) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const far = along[along.length - 1];
    const ms = Math.max(520, Math.min(1150, 420 + far * 0.75));
    steps.current.setAttribute("d", line(points));
    steps.current.style.strokeDasharray = `${far}`;
    world.current.style.transformOrigin = `${place.x}px ${place.y}px`;
    const el = scroller.current;
    const [top, goal] = [el.scrollTop, Math.max(0, Math.min(sheet.H - height, place.y - height * 0.5))];
    let started = 0;
    let frameId = 0;
    let k = 1;
    let puffs = 0;
    const walk = (now) => {
      started ||= now;
      const t = Math.min(1, (now - started) / ms);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const at = far * e;
      while (k < points.length - 1 && along[k] < at) k += 1;
      const f = (at - along[k - 1]) / (along[k] - along[k - 1] || 1);
      const x = points[k - 1][0] + (points[k][0] - points[k - 1][0]) * f;
      const y = points[k - 1][1] + (points[k][1] - points[k - 1][1]) * f;
      climber.current.style.transform = `translate(${x}px, ${y}px)`;
      climber.current.dataset.left = String(points[k][0] < points[k - 1][0] - 0.2);
      steps.current.style.strokeDashoffset = `${far - at}`;
      if (sheet.wide) world.current.style.transform = `scale(${1 + 0.32 * e ** 2})`;
      else el.scrollTop = top + (goal - top) * e;
      if (at > puffs * 46) { puffs += 1; sound.step(); }
      if (t < 1) frameId = requestAnimationFrame(walk);
      else arrive();
    };
    frameId = requestAnimationFrame(walk);
    stop.current = () => cancelAnimationFrame(frameId);
  };

  // The letters, as the holder hears them.
  keys.current = (letter) => {
    const path = G_SEQUENCES[letter];
    if (!path || !isGoToShown(path, hiddenViews)) return false;
    const place = places.get(PLACE_OF_LETTER[letter]);
    const to = placePath(path);
    // Out on the mountain itself, which is no one place on the sheet.
    if (!place) {
      if (letter !== "o") return false;
      navigate(to);
      close();
      return true;
    }
    const other = `${pathname}${search}` !== to && (letter === "a" || letter === "g");
    go({ ...place, to }, { other });
    return true;
  };

  const ahead = look && phase === "open" ? wayTo(look) : [];
  /** At night it is read by headlamp. */
  const shine = (e) => {
    const box = world.current.getBoundingClientRect();
    world.current.style.setProperty("--lx", `${e.clientX - box.left}px`);
    world.current.style.setProperty("--ly", `${e.clientY - box.top}px`);
  };

  const closerLook = useCloser();
  const total = useMemo(() => tasks.filter((t) => !t.parent_id && t.status === "done").length, [tasks]);
  const order = useMemo(() => [...places.values()].sort((a, b) => Number(Boolean(a.r)) - Number(Boolean(b.r))), [places]);

  return (
    <div ref={frame} className="map-frame" data-closer={closerLook || undefined}>
      <div ref={strips} className="map-strips" aria-hidden="true" />
      {phase === "cover" && !still && (
        <div className="map-cover" aria-hidden="true">
          <svg viewBox="0 0 120 90"><circle cx="86" cy="24" r="11" fill="#ffc02e" /><path d="M0 90 38 30l15 21L70 26l50 64z" fill="#5a9aa0" /><path d="m70 26 50 64H78z" fill="#397880" /><path d="m70 26 11 14-7-2-5 6-5-6-5 3z" fill="#fff" /></svg>
          <b>Trail map</b><i>sheet 1 of 1</i>
        </div>
      )}
      <div ref={scroller} className="map-scroll" style={{ visibility: phase === "open" ? "visible" : "hidden" }}>
        {sheet && (
          <div ref={world} className={cn("map-world", dark && "is-night")} style={{ width: sheet.W, height: sheet.H, "--lx": `${here.x}px`, "--ly": `${here.y}px` }} onPointerMove={dark ? shine : undefined}>
            <div ref={land} aria-hidden="true" />
            <div className="map-shadows" aria-hidden="true"><i /><i /><i /></div>
          {dark && <div className="map-lamp" aria-hidden="true" />}
            <svg width={sheet.W} height={sheet.H} className="map-ways" aria-hidden="true">
              <path d={line(ahead)} className="map-ahead" />
              <path ref={steps} className="map-steps" />
            </svg>

            <header className="map-title">
              <p aria-hidden="true" className="by-hand map-heading">The map</p>
              <p>{format(todayStart, sheet.wide ? "EEEE, MMMM d" : "EEE, MMM d")}. {total ? `${n(total)} things done.` : "Nothing done yet, so it is all still ahead."}</p>
              {sheet.wide && !rest.length && <p className="map-key">A mountain grows with everything you finish on it. A storm means something there is late.</p>}
              {!sheet.wide && !closerLook && <p className="map-key map-pinch">Pinch closer for the small print.</p>}
              {rest.length > 0 && (
                <p className="map-key">Off the edge: {rest.slice(0, 6).map((tag, i) => (
                  <span key={tag.name}>{i > 0 && ", "}<Link to={taskPagePath(tagsTo, tag.name)} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); navigate(taskPagePath(tagsTo, tag.name)); close(); } }}>{tag.name}</Link></span>
                ))}{rest.length > 6 && ` and ${rest.length - 6} more`}</p>
              )}
            </header>

            <ol aria-label="Places" className="contents">
              {order.map((place) => (
                <Place key={place.id} place={place} letter={singleKeys && isGoToShown(G_SEQUENCES[LETTER_OF[place.id]] || "", hiddenViews) ? LETTER_OF[place.id] : undefined} here={place.id === hereId} delay={Math.min(620, Math.hypot(place.x - here.x, place.y - here.y) * 0.62)} onGo={go} onLook={setLook} />
              ))}
            </ol>

            <svg viewBox="-50 -50 100 100" className="map-compass" aria-hidden="true">
              <circle r="40" fill="none" stroke="currentColor" strokeWidth="1" opacity=".6" />
              <circle r="34" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="1 7.9" opacity=".6" />
              <path d="M0-38 7 0H-7z" fill="#e2521f" /><path d="M0 38 7 0H-7z" fill="currentColor" opacity=".75" />
              <path d="M-24 0 0-4V4zM24 0 0-4V4z" fill="currentColor" opacity=".35" />
              <text y="-41" textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor">N</text>
            </svg>

            <div ref={climber} className="map-here" aria-hidden="true" style={{ transform: `translate(${here.x}px, ${here.y}px)` }}>
              <span className="map-ring" />
              <span className="map-you">{shown ? <HikerMark className="h-full w-full" /> : <MapPin className="h-full w-full" fill="#e2521f" stroke="#fff" />}</span>
              <span ref={label} className="map-label by-hand">You are here</span>
            </div>
          </div>
        )}
      </div>
      {pitch && sheet && phase === "open" && (
        <Link to={climbPath(pitch.taskId)} onClick={(e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); navigate(climbPath(pitch.taskId)); close(); } }} className="map-climbing">
          <HikerMark stepping={!resting && !over} className="h-7 w-7 shrink-0" />
          <span className="min-w-0 truncate">{pitch.title || "Untitled"}</span>
          <b>{over ? "Time" : since || clockOf(pitch.minutes ? left : seconds)}</b>
        </Link>
      )}
    </div>
  );
}

export default function TrailMap({ onClose }) {
  /** cover, unfolding, open, folding */
  const [phase, setPhase] = useState("cover");
  const closer = useRef(onClose);
  const holder = useRef(null);
  const keys = useRef(null);
  const afterG = useRef(0);
  useEffect(() => () => clearTimeout(afterG.current), []);
  const onKeyDown = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1 || readPref("singleKeys") === "off") return;
    const letter = e.key.toLowerCase();
    if (letter === "u") { e.preventDefault(); closer.current(); return; }
    const pending = afterG.current;
    clearTimeout(pending);
    afterG.current = 0;
    // g alone is the board, but waits a moment: "g t" typed here from habit still means Today.
    if (letter === "g" && !pending) {
      e.preventDefault();
      afterG.current = setTimeout(() => { afterG.current = 0; keys.current?.("g"); }, AFTER_G_MS);
      return;
    }
    if (keys.current?.(letter)) e.preventDefault();
  };
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) closer.current(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="map-behind" data-phase={phase} />
        <DialogPrimitive.Content
          ref={holder}
          className="map-holder"
          data-phase={phase}
          data-testid="trail-map"
          aria-describedby={undefined}
          tabIndex={-1}
          onOpenAutoFocus={(e) => { e.preventDefault(); holder.current?.focus(); }}
          onKeyDown={onKeyDown}
        >
          <DialogPrimitive.Title className="sr-only">The map</DialogPrimitive.Title>
          <Sheet phase={phase} setPhase={setPhase} closer={closer} keys={keys} onClose={onClose} />
          <DialogPrimitive.Close className="map-close" aria-label="Fold the map" title="Fold the map (u)"><X className="h-5 w-5" /></DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
