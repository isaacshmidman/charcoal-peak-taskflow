// @ts-nocheck
/**
 * @file The mountain the app is, to go round, look into and stand on.
 *
 *   From the air    drag to go round it: each side is a day of the week
 *                   ahead. The glass goes where the pointer goes (on a
 *                   phone it is dragged, or sent with a tap), enlarges what
 *                   is under it, and settles on a place to show what is
 *                   there without going in. Press the place and you go in.
 *   On the ground   stand by a place or on a day's path and look about.
 *                   Tasks there are lanterns, lit by finishing them. The
 *                   paper map (u) is for walking somewhere else.
 *   Doing something climbing a task on a clock, camp, the lookout, an
 *                   expedition: a panel at the side (parts/), with the land
 *                   showing it. Which one is in the address (lib/world/parts.js).
 *   Arranging       which tags are mountains, and where everything goes.
 *
 * The land is drawn on a canvas (engine/scene.js, fetched on its own).
 * Every place is also an ordinary link in one list, "Places", lying over
 * it, so all of this works from the keyboard, for a screen reader, and
 * (as a plain list) where nothing can be drawn in three dimensions.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import { ArrowLeft, Ellipsis, Footprints, Map as MapIcon, Minus, Mountain as MountainIcon, Move, PersonStanding, Plus } from "lucide-react";
import { format } from "date-fns/format";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useClimb } from "@/components/climb/ClimbContext";
import { coloursNow } from "@/components/climb/engine/stage";
import { HikerMark } from "@/components/climb/Profile";
import { usePitchClock } from "@/components/climb/usePitchClock";
import { usePages } from "@/components/map/usePages";
import { useNavItems } from "@/components/nav/useNav";
import { useExpeditions } from "@/hooks/useExpeditions";
import { useMedia } from "@/hooks/useMedia";
import { useSize } from "@/hooks/useSize";
import { gloomNow, skyNow, subscribeToSky, useSky } from "@/hooks/useSky";
import { taskPagePath } from "@/hooks/useTagFilter";
import { useWorldLayout } from "@/hooks/useWorldLayout";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { lateLabel, toDateStr } from "@/lib/dates";
import { scheduleToday } from "@/lib/home-blocks";
import { inMetres } from "@/lib/climb/metres";
import { clockOf } from "@/lib/climb/pitch";
import { airShown } from "@/lib/climb/shown";
import { tagsOnMap, wayBetween } from "@/lib/climb/map";
import { unfoldMap } from "@/lib/climb/unfold";
import * as sound from "@/lib/climb/sound";
import { isModalOpen, isTypingTarget } from "@/lib/shortcuts";
import { glanceOf } from "@/lib/world/glance";
import { along, DAY_TURN, dayFacing, turnBetween } from "@/lib/world/land";
import { onMountain } from "@/lib/world/errand";
import { NIGHT } from "@/lib/world/night";
import { CAMP_PATH, climbPath, expeditionPath, hasPanel, MOUNTAIN_PATH, partOf, RANGE_PATH } from "@/lib/world/parts";
import { inBounds, tagsOn, wayFace, weekFaces, withTag, worldFor } from "@/lib/world/world";
import { cn } from "@/lib/utils";
import Arrange from "./Arrange";
import Glass from "./Glass";
import Parts from "./parts/Parts";
import Plain from "./Plain";
import "./world.css";

const LEARNED = "mountainLearned";
const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* it is asked again next time */ } };
/** How much the glass enlarges (engine/scene.js, which is fetched later, has the same). */
const POWER = 2.3;
/** How far down the path from a lantern you stand, as a share of it. */
const BACK = 0.075;
/** How far the pointer may go in a press that is still a press. */
const SLIP = 6;
/** How near the edge of the window a name may come. */
const EDGE = 4;
const isPhone = () => window.matchMedia("(pointer: coarse)").matches;

/** Someone whose machine would be slow at it has asked for it all the same. */
const ANYWAY = "mountainAnyway";
/** "yes", "slowly" (no graphics chip to do it with) or "no". */
const canDraw = () => {
  const has = (how) => {
    const gl = document.createElement("canvas").getContext("webgl2", how);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  };
  try { return has({ failIfMajorPerformanceCaveat: true }) ? "yes" : has() ? "slowly" : "no"; } catch { return "no"; }
};
let drawable = null;

/** A lantern's key, and not a place's: a task on a day's way up, or a step of an expedition. */
const isLantern = (id) => id.startsWith("task:") || id.startsWith("step:");

/** What the sky is just now, for the land to be lit by. At camp it is always night. */
const lightNow = (night) => {
  if (night) return { ...coloursNow(NIGHT), up: false, progress: 0.3, season: airShown() ? skyNow().season : null, gloom: 0, stars: 1 };
  const { up, progress, season } = skyNow();
  return { ...coloursNow(), up, progress, season: airShown() ? season : null, gloom: gloomNow() };
};

