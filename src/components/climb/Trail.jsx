// @ts-nocheck
/**
 * @file The climb itself: today as a way up a mountain, with a sign at
 * every ledge. The mountain, the weather and the climber are drawn on a
 * canvas (engine/trail.js); everything that can be read or pressed is an
 * ordinary element on top of it, in an ordinary list, so it works with a
 * keyboard and a screen reader like the rest of the app.
 *
 * Tick a sign and the climber walks up to it. Drag, scroll or use the
 * arrow keys to look along the mountain; it comes back to the climber.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { inMetres, seedOf } from "@/lib/climb/metres";
import { lateLabel } from "@/lib/dates";
import * as sound from "@/lib/climb/sound";
import { flagColour } from "@/lib/colors";
import { useSky } from "@/hooks/useSky";
import { TrailScene } from "./engine/trail";
import { stillWanted, useStage } from "./engine/stage";

/** The whole mountain is shown first, once a day. */
const SEEN_KEY = "climbSeen";
const firstToday = (day) => {
  try {
    if (localStorage.getItem(SEEN_KEY) === day) return false;
    localStorage.setItem(SEEN_KEY, day);
    return true;
  } catch { return false; }
};

/** A yellow sign at the side of the way, the kind that points up a mountain. */
function Sign({ stop, next, onTick, onOpen, onClimb }) {
  const { task, metres, done, late, crux } = stop;
  const when = [task.task_time, late ? lateLabel(task.due_date) : ""].filter(Boolean).join(", ");
  return (
    <div className={cn("trail-sign", done && "is-done", next && "is-next", crux && !done && "is-crux")}>
      <div className="trail-board">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Reopen ${task.title}` : `Finish ${task.title}`}
          onClick={onTick}
          className="trail-tick"
        >
          {done && <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3.4} />}
        </button>
        <button type="button" onClick={onOpen} className="trail-name">
          <span className="line-clamp-2">{task.title || "Untitled"}</span>
          <span className="trail-small">
            {inMetres(metres)}{when && <>, {when}</>}{crux && !done && <>, the hard one</>}
          </span>
        </button>
      </div>
      {next && (
        <button type="button" onClick={onClimb} className="trail-go">Climb it now</button>
      )}
    </div>
  );
}

const Trail = forwardRef(function Trail({ route, priorities, partway = 0, under = 0, onTick, onOpen, onClimb, onLook, onReached }, ref) {
  const [scene] = useState(() => new TrailScene());
  const [canvas, redraw] = useStage(scene);
  const signs = useRef([]);
  const box = useRef(null);
  const drag = useRef(null);
  const { part } = useSky();

  const colours = useMemo(() => new Map(priorities.map((p) => [p.id, flagColour(p.color)])), [priorities]);
  const total = route.stops.length;

  // What the scene tells back, always the latest.
  const told = useRef({});
  told.current = { total, onReached, at: route.at, under };

  useEffect(() => {
    let shown = -1;
    scene.onFrame = (places, view) => {
      const { clientWidth: w } = box.current || { clientWidth: 0 };
      box.current?.toggleAttribute("data-whole", view.whole);
      places.forEach((place, i) => {
        const sign = signs.current[i - 1];
        if (!sign) return;
        const next = i === told.current.at + 1;
        // The next one is never out of sight: past the edge, it waits at it.
        const wide = next && !view.whole ? sign.offsetWidth : 0;
        const x = place.x + 24 * view.z;
        const held = wide ? Math.max(12, Math.min(w - wide - 12, x)) : x;
        const y = wide ? Math.max(told.current.under + sign.offsetHeight, place.y) : place.y;
        sign.style.transform = `translate(${held.toFixed(1)}px, ${y.toFixed(1)}px)`;
        sign.toggleAttribute("data-held", Math.abs(held - x) > 1 || y - place.y > 1);
        sign.toggleAttribute("data-away", held < -420 || held > w + 60);
      });
      // Twenty steps to a ledge is enough for the map; the page is drawn again for each.
      const now = Math.floor(view.reached * 20 + 0.001) / 20;
      if (now !== shown) { shown = now; told.current.onReached?.(now); }
    };
    scene.onArrive = (at) => {
      if (at > 0 && at === told.current.total) scene.celebrate(); else if (at > 0) { sound.ledge(); scene.pop(["#ffc02e", "#ffffff"]); }
    };
  }, [scene]);

  const month = Number(route.day.slice(5, 7));
  useEffect(() => {
    const first = scene.arrived < 0;
    scene.setRoute({
      stops: route.stops.map((stop) => ({ id: stop.id, metres: stop.metres, done: stop.done, late: stop.late, colour: colours.get(stop.task.priority_id) || "#e2521f" })),
      at: route.at,
      partway,
      seed: seedOf(route.day),
      late: route.late,
      winter: month === 12 || month <= 2,
    });
    if (first && route.stops.length > 1 && !stillWanted() && firstToday(route.day)) scene.open();
    redraw.current();
  }, [scene, redraw, route, colours, month, partway]);

  // A still picture is drawn again when the light changes.
  useEffect(() => { redraw.current(); }, [redraw, part]);

  useEffect(() => sound.wind(() => 0.15 + Math.min(1, Math.max(0, scene.cam.h) / 2600) * 0.35 + scene.gloom * 0.5), [scene]);

  useImperativeHandle(ref, () => ({
    setWhole: (on) => { scene.setWhole(on); redraw.current(); },
    lookAt: (index) => { scene.lookAt(index); redraw.current(); },
    look: (by) => { scene.look(by); redraw.current(); },
  }), [scene, redraw]);

  // Look along the mountain with a wheel or a trackpad, too.
  useEffect(() => {
    const el = box.current;
    const onWheel = (e) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      scene.look((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1));
      redraw.current();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [scene, redraw]);

  const onPointerDown = (e) => {
    if (e.target.closest("button, a, input")) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const by = (d.x - e.clientX) - (d.y - e.clientY) * 0.35;
    d.moved += Math.abs(d.x - e.clientX) + Math.abs(d.y - e.clientY);
    Object.assign(d, { x: e.clientX, y: e.clientY });
    if (d.moved > 6) { onLook?.(); scene.look(by * 1.15); redraw.current(); }
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved > 6) return;
    const rect = box.current.getBoundingClientRect();
    if (scene.pet(e.clientX - rect.left, e.clientY - rect.top)) redraw.current();
  };

  return (
    <div
      ref={box}
      className="trail absolute inset-0 touch-none select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { drag.current = null; }}
    >
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" data-testid="climb-canvas" />
      <ol aria-label={`The way up ${route.name}`} className="absolute inset-0 [overflow:clip]">
        {route.stops.map((stop, i) => (
          <li
            key={stop.id}
            ref={(el) => { signs.current[i] = el; }}
            className="trail-spot"
            data-next={i === route.at || undefined}
            onFocus={(e) => { if (e.target.matches(":focus-visible")) { scene.lookAt(i === route.at ? null : i + 1); redraw.current(); } }}
          >
            <Sign
              stop={stop}
              next={i === route.at}
              onTick={() => onTick(stop.task)}
              onOpen={() => onOpen(stop.task)}
              onClimb={() => onClimb(stop.task)}
            />
          </li>
        ))}
      </ol>
    </div>
  );
});

export default Trail;