export default function World({ ui, everything, notes, deleted }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { key: visit } = useLocation();
  const { part, of } = partOf(params);
  const panel = hasPanel(part);
  const still = useReducedMotion();
  const wide = useMedia("(min-width: 640px)");
  const { minutes } = useSky();
  const { route, ready, shown, tasks: all, hidden, todayStart } = useClimb();
  const { tags: saved, all: ways, today } = useExpeditions();
  const { tagsTo, showTags } = useNavItems();
  const { arrangement, arranged, save } = useWorldLayout();
  const tasks = useMemo(() => all.filter((t) => !hidden.has(calendarKeyForTask(t))), [all, hidden]);
  const pages = usePages({ route, shown, tasks });

  // ── What stands where ──
  const inUse = useMemo(() => {
    const { shown: on, rest } = tagsOnMap(showTags ? saved : saved.filter((t) => t.expedition_json), showTags ? tasks : [], today);
    const known = [...on, ...rest].sort((a, b) => a.since.localeCompare(b.since) || a.name.localeCompare(b.name));
    // A tag put on the mountain by hand is there before it has any tasks.
    const names = new Set(known.map((t) => t.name));
    const goals = saved.filter((t) => t.expedition_json && !names.has(t.name));
    if (!showTags) return [...known, ...goals.map((t) => ({ name: t.name, since: t.created_date || "9999", open: 0, done: 0, late: 0 }))];
    return [...known, ...(showTags ? saved.filter((t) => !names.has(t.name)).map((t) => ({ name: t.name, since: t.created_date || "9999", open: 0, done: 0, late: 0 })) : [])];
  }, [saved, tasks, today, showTags]);
  // An expedition under way is on it before any other tag, and one being looked at is there whatever was chosen.
  const looked = part === "way" ? of : "";
  const { on: onIt } = useMemo(() => {
    const goals = new Set(shown ? ways.map((w) => w.name) : []);
    const under = new Set(shown ? ways.filter((w) => !w.stored.reached).map((w) => w.name) : []);
    return tagsOn(arrangement.tags ? inUse : inUse.filter((t) => t.open + t.done > 0 || goals.has(t.name)), arrangement.tags, under, looked);
  }, [inUse, arrangement.tags, ways, shown, looked]);
  const { places, trails } = useMemo(() => worldFor({
    pages, tags: onIt, ways: shown ? ways : [], arrangement,
    tagPath: (name) => taskPagePath(tagsTo, name), wayPath: expeditionPath,
  }), [pages, onIt, ways, shown, arrangement, tagsTo]);
  const faces = useMemo(() => weekFaces(route, tasks.filter((t) => !t.parent_id && t.status !== "done"), todayStart), [route, tasks, todayStart]);
  /** Every way up there is: the week's, then the expeditions', each on its own mountain. */
  const allFaces = useMemo(() => [...faces, ...places.filter((p) => p.way).map((p, i) => wayFace(p, 7 + i, today))], [faces, places, today]);
  const known = useMemo(() => ({ route, faces, tasks, everything, notes, deleted, hidden, todayStart, minutes, ways }), [route, faces, tasks, everything, notes, deleted, hidden, todayStart, minutes, ways]);
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const lanterns = useMemo(() => new Map(allFaces.flatMap((f) => f.lanterns.map((l) => [l.key, { ...l, face: f }]))), [allFaces]);

  // ── The picture ──
  const [canDrawIt, setCanDrawIt] = useState(() => { drawable ??= canDraw(); return drawable === "yes" || (drawable === "slowly" && kept(ANYWAY) === "true"); });
  const [frame, { width, height }] = useSize();
  const [head, { height: headHigh }] = useSize();
  /** A phone, either way up: the tools are behind one button. */
  const folded = !wide || height < 480;
  const canvas = useRef(null);
  const scene = useRef(null);
  const [drawn, setDrawn] = useState(false);
  const live = useRef({});

  /** The place in the glass, by id ("task:…" for a lantern), or "". */
  const [focus, setFocus] = useState("");
  /** Down on the ground: `{ id }` by a place, `{ day, id }` at a lantern. Null: in the air. */
  const [stood, setStood] = useState(null);
  const [facing, setFacing] = useState(0);
  const [arranging, setArranging] = useState(false);
  const [hint, setHint] = useState(() => kept(LEARNED) !== "true");
  const learned = useCallback(() => { setHint(false); keep(LEARNED, "true"); }, []);
  const place = byId.get(focus);
  const lantern = lanterns.get(focus);
  const glance = useMemo(() => {
    if (place) return glanceOf(place, known);
    if (lantern) {
      const { face, task, done, late, time } = lantern;
      return { title: lantern.title, line: [done ? "Done" : face.name, time, late ? lateLabel(task.due_date) : ""].filter(Boolean).join(", "), facts: [], open: "Open the task" };
    }
    return null;
  }, [place, lantern, known]);

  live.current = { quietly: hint && !wide, places, faces: allFaces, lanterns, byId, part, panel, still, focus, stood, arranging, wide, glance, trails, width, height };

  // How big the glass is: small in the hand, bigger over something.
  const bigR = wide ? Math.min(168, height * 0.21, width * 0.19) : Math.min(138, width * 0.355);
  const smallR = wide ? 74 : 54;
  const hand = useRef({ x: 0, y: 0, on: false });
  /** The glass goes back where it is kept: away, or on a phone to its corner, where a finger can take it. */
  const rest = useCallback(() => {
    const { wide: big, width: w, height: h, stood: down } = live.current;
    hand.current = big || !isPhone() || down ? { ...hand.current, on: false } : { x: w - 64, y: h - 236, on: true };
  }, []);

  const glassDom = useRef(null);
  const labels = useRef(new Map());
  const strip = useRef(null);
  const tick = useRef(0);

  /** Where the glass goes this frame: over the place it has settled on, or in the hand. */
  const aim = useCallback(() => {
    const s = scene.current;
    if (!s) return;
    const { focus: id, arranging: moving } = live.current;
    if (moving || (live.current.panel && live.current.part !== "way") || (id ? false : live.current.quietly)) { if (s.lens.wantR) s.hold({ ...hand.current, r: 0 }); return; }
    const at = id && anchorOf(s, live.current, id);
    if (at) {
      const p = s.onScreen(at);
      if (!p.behind) {
        const r = isLantern(id) ? bigR * 0.72 : bigR;
        const x = Math.max(r + 10, Math.min(s.width - r - (wide ? 104 : 10), p.x));
        const y = Math.max(r + (wide ? 76 : 156), Math.min(s.height - r - (wide ? 96 : 262), p.y - r * 0.1));
        // The thing itself sits a little below the middle, with room over it for what floats there.
        const spot = [p.x, p.y - (isLantern(id) ? 0 : r * 0.36) / POWER];
        if (Math.abs(s.lens.wantX - x) + Math.abs(s.lens.wantY - y) + Math.abs(s.lens.wantDx - spot[0] + x) + Math.abs(s.lens.wantDy - spot[1] + y) > 0.3 || s.lens.wantR !== r) s.hold({ x, y, r, at: spot });
        return;
      }
    }
    if (hand.current.on) { if (s.lens.wantX !== hand.current.x || s.lens.wantY !== hand.current.y || s.lens.wantR !== smallR) s.hold({ ...hand.current, r: smallR }); } else if (s.lens.wantR) s.hold({ x: s.lens.wantX, y: s.lens.wantY, r: 0 });
  }, [bigR, smallR, wide]);
  const aimNow = useRef(aim);
  aimNow.current = aim;
  useEffect(() => { aim(); scene.current?.wake(600); }, [aim, focus, arranging]);

  /** After each frame: the words go to where their things are. */
  const settle = useCallback(() => {
    const s = scene.current;
    if (!s) return;
    aimNow.current();
    const now = live.current;
    tick.current += 1;
    const check = tick.current % 5 === 1;
    // No name over the heading, the week or a card: what is there is read first.
    if (!edges.current || tick.current % 15 === 1) edges.current = coveredBy(frame.current);
    const taken = now.arranging ? [] : [...edges.current];
    const marks = s.marks.map((mark) => ({ mark, p: s.onScreen(mark.at), el: labels.current.get(mark.id) })).filter(({ el }) => el);
    // What is nearest has the first claim to its room.
    marks.sort((a, b) => Number(b.mark.id === now.focus) - Number(a.mark.id === now.focus) || a.p.far - b.p.far);
    for (const { mark, p, el } of marks) {
      if (check || mark.away === undefined) mark.away = p.behind || (mark.id !== "climb" && s.hidden(mark.at));
      const inLens = s.lens.r > 20 && Math.hypot(p.x - s.lens.x, p.y - s.lens.y) < s.lens.r + 6;
      const w = (el.wide ||= el.offsetWidth);
      // What is in the window has its whole name in it.
      const x = now.arranging ? p.x : Math.max(w / 2 + EDGE, Math.min(s.width - w / 2 - EDGE, p.x));
      const box = [x - w / 2, p.y - 30, x + w / 2, p.y + 1];
      const crowded = taken.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]);
      const off = mark.away || p.x < 0 || p.x > s.width || p.y < 40 || p.y > s.height + 20 || (now.stood?.id === mark.id && !now.arranging);
      if (!off && !crowded) taken.push(box);
      el.style.transform = `translate(${x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
      el.toggleAttribute("data-away", off);
      el.toggleAttribute("data-quiet", !off && (inLens || (crowded && !now.arranging)));
    }
    if (strip.current) strip.current.style.setProperty("--turn", String(s.stand ? s.stand.turn + Math.PI : s.orbit.turn));
    const day = dayFacing(s.orbit.turn);
    setFacing((was) => (was === day ? was : day));
    glassDom.current?.follow(s, now);
    signs.current?.(s, now);
  }, [frame]);
  const edges = useRef(null);
  const signs = useRef(null);

  // The land's own code is fetched on its own, after the page is up.
  useEffect(() => {
    if (!canDrawIt) return undefined;
    let left = false;
    let made = null;
    import("./engine/scene").then(({ MountainScene }) => {
      if (left || !canvas.current) return;
      try {
        made = new MountainScene(canvas.current, { still, small: Math.min(window.innerWidth, window.innerHeight) < 600, slow: drawable === "slowly", onFrame: settle, onLost: () => setCanDrawIt(false) });
      } catch { drawable = "no"; setCanDrawIt(false); return; }
      scene.current = made;
      setDrawn(true);
    }).catch(() => { if (!left) setCanDrawIt(false); });
    return () => { left = true; made?.dispose(); scene.current = null; setDrawn(false); };
  }, [canDrawIt, still, settle]);
  useEffect(() => { if (drawn) scene.current?.resize(width, height); }, [drawn, width, height]);
  useEffect(() => {
    if (!drawn) return undefined;
    const relight = (how) => scene.current?.setLight(lightNow(part === "camp"), how);
    relight();
    const stop = subscribeToSky(() => relight());
    const theme = new MutationObserver(() => relight());
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    // The weather gathers over a second or two after the tasks have come.
    const later = setTimeout(() => relight({ slowly: true }), 1900);
    return () => { stop(); theme.disconnect(); clearTimeout(later); };
  }, [drawn, route.late, part]);
  const [landed, setLanded] = useState(false);
  // The summit is below what lies along the top: the bar, or on a phone the heading and the week (on its side, the places matter more).
  useEffect(() => { if (landed && (wide || headHigh)) scene.current?.headroom(!wide ? Math.max(98, headHigh + 6) + 52 : height < 480 ? 0 : 64); }, [landed, wide, headHigh, height]);
  useEffect(() => {
    if (!drawn || !ready) return;
    const s = scene.current;
    s.alone = !shown;
    s.setWorld({ places, trails, faces: allFaces, lateBy: Math.min(1, route.late / 7) });
    setLanded(true);
    if (!hand.current.on) rest();
  }, [drawn, rest, ready, places, trails, allFaces, route.late, shown]);

  // Coming out of a page, you start beside the place it is, and rise away from it.
  const came = useRef(params.get("at") || "");
  useLayoutEffect(() => {
    const s = scene.current;
    if (!landed || !s || !came.current) return;
    const from = byId.get(came.current);
    came.current = "";
    if (!from || still) return;
    s.rise = 1;
    const turn = Math.hypot(from.x, from.z) < 2 ? 0 : Math.atan2(from.x, from.z);
    const y = s.ground_(from.x, from.z);
    s.current = { at: { x: 0 }, to: null, fov: 44 };
    s.stand = { x: from.x + Math.sin(turn) * 11, z: from.z + Math.cos(turn) * 11, turn: turn + Math.PI, tilt: -0.1, fov: 44, up: 6 + y * 0.02 };
    s.current = s.pose();
    s.whole({ turn: Math.round(turn / DAY_TURN) * DAY_TURN * 0.6, ms: 1500 });
  }, [landed, byId, still]);

  // ── Going places ──
  const leaving = useRef(false);
  const openPlace = useCallback((to) => {
    if (!to || leaving.current) return;
    learned();
    // Something to do up here, not a page: the mountain stays where it is.
    if (to.to.startsWith(MOUNTAIN_PATH)) { setFocus(""); navigate(to.to); return; }
    leaving.current = true;
    const s = scene.current;
    const go = () => navigate(to.to);
    if (!s || still) { go(); return; }
    setFocus("");
    hand.current.on = false;
    frame.current?.setAttribute("data-leaving", "");
    s.dive(to);
    setTimeout(go, 620);
  }, [navigate, still, learned, frame]);

  /** Stand by a place, with the mountain over it; on top of a tag's own mountain, looking across; on the summit, looking out over the week. */
  const spotBy = (to) => {
    if (to.id === "climb") return { x: 0, z: 2.6, turn: 0, tilt: -0.22, up: 6 };
    const turn = Math.atan2(to.x, to.z);
    const back = to.r ? -2.6 : 11;
    return { x: to.x + Math.sin(turn) * back, z: to.z + Math.cos(turn) * back, turn: turn + Math.PI, tilt: to.r ? 0.08 : 0.16, up: to.r ? 3.4 : 2.9 };
  };
  /** The same for one of them by its name, unchanged for as long as it stays where it is. */
  const boardAt = byId.get("expeditions");
  const boardSpot = useMemo(() => boardAt && spotBy({ id: boardAt.id, x: boardAt.x, z: boardAt.z }), [boardAt?.x, boardAt?.z]);  
  const spotOf = () => boardSpot;
  const spotAtLantern = (l) => {
    const [x, z] = along(l.face.line, Math.max(0, l.t - BACK));
    const s = scene.current;
    const turn = Math.atan2(l.x - x, l.z - z);
    // Looking a little over its light, so the way on up is in the picture too.
    const rise = s ? s.ground_(l.x, l.z) + 1.55 - s.ground_(x, z) - 2.7 : 0;
    return { x, z, turn, tilt: Math.max(-0.4, Math.min(0.6, Math.atan2(rise, Math.hypot(l.x - x, l.z - z)) + 0.13)) };
  };
  /** The way on foot from one lantern to another, or between two places. */
  const pathTo = (from, to) => {
    if (!from) return null;
    const a = lanterns.get(from.id);
    const b = lanterns.get(to);
    if (a && b && a.face.index === b.face.index) return Array.from({ length: 24 }, (_, i) => along(a.face.line, Math.max(0, a.t - BACK + ((b.t - a.t) * i) / 23)));
    if (byId.has(from.id) && byId.has(to)) { const way = wayBetween(trails.map((t) => ({ ...t })), from.id, to); return way.length > 2 && way.length < 220 ? way : null; }
    return null;
  };

  const standBy = useCallback((id) => {
    const s = scene.current;
    if (!s) return;
    const { byId: allPlaces, lanterns: lit, stood: from } = live.current;
    const to = allPlaces.get(id);
    const l = lit.get(id);
    if (!to && !l) return;
    learned();
    hand.current.on = false;
    setFocus("");
    setStood(l ? { id, day: l.face.index } : { id });
    const path = pathTo(from, id);
    sound.step?.();
    s.standAt(l ? spotAtLantern(l) : spotBy(to), { path, ms: path ? Math.max(700, Math.min(2600, path.length * 34)) : 1500 });
   
  }, [learned, trails, byId, lanterns]);

  const standOnDay = useCallback((index) => {
    const face = live.current.faces[index];
    const first = face.lanterns.find((l) => !l.done) || face.lanterns[face.lanterns.length - 1];
    if (first) { standBy(first.key); return; }
    // Nothing on it: its foot, looking up an empty path.
    const [x, z] = face.line[2];
    learned();
    setFocus("");
    hand.current.on = false;
    setStood({ id: `day:${index}`, day: index });
    scene.current?.standAt({ x, z, turn: Math.atan2(-x, -z), tilt: 0.42 }, { ms: 1400 });
  }, [standBy, learned]);

  // Where the address says: a day's way up, the summit, or something with a panel of its own.
  const partWas = useRef("");
  useEffect(() => {
    const s = scene.current;
    if (!landed || !s) return;
    const before = partWas.current;
    partWas.current = part;
    if (part) { setArranging(false); learned(); }
    if (panel) { setStood(null); setFocus(""); hand.current.on = false; return; }
    if (hasPanel(before)) s.leave({ stay: Boolean(part) });
    if (part === "today") standOnDay(0);
    else if (part === "top") standBy("climb");
    // `visit`: asked for again by someone who has walked off since.
   
  }, [landed, part, visit]);

  const up = useCallback(() => {
    const at = live.current.stood;
    setStood(null);
    const s = scene.current;
    if (!s || !at) return;
    const turn = at.day != null && at.day < 7 ? at.day * DAY_TURN : s.want.turn;
    s.whole({ turn: s.orbit.turn + turnBetween(s.orbit.turn, turn), ms: 1200 });
  }, []);

  const lookAtDay = useCallback((index) => {
    const s = scene.current;
    if (!s) return;
    if (live.current.stood) { standOnDay(index); return; }
    s.want.turn += turnBetween(s.want.turn, index * DAY_TURN);
    s.want.tilt = 0.4;
    s.want.far = Math.min(s.want.far, 140 * s.wider());
    s.want.at.set(0, 14, 0);
    s.wake();
  }, [standOnDay]);

  // The paper map sends you to places here.
  useEffect(() => onMountain({
    where: () => { if (live.current.panel) return ""; const id = live.current.stood?.id || live.current.focus; return live.current.byId.has(id) ? id : isLantern(id) ? "climb" : ""; },
    go: (id) => {
      const to = live.current.byId.get(id);
      // From inside something being done, and to anything done up here, it is the address that takes you.
      if (live.current.panel || to?.to.startsWith(MOUNTAIN_PATH)) return false;
      const s = scene.current;
      if (!to || !s) return false;
      // Once the map is folded away.
      setTimeout(() => {
        if (live.current.stood) { standBy(id); return; }
        s.face(to);
        setFocus(id);
      }, 260);
      return true;
    },
  }), [standBy]);

  // Finishing the one you stand at lights it, and you walk on to the next.
  const was = useRef(null);
  useEffect(() => {
    const before = was.current;
    const now = stood?.day != null ? allFaces[stood.day] : null;
    was.current = now && { day: now.day, left: now.lanterns.filter((l) => !l.done).length, id: stood.id };
    if (!before || !now || before.id !== stood.id || before.day !== now.day) return undefined;
    const left = now.lanterns.filter((l) => !l.done);
    const mine = now.lanterns.find((l) => l.key === stood.id);
    if (left.length >= before.left || (mine && !mine.done)) return undefined;
    const timer = setTimeout(() => {
      if (left.length) standBy(left[0].key);
      else if (now.index === 0 && live.current.byId.has("climb")) standBy("climb");
      else up();
    }, still ? 0 : 900);
    return () => clearTimeout(timer);
  }, [allFaces, stood, standBy, still, up]);

  // The glass over something: the light in it, and what it says.
  const columns = JSON.stringify([glance?.columns, glance?.ring]);
  useEffect(() => {
    if (!landed) return;
    scene.current?.setBeams(place || null, place ? glance?.columns : [], place ? glance?.ring : null);
   
  }, [landed, focus, columns]);

  // ── The hand ──
  const press = useRef(null);
  const fingers = useRef(new Map());
  /** The last press went somewhere, so the click that ends it isn't one. */
  const dragged = useRef(false);
  const local = (e) => { const box = e.currentTarget.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top]; };

  /** What is under a point: the nearest thing worth settling on. */
  const under = useCallback((x, y, reach) => {
    const s = scene.current;
    if (!s) return "";
    let best = { id: "", d: reach };
    const { part: doing } = live.current;
    for (const mark of doing === "way" ? [] : s.marks) {
      if (mark.away || live.current.stood?.id === mark.id) continue;
      // The thing itself, and the name over it.
      const [a, b] = [s.onScreen(mark.at), s.onScreen(mark.base)];
      if (a.behind) continue;
      const d = Math.min(Math.hypot(x - a.x, (y - a.y + 12) * 1.3), Math.hypot(x - b.x, y - b.y), mark.place.r ? Math.hypot(x - b.x, y - b.y - 14) * 0.9 : 1e9);
      if (d < best.d) best = { id: mark.id, d };
    }
    for (const l of s.lanterns || []) {
      if ((doing === "way") !== (l.face > 6)) continue;
      const p = s.onScreen(l.at);
      if (p.behind) continue;
      const d = Math.hypot(x - p.x, y - p.y) * 1.5;
      if (d < best.d && !s.hidden(l.at)) best = { id: l.key, d };
    }
    return best.id;
  }, []);

  const lookWithGlass = useCallback((x, y) => {
    const s = scene.current;
    hand.current = { x, y, on: true };
    const { focus: id } = live.current;
    if (id && s) {
      // It stays with what it settled on until the hand has clearly moved off.
      const at = anchorOf(s, live.current, id);
      const p = at && s.onScreen(at);
      const near = under(x, y, 20);
      if (p && Math.hypot(x - s.lens.x, y - s.lens.y) < s.lens.wantR + 22 && (!near || near === id)) return;
    }
    const next = under(x, y, live.current.wide ? 40 : 46);
    if (next !== id) setFocus(next);
    else aim();
  }, [under, aim]);

  const onPointerDown = (e) => {
    if (e.target.closest("[data-hud]")) return;
    const [x, y] = local(e);
    fingers.current.set(e.pointerId, [x, y]);
    if (fingers.current.size === 2) { const [a, b] = [...fingers.current.values()]; press.current = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]) }; return; }
    const mark = arranging && e.target.closest("[data-mark]")?.dataset.mark;
    press.current = { x, y, lastX: x, lastY: y, moved: false, mark: mark && mark !== "climb" ? mark : "", glass: Boolean(e.target.closest("[data-glass]")), pointer: e.pointerType };
    dragged.current = false;
    if (e.pointerType === "mouse" && press.current.mark) frame.current.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const [x, y] = local(e);
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, [x, y]);
    const p = press.current;
    if (p?.pinch && fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      const now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      scene.current?.nearer(p.pinch / (now || 1));
      p.pinch = now;
      return;
    }
    if (p && !p.pinch) {
      if (!p.moved && Math.hypot(x - p.x, y - p.y) < SLIP) return;
      if (!p.moved && !p.mark && !p.glass) { setFocus(""); rest(); frame.current.setPointerCapture?.(e.pointerId); }
      p.moved = true;
      dragged.current = true;
      if (p.mark) { carry(p.mark, x, y); return; }
      // The glass is held by its handle, a little above the finger.
      if (p.glass) { lookWithGlass(x, y - (p.pointer === "touch" ? 62 : 0)); return; }
      scene.current?.turnBy(x - p.lastX, y - p.lastY);
      p.lastX = x; p.lastY = y;
      return;
    }
    if (panel && part !== "way") return;
    if (e.pointerType === "mouse" && !arranging) {
      if (e.target.closest("[data-hud]")) { if (!e.target.closest("[data-caption]")) { hand.current.on = false; if (focus) setFocus(""); else aim(); } return; }
      lookWithGlass(x, y);
    }
  };
  const onPointerUp = (e) => {
    fingers.current.delete(e.pointerId);
    const p = press.current;
    press.current = null;
    if (!p || p.pinch || e.type === "pointercancel") return;
    if (p.mark) { drop(p.mark, p.moved); return; }
    if (p.moved) { if (hint) learned(); return; }
    if (e.target.closest("a, button") || arranging || (panel && part !== "way")) return;
    if (p.glass && focus) { goIn(focus); return; }
    const id = p.pointer === "mouse" ? focus || under(p.x, p.y, 34) : under(p.x, p.y, 44);
    if (!id) { if (focus) setFocus(""); return; }
    // A pointer has seen it in the glass already; a finger sees it first, then goes in.
    if (p.pointer === "mouse" || id === focus) goIn(id);
    else { rest(); setFocus(id); }
  };
  const goIn = (id) => {
    const l = lanterns.get(id);
    if (l) { ui.edit(l.task); return; }
    openPlace(byId.get(id));
  };
  useEffect(() => {
    const el = frame.current;
    const onWheel = (e) => {
      if (e.target.closest?.("[data-hud]")) return;
      e.preventDefault();
      const by = e.deltaMode ? 24 : 1;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2 && !e.ctrlKey) scene.current?.turnBy(-e.deltaX * by * 0.7, 0);
      else scene.current?.nearer(Math.exp(Math.max(-60, Math.min(60, e.deltaY * by)) * (e.ctrlKey ? 0.012 : 0.0022)));
    };
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, [frame, canDrawIt]);

  // ── Moving things ──
  // On a phone the list is over the foot of the land, so the land moves up out from under it.
  useEffect(() => {
    if (!arranging || wide) return undefined;
    scene.current?.above();
    return () => scene.current?.whole();
  }, [arranging, wide]);
  const carried = useRef(null);
  const carry = (id, x, y) => {
    const s = scene.current;
    const spot = s?.spotAt(x, y);
    const mark = s?.marks.find((m) => m.id === id);
    if (!spot || !mark) return;
    const [nx, nz] = inBounds(spot);
    carried.current = [nx, nz];
    mark.at.set(nx, s.ground_(nx, nz) + (mark.place.r ? 6 : 7.8), nz);
    mark.mesh.position.set(nx, s.ground_(nx, nz), nz);
    mark.away = false;
    s.wake(400);
  };
  const place_ = (id, [x, z]) => save({ tags: arrangement.tags, spots: { ...arrangement.spots, [id]: [Math.round(x * 10) / 10, Math.round(z * 10) / 10] } });
  const drop = (id, moved) => {
    const spot = carried.current;
    carried.current = null;
    if (!moved || !spot) return;
    // Not on top of something else: beside it.
    let [x, z] = spot;
    for (let i = 0; i < 6; i += 1) {
      const close = places.find((p) => p.id !== id && p.id !== "climb" && Math.hypot(p.x - x, p.z - z) < 8);
      if (!close) break;
      const d = Math.hypot(x - close.x, z - close.z) || 0.01;
      [x, z] = inBounds([close.x + (((x - close.x) || 0.01) / d) * 8.6, close.z + (((z - close.z) || 0.01) / d) * 8.6]);
    }
    place_(id, [x, z]);
  };
  const nudge = (id, dx, dy) => {
    const s = scene.current;
    const it = byId.get(id);
    if (!it || !s) return;
    const t = s.orbit.turn;
    place_(id, inBounds([it.x + (Math.cos(t) * dx + Math.sin(t) * dy) * 4, it.z + (-Math.sin(t) * dx + Math.cos(t) * dy) * 4]));
  };
  const setTag = (name, on) => save({ spots: arrangement.spots, tags: withTag(onIt.map((t) => t.name), name, on) });

  // ── The keyboard ──
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target) || isModalOpen()) return;
      const s = scene.current;
      const mark = e.target.closest?.("[data-mark]")?.dataset.mark;
      const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (arrow && s) {
        e.preventDefault();
        if (arranging && mark) { if (mark !== "climb") nudge(mark, ...arrow); return; }
        if (stood || panel) { s.turnBy(-arrow[0] * 90, -arrow[1] * 40); return; }
        if (arrow[0]) { setFocus(""); s.want.turn = (Math.round(s.want.turn / DAY_TURN) + arrow[0]) * DAY_TURN; s.wake(); } else s.turnBy(0, -arrow[1] * 40);
      } else if (e.key === "Escape") {
        if (arranging) setArranging(false); else if (focus) setFocus(""); else if (panel) navigate(MOUNTAIN_PATH); else if (stood) up(); else s?.whole();
      } else if (e.key === "+" || e.key === "=") s?.nearer(0.85);
      else if (e.key === "-") s?.nearer(1.18);
      else if ((e.key === "i" || e.key === "I") && !arranging && !panel) { if (stood) up(); else if (focus) standBy(focus); else standOnDay(facing); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // What is coming on the clock, so nobody is caught halfway up.
  const coming = useMemo(() => scheduleToday(everything, todayStart, hidden).find((row) => row.isEvent && row.start != null && row.start > minutes && row.start - minutes < 240), [everything, todayStart, hidden, minutes]);
  const nextUp = route.stops[route.at];
  const left = route.stops.length - route.at + route.waiting;
  const at = stood && (byId.get(stood.id) || null);
  const day = stood?.day != null ? allFaces[stood.day] : null;
  const wayUp = part === "way" ? allFaces.find((f) => f.way?.name === of) : null;
  const clock = usePitchClock();
  const can = shown;
  const onDay = day && lanterns.get(stood.id);
  const dayLeft = day ? day.lanterns.filter((l) => !l.done) : [];
  const arrange = () => { if (stood) up(); setFocus(""); learned(); setArranging((on) => !on); };
  const step = (by) => {
    const i = day.lanterns.findIndex((l) => l.key === stood.id);
    const to = day.lanterns[i + by];
    if (to) standBy(to.key);
  };

  if (!canDrawIt) return <Plain places={places} known={known} route={route} shown={shown} parts={panel ? <Parts part={part} of={of} plain stage={null} places={places} faces={allFaces} ui={ui} /> : null} night={part === "camp"} onTick={ui.toggleDone} onAnyway={drawable === "slowly" ? () => { keep(ANYWAY, "true"); setCanDrawIt(true); } : null} />;

  return (
    <div
      ref={frame}
      className={cn("world", arranging && "is-arranging", stood && "is-stood", panel && "is-doing", part === "camp" && "dark")}
      style={{ "--head": `${headHigh}px`, ...(part === "camp" ? NIGHT : null) }}
      data-testid="world"
      data-ready={landed || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={(e) => { if (e.pointerType === "mouse" && !press.current) { hand.current.on = false; if (focus && !frame.current?.contains(document.activeElement)) setFocus(""); else aim(); } }}
      onContextMenu={(e) => { if (isPhone()) e.preventDefault(); }}
    >
      <canvas ref={canvas} aria-hidden="true" className={cn("world-land", landed && "is-there")} />

      <ol aria-label="Places" className="contents">
        {places.map((p) => (
          <li key={p.id} className="world-mark" data-away="" ref={(el) => { if (el) { el.wide = 0; labels.current.set(p.id, el); } else labels.current.delete(p.id); }}>
            <Link
              to={p.to}
              data-mark={p.id}
              data-kind={p.kind}
              draggable={false}
              aria-label={[p.name, p.sub, p.late ? `${p.late} late` : ""].filter(Boolean).join(", ")}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                if (arranging || (e.detail && dragged.current)) return;
                // By finger the name shows the place first, like the place itself.
                if (e.detail && isPhone() && focus !== p.id) { setFocus(p.id); return; }
                openPlace(p);
              }}
              onFocus={(e) => {
                if (arranging || !e.currentTarget.matches(":focus-visible")) return;
                const s = scene.current;
                if (s && !stood) s.face(p, { far: 135, ms: 700 });
                setFocus(p.id);
              }}
              className={cn("world-name", p.late > 0 && "is-late")}
            >
              <b>{p.name}</b>
              {p.r > 0 && <i>{p.late ? `${p.late} late` : p.open || ""}</i>}
            </Link>
          </li>
        ))}
      </ol>

      <Glass
        ref={glassDom}
        glance={glance}
        place={place}
        lantern={lantern}
        phone={!wide}
        onOpen={() => goIn(focus)}
        onStand={panel ? null : () => standBy(focus)}
        climb={can && lantern && !lantern.done ? climbPath(lantern.task.id) : ""}
        onTick={() => ui.toggleDone(lantern.task)}
        onClose={() => setFocus("")}
      />

      {/* The way things are named and pressed on the ground. */}
      <Signs hold={signs} day={wayUp || day} current={stood?.id} hard={route.stops.find((stop) => stop.crux)?.id} metres={route.stops} onTick={(t) => ui.toggleDone(t)} onOpen={(t) => ui.edit(t)} onGo={wayUp ? setFocus : standBy} />

      {panel && <Parts part={part} of={of} stage={landed ? scene.current : null} places={places} faces={allFaces} spotBy={spotOf} ui={ui} />}

      {!panel && <header ref={head} data-hud className="world-head on-sky">
        {stood ? (
          <>
            <button type="button" onClick={up} className="world-back"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back up</button>
            <h1 className="ds-page-title truncate pb-[0.1em]">{at ? at.name : day?.name}</h1>
            <p className="ds-page-sub" aria-live="polite">
              {at ? glanceOf(at, known).line : dayLeft.length ? `${dayLeft.length + day.more} to light on the way up` : day?.lanterns.length ? "Every lantern is lit." : "Nothing on this side of the mountain."}
            </p>
            {(day?.index === 0 || at?.id === "climb") && can && ready && !route.stops.length && <Button type="button" className="pointer-events-auto mt-3 h-11 px-5 text-[15px]" onClick={() => ui.openNew({ due_date: toDateStr(todayStart) })}>Add something to climb</Button>}
            {(day?.index === 0 || at?.id === "climb") && can && route.stops.length > 0 && !left && (
              <div className="pointer-events-auto mt-3 flex flex-wrap gap-2">
                <Button asChild className="h-11 px-5 text-[15px]"><Link to={CAMP_PATH}>Make camp</Link></Button>
                <Button asChild variant="outline" className="h-11 px-5 text-[15px]"><Link to={RANGE_PATH}>See your range</Link></Button>
              </div>
            )}
          </>
        ) : (
          <>
            <h1 className="ds-page-title truncate pb-[0.1em]">{shown ? route.name : "The mountain"}</h1>
            <p className="ds-page-sub">{format(todayStart, "EEEE, MMMM d")}{ready ? `. ${left ? `${left} to go today` : route.stops.length ? "Today is done" : "Nothing due today"}${route.late ? `, ${route.late} late` : ""}.` : ""}</p>
            {can && ready && route.climbed > 0 && <p className="text-[15px] text-ink-800 dark:text-ink-200">{inMetres(route.climbed)} of {inMetres(route.top)} climbed.</p>}
            {coming && <p className="text-[15px] text-ink-800 dark:text-ink-200">{coming.title} at {coming.time}</p>}
          </>
        )}
      </header>}

      {!arranging && !panel && (
        <nav ref={strip} data-hud aria-label="The week, round the mountain" className="world-week" style={{ "--turn": 0 }}>
          {faces.map((f) => (
            <button key={f.day} type="button" onClick={() => (facing === f.index && !stood ? standOnDay(f.index) : lookAtDay(f.index))} aria-current={(stood?.day ?? (stood ? -1 : facing)) === f.index ? "true" : undefined} aria-label={`${f.name}, ${f.count ? `${f.count} to do` : "nothing on it"}`} style={{ "--day": f.index }}>
              <span>{f.short}</span><i>{f.count || ""}</i>
            </button>
          ))}
        </nav>
      )}

      <div data-hud className={cn("world-tools dark", folded && "is-folded")}>
        {!folded && <>
        <button type="button" onClick={() => scene.current?.nearer(0.82)} aria-label="Nearer" title="Nearer (+)"><Plus className="h-4 w-4" /></button>
        <button type="button" onClick={() => scene.current?.nearer(1.22)} aria-label="Farther" title="Farther (-)"><Minus className="h-4 w-4" /></button>
        </>}
        {!panel && folded && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" aria-label="More to do here"><Ellipsis className="h-5 w-5" /></button></DropdownMenuTrigger>
            <DropdownMenuContent data-hud align="end" sideOffset={10} className="p-1.5" onPointerDown={(e) => e.stopPropagation()}>
              {can && <DropdownMenuItem asChild className={toolRow}><Link to={climbPath()}><MountainIcon aria-hidden="true" />Pick something to climb</Link></DropdownMenuItem>}
              <DropdownMenuItem className={toolRow} onSelect={() => (stood ? up() : standOnDay(facing))}><PersonStanding aria-hidden="true" />{stood ? "Back up into the air" : "Stand on the mountain"}</DropdownMenuItem>
              <DropdownMenuItem className={toolRow} onSelect={unfoldMap}><MapIcon aria-hidden="true" />Look at the paper map</DropdownMenuItem>
              <DropdownMenuItem className={toolRow} onSelect={arrange}><Move aria-hidden="true" />Arrange the mountain</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {!panel && !folded && <>
        {can && <Link to={climbPath()} aria-label="Pick something to climb" title="Pick something to climb"><MountainIcon className="h-[18px] w-[18px]" /></Link>}
        <button type="button" onClick={() => (stood ? up() : standOnDay(facing))} aria-pressed={Boolean(stood)} aria-label={stood ? "Back up into the air" : "Stand on the mountain"} title={stood ? "Back up (Esc)" : "Stand on the mountain (i)"}><PersonStanding className="h-[18px] w-[18px]" /></button>
        <button type="button" onClick={unfoldMap} aria-label="Look at the paper map" title="Look at the paper map (u)"><MapIcon className="h-4 w-4" /></button>
        <button type="button" onClick={arrange} aria-pressed={arranging} aria-label="Arrange the mountain" title="Choose what is on the mountain, and where"><Move className="h-4 w-4" /></button>
        </>}
      </div>

      {panel ? null : arranging ? (
        <Arrange
          tags={inUse}
          on={onIt.map((t) => t.name)}
          arranged={arranged}
          onTag={setTag}
          onReset={() => { const before = arranged ? { tags: arrangement.tags, spots: arrangement.spots } : null; save(null); return () => save(before); }}
          onDone={() => setArranging(false)}
        />
      ) : stood ? (
        <div data-hud className="world-foot dark">
          {onDay && !onDay.done && can && <Button asChild className="h-11 px-5 text-[15px]"><Link to={climbPath(onDay.task.id)}>Climb it</Link></Button>}
          {at && <Button type="button" className="h-11 px-5 text-[15px]" onClick={() => openPlace(at)}>{glanceOf(at, known).open}</Button>}
          {day && day.lanterns.length > 1 && onDay && (
            <div className="world-steps">
              <button type="button" onClick={() => step(-1)} disabled={day.lanterns[0].id === onDay.id}>Down</button>
              <Footprints aria-hidden="true" className="h-4 w-4 opacity-70" />
              <button type="button" onClick={() => step(1)} disabled={day.lanterns[day.lanterns.length - 1].id === onDay.id}>Up</button>
            </div>
          )}
          <button type="button" className="world-map-button" onClick={unfoldMap}><MapIcon aria-hidden="true" className="h-4 w-4" />{wide ? "Go somewhere else" : "Map"}</button>
        </div>
      ) : (
        !(focus && !wide) && clock.pitch ? (
          <Link data-hud data-testid="world-climbing" to={climbPath(clock.pitch.taskId)} className="world-next is-climbing">
            <HikerMark stepping={!clock.resting && !clock.over} className="h-9 w-9 shrink-0" />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{clock.pitch.title || "Untitled"}</span><span className="block text-[13px]">{clock.over ? "That's your time" : clock.resting ? "Resting" : "On your way up it"}</span></span>
            <span className="text-xl font-semibold tabular-nums">{clockOf(clock.pitch.minutes ? clock.left : clock.seconds)}</span>
          </Link>
        ) : !(focus && !wide) && nextUp && !(hint && !wide) && (
          <div data-hud data-testid="world-next" className="world-next dark">
            <Checkbox size="task" checked={false} onCheckedChange={() => ui.toggleDone(nextUp.task)} aria-label={`Finish ${nextUp.task.title}`} tone="border-white/70" />
            <button type="button" onClick={() => ui.edit(nextUp.task)} className="min-w-0 flex-1 text-left">
              <span className="block truncate font-medium">{nextUp.task.title || "Untitled"}</span>
              <span className="block truncate text-[13px] opacity-75">{["Next", nextUp.task.task_time, nextUp.late ? lateLabel(nextUp.task.due_date) : ""].filter(Boolean).join(", ")}</span>
            </button>
            {can && <Link to={climbPath(nextUp.id)} className="world-climb">Climb it</Link>}
          </div>
        )
      )}

      {hint && landed && !panel && !stood && !arranging && !focus && (
        <div data-hud className="world-hint" role="note">
          <p><b>This is how you get around.</b> {wide ? "Move the glass over anything to see what's there, and press to go in." : "Tap anything to see it in the glass. Tap again to go in."} Drag to go round the mountain: each side of it is a day.</p>
          <button type="button" onClick={learned}>Got it</button>
        </div>
      )}
    </div>
  );
}

/** One of the tools, by name, where they are behind a button. */
const toolRow = "h-11 gap-3 rounded-full px-3.5 text-[15px] [&>svg]:size-[18px]";

/** The parts of the window that have words or buttons of their own over the land. @returns {number[][]} */
function coveredBy(frame) {
  if (!frame) return [];
  const from = frame.getBoundingClientRect();
  return [...frame.querySelectorAll(".world-head > *, .world-week, .world-tools, .world-next, .world-hint, .world-foot")].map((el) => {
    // A line of the heading is as wide as its words, not as the heading.
    const line = el.matches(".world-head > :is(h1, p)") ? document.createRange() : null;
    line?.selectNodeContents(el);
    const b = (line?.getBoundingClientRect ? line : el).getBoundingClientRect();
    return [b.left - from.left, b.top - from.top, b.right - from.left, b.bottom - from.top];
  }).filter((b) => b[2] > b[0]);
}

/** Where in the land something is, for the glass to settle on. */
function anchorOf(s, { byId }, id) {
  if (byId.has(id)) { const mark = s.marks.find((m) => m.id === id); return mark && (mark.place.r || id === "climb" ? mark.base.clone().setY(mark.base.y - (id === "climb" ? 0 : mark.place.high * 0.2)) : mark.base); }
  return s.lanterns?.find((l) => l.key === id)?.at;
}

/** On the ground: each task on this side of the mountain, on a board by its lantern. */
function Signs({ hold, day, current, hard, metres, onTick, onOpen, onGo }) {
  const boards = useRef(new Map());
  useLayoutEffect(() => {
    hold.current = (s, now) => {
      const way = now.part === "way";
      if (now.stood?.day == null && !way) return;
      const going = Boolean(s.travel);
      const taken = [];
      const mineFirst = [...boards.current].sort(([a], [b]) => Number(b === now.stood?.id) - Number(a === now.stood?.id));
      for (const [id, el] of mineFirst) {
        const l = s.lanterns?.find((x) => x.key === id);
        if (!l) continue;
        const p = s.onScreen(l.at);
        const mine = id === now.stood?.id;
        const off = going || p.behind || p.far > (way ? 110 : 34) || (way && now.focus) || (!mine && s.hidden(l.at));
        const w = el.offsetWidth / 2 + 10;
        // Yours hangs on the post, under the light; the others are names over theirs.
        const [x, y] = mine ? [Math.max(w, Math.min(s.width - w, p.x)), Math.max(190, Math.min(s.height - el.offsetHeight - 190, p.y + 1900 / Math.max(6, p.far * 7)))] : [p.x, p.y - 26];
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${mine ? 0 : -100}%)`;
        const box = [x - w, y - (mine ? 6 : 28), x + w, y + (mine ? el.offsetHeight + 6 : 2)];
        const crowded = !mine && (box[1] < 60 || (box[0] < 360 && box[1] < 210) || taken.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]));
        if (!off && !crowded) taken.push(box);
        el.toggleAttribute("data-away", off || crowded);
      }
    };
    return () => { hold.current = null; };
  }, [hold]);
  const worth = useMemo(() => new Map(metres.map((stop) => [stop.id, inMetres(stop.metres)])), [metres]);
  if (!day) return null;
  return (
    <ol aria-label={`${day.name}, up the mountain`} className="contents">
      {day.lanterns.map((l) => {
        const id = l.key;
        const mine = id === current;
        return (
          <li key={l.id} data-away="" data-hud={mine ? "" : undefined} className={cn("world-sign", mine && "is-mine", l.done && "is-done")} ref={(el) => { if (el) boards.current.set(id, el); else boards.current.delete(id); }}>
            {mine ? (
              <>
                <Checkbox size="task" checked={l.done} onCheckedChange={() => onTick(l.task)} aria-label={l.done ? `Reopen ${l.title}` : `Finish ${l.title}`} tone="border-ink-700" />
                <button type="button" onClick={() => onOpen(l.task)} className="min-w-0 text-left">
                  <span className="line-clamp-2 font-semibold leading-snug">{l.title}</span>
                  <span className="block text-[13px] opacity-75">{[worth.get(l.id), l.time, l.late ? lateLabel(l.task.due_date) : "", l.id === hard && !l.done ? "the hard one" : "", l.done ? "lit" : ""].filter(Boolean).join(", ") || "Finish it to light the lantern"}</span>
                </button>
              </>
            ) : <button type="button" onClick={() => onGo(id)} className="max-w-[11rem] truncate">{l.title}</button>}
          </li>
        );
      })}
    </ol>
  );
}
