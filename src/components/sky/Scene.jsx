// @ts-check
/**
 * @file The parts of the landscape: the sky with the sun or moon in it,
 * hills, trees, the village, clouds. Every page's picture is made of these.
 *
 * They are decoration: hidden from screen readers and never in the way of
 * a click (but for a village whose lit houses lead somewhere). All colours are the CSS variables useSky keeps current, so
 * nothing here is drawn again as the day goes on; only the sun moves.
 */
import { memo, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useSky } from "@/hooks/useSky";
import { goingOn, hillPath, landLine, ridge, ridgeAt, rng, treesOn } from "@/lib/sky";

/** The width every hill is drawn at; a narrower page sees the middle of it. */
const WIDTH = 1440;

/**
 * How far each hill slides as you go from one place to the next, the
 * farthest least (lib/travel.js, `.hills-rise` in index.css), and how much
 * land there is past the sides for it to slide in from.
 */
export const SLIDE = [26, 52, 96, 148, 210, 270];
const PAST = 300;

/**
 * @typedef {{
 *   on: 0 | 1 | 2 | 3 | 4 | 5, y: number, amp: number, seed: number, rough?: number,
 *   trees?: number, treeHeight?: number,
 * }} Hill  `on`: which hill colour, 0 the farthest. `y`: how far down its ridge runs.
 */

/** One hill: its trees, a lit rim towards the sun, and its body. @param {{ hill: Hill, width: number, height: number }} props */
function HillShape({ hill, width, height }) {
  const { body, rim, trees } = useMemo(() => {
    const line = ridge({ width, y: hill.y, amp: hill.amp, seed: hill.seed, rough: hill.rough });
    const long = goingOn(line, PAST);
    return {
      rim: hillPath(long, height),
      body: hillPath(long, height, 9, 9),
      trees: hill.trees ? treesOn(line, { count: hill.trees, height: hill.treeHeight ?? 34, seed: hill.seed }) : "",
    };
  }, [hill, width, height]);
  return (
    <g data-slides={SLIDE[hill.on]}>
      {trees && <path d={trees} fill={`var(--tree-${hill.on})`} />}
      <path d={rim} fill={`var(--rim-${hill.on})`} />
      <path d={body} fill={`var(--hill-${hill.on})`} />
    </g>
  );
}

/**
 * Hills across the whole of whatever holds them, standing on its bottom edge.
 * @param {{ hills: Hill[], height: number, width?: number, className?: string, children?: import("react").ReactNode }} props
 */
function HillsDrawing({ hills, height, width = WIDTH, className, children }) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
    >
      {hills.map((hill) => <HillShape key={hill.seed} hill={hill} width={width} height={height} />)}
      {children}
    </svg>
  );
}
export const Hills = memo(HillsDrawing);

/**
 * How a piece of land arrives with its page. What stands on it (the
 * climber) is given the same, so they arrive together.
 * @param {number} on @param {number} height
 */
export const rises = (on, height) => /** @type {import("react").CSSProperties} */ ({ "--slide": `${SLIDE[on]}px`, "--rise": `${Math.round(height * 0.72)}px`, animationDelay: `${on * 40}ms` });

/**
 * The top edge of a stretch of land in a page (`.land`): its ridge rises
 * over whatever is above it. The land needs `relative`.
 * @param {{ on: Hill["on"], seed: number, height?: number, trees?: number, treeHeight?: number, className?: string, lights?: number, homes?: number, behind?: boolean, width?: number, from?: number, to?: number, homeSize?: number, houseName?: (i: number) => string, onHouse?: (i: number) => void }} props
 *   `behind`: another ridge stands in front of this one. `width`: about how
 *   wide the land is, when that is less than a page. `from`, `to`, `homeSize`: where along it
 *   its village is, and how big.
 */
function RidgeDrawing({ on, seed, height = 72, trees = 0, treeHeight = 30, className, lights = 0, homes = 0, behind = false, width = WIDTH, from, to, homeSize, houseName, onHouse }) {
  const shape = useMemo(() => {
    const line = landLine({ on, seed, height, width });
    const long = goingOn(line, PAST);
    return {
      line,
      // The nearest one runs a little into its land, so no seam shows. One
      // standing behind another stops short of it.
      rim: hillPath(long, height + (behind ? -2 : 2)),
      body: hillPath(long, height + (behind ? -2 : 2), 8, 8),
      trees: trees ? treesOn(line, { count: trees, height: treeHeight, seed }) : "",
    };
  }, [on, seed, height, trees, treeHeight, behind, width]);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden={onHouse ? undefined : true}
      className={cn("pointer-events-none absolute inset-x-0 bottom-full w-full overflow-visible", className)}
      // Treetops and roofs may rise over the strip, but nothing goes past its sides.
      style={{ height, clipPath: "inset(-60px 0 -4px 0)" }}
    >
      {/* The land comes up as a page opens, from the side it is on (.hills-rise, index.css). */}
      <g className="hills-rise" style={rises(on, height)}>
        {shape.trees && <path d={shape.trees} fill={`var(--tree-${on})`} />}
        {homes > 0 && <Village line={shape.line} homes={homes} lights={lights} on={on} from={from} to={to} size={homeSize} houseName={houseName} onHouse={onHouse} />}
        <path d={shape.rim} fill={`var(--rim-${on})`} />
        <path d={shape.body} fill={`var(--hill-${on})`} />
      </g>
    </svg>
  );
}
export const Ridge = memo(RidgeDrawing);

/** The light around a window, cut off at the ground. @param {number} x @param {number} y @param {number} s @param {number} r */
function halo(x, y, s, r) {
  const half = Math.sqrt(r * r - 81) * s;
  return `M${x - half} ${y + 4 * s}A${r * s} ${r * s} 0 1 1 ${x + half} ${y + 4 * s}z`;
}

/** A little house. Its window is lit for each task finished. @param {{ x: number, y: number, size: number, lit: boolean, fill: string }} props */
function House({ x, y, size: s, lit, fill }) {
  return (
    <>
      <path d={`M${x - 10 * s} ${y + 4 * s}v${-13 * s}l${10 * s} ${-9 * s}l${10 * s} ${9 * s}v${13 * s}z`} fill={fill} />
      <g className="transition-opacity duration-700 motion-reduce:transition-none" opacity={lit ? 1 : 0}>
        <path d={halo(x, y, s, 19)} fill="#ffc84a" opacity=".12" />
        <path d={halo(x, y, s, 12)} fill="#ffc84a" opacity=".2" />
        <rect x={x - 3.4 * s} y={y - 9 * s} width={6.8 * s} height={8 * s} rx={s} fill="#ffd767" />
      </g>
    </>
  );
}

/**
 * A lit house that leads somewhere. Houses of one name are one stop for the
 * keyboard: the first of them.
 * @param {{ x: number, y: number, size: number, wide: number, name: string, first: boolean, onPick: () => void, children: import("react").ReactNode }} props
 */
function Door({ x, y, size: s, wide, name, first, onPick, children }) {
  return (
    <g
      role={first ? "button" : undefined}
      tabIndex={first ? 0 : undefined}
      aria-label={first ? name : undefined}
      aria-hidden={first ? undefined : true}
      data-testid="house"
      className="group pointer-events-auto cursor-pointer outline-none"
      onClick={onPick}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onPick();
      }}
    >
      <title>{name}</title>
      <rect x={x - wide / 2} y={y - 26 * s} width={wide} height={32 * s} fill="transparent" />
      {children}
      <circle cx={x} cy={y - 5 * s} r={13 * s} fill="none" stroke="#fff" strokeWidth="1.5" className="opacity-0 group-hover:opacity-50 group-focus-visible:opacity-100" />
    </g>
  );
}

/**
 * The village: a window lit for each task finished.
 * @param {{ line: Array<[number, number]>, homes: number, lights: number, on?: number, fill?: string, from?: number, to?: number, size?: number, houseName?: (i: number) => string, onHouse?: (i: number) => void }} props
 *   `onHouse`: the lit ones can be pressed, each said as `houseName` has it
 */
export function Village({ line, homes, lights, on = 4, fill = `var(--hill-${on})`, from = 560, to = 880, size = 1.05, houseName, onHouse }) {
  const places = useMemo(() => {
    const r = rng(homes * 7 + 3);
    return Array.from({ length: homes }, (_, i) => {
      const x = from + ((i + 0.5) / homes) * (to - from) + (r() - 0.5) * 14;
      return { x, y: ridgeAt(line, x) + 3, size: size * (0.85 + r() * 0.35) };
    });
  }, [line, homes, from, to, size]);
  const wide = Math.max(12, (to - from) / homes);
  return (
    <>
      {places.map((home, i) => {
        const house = <House key={i} {...home} fill={fill} lit={i < lights} />;
        if (!onHouse || !houseName || i >= lights) return house;
        const name = houseName(i);
        return <Door key={i} {...home} wide={wide} name={name} first={i === 0 || houseName(i - 1) !== name} onPick={() => onHouse(i)}>{house}</Door>;
      })}
    </>
  );
}

/** Stars, out only when it is dark. @param {{ className?: string }} props */
function StarsDrawing({ className = "" }) {
  const stars = useMemo(() => {
    const r = rng(91);
    return Array.from({ length: 130 }, () => ({ x: r() * WIDTH, y: r() ** 1.35 * 760, r: 0.5 + r() * 1.1, o: 0.25 + r() * 0.6 }));
  }, []);
  return (
    <svg
      viewBox={`0 0 ${WIDTH} 900`}
      preserveAspectRatio="xMidYMin slice"
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-1000 motion-reduce:transition-none", className)}
      style={{ opacity: "var(--stars)" }}
    >
      {stars.map((star, i) => <circle key={i} cx={star.x.toFixed(0)} cy={star.y.toFixed(0)} r={star.r.toFixed(1)} fill="#fff" opacity={star.o.toFixed(2)} />)}
    </svg>
  );
}
export const Stars = memo(StarsDrawing);

/**
 * The sun, or the moon once the sun has set, as a round of light.
 * Placed by its centre: give it `left` and `top`.
 * @param {{ up: boolean, moon?: number, size?: number, className?: string, style?: import("react").CSSProperties, glow?: number }} props
 *   `moon`: how much of the sun the moon has covered, 0 to 1 (lib/day-path.js), where the change can be watched
 */
export function SkyBody({ up, moon = up ? 0 : 1, size = 72, className, style, glow = 1 }) {
  return (
    <span
      aria-hidden="true"
      data-testid={up ? "sky-sun" : "sky-moon"}
      className={cn("pointer-events-none absolute block rounded-full", className)}
      style={{ width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, ...style }}
    >
      {glow > 0 && (
        <span
          className="absolute rounded-full"
          style={{ inset: -size * glow, background: "radial-gradient(closest-side, var(--sky-glow) 20%, transparent)", opacity: 0.7 - moon * 0.42 }}
        />
      )}
      <span className="absolute inset-0 overflow-hidden rounded-full">
        {moon < 1 && <span className="absolute inset-0 rounded-full" style={{ background: "var(--sky-sun)" }} />}
        {moon > 0 && (
          // The moon, its few craters, and the shade down one side of it.
          <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" style={{ transform: moon < 1 ? `translate(${(1 - moon) * 72}%, ${(1 - moon) * -72}%)` : undefined }}>
            <circle cx="20" cy="20" r="20" fill="var(--sky-moon)" />
            <circle cx="15" cy="15" r="4.2" fill="#b9b48f" opacity=".5" />
            <circle cx="26" cy="25" r="3" fill="#b9b48f" opacity=".45" />
            <circle cx="13" cy="27" r="2" fill="#b9b48f" opacity=".4" />
            <path d="M20 0a20 20 0 0 1 0 40a26 26 0 0 0 0-40z" fill="#1c3548" opacity=".14" />
          </svg>
        )}
      </span>
    </span>
  );
}

/**
 * The sun or moon where it is in its journey: rising at the left, highest
 * in the middle, setting at the right.
 * @param {{ size?: number, top?: number, bottom?: number, unit?: string, from?: number, to?: number, className?: string, glow?: number }} props
 *   `from` and `to`: how far across it rises and sets, in percent. `top` and `bottom`: how high it gets and where the horizon is, in `unit`.
 */
export function Journey({ size = 72, top = 17, bottom = 46, unit = "%", from = 14, to = 86, className, glow }) {
  const { up, progress } = useSky();
  return (
    <SkyBody
      up={up}
      size={size}
      glow={glow}
      className={className}
      style={{ left: `${from + progress * (to - from)}%`, top: `${bottom - Math.sin(Math.PI * progress) * (bottom - top)}${unit}` }}
    />
  );
}

/** A few birds, by day only. @param {{ className?: string, style?: import("react").CSSProperties }} props */
export function Birds({ className, style }) {
  return (
    <svg viewBox="0 0 90 30" width="74" aria-hidden="true" className={cn("birds pointer-events-none absolute text-ink-900 opacity-50", className)} style={style}>
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 22q7-9 13 0q6-9 13 0" />
        <path d="M38 10q6-8 11 0q5-8 11 0" />
        <path d="M66 26q5-7 9 0q4-7 9 0" />
      </g>
    </svg>
  );
}

/** A cloud with nothing on it, for the picture. @param {{ width?: number, className?: string, style?: import("react").CSSProperties }} props */
export function DriftingCloud({ width = 130, className, style }) {
  return (
    <svg viewBox="0 0 130 56" width={width} aria-hidden="true" className={cn("pointer-events-none absolute", className)} style={style}>
      <g fill="var(--cloud)">
        <rect x="0" y="26" width="130" height="30" rx="15" />
        <circle cx="46" cy="26" r="24" />
        <circle cx="82" cy="28" r="17" />
      </g>
    </svg>
  );
}

/**
 * A mountain, its foot at `base`: a lit face, a shaded one, and snow on a
 * tall one. Height always says how much (open tasks of a tag, what a month
 * got done).
 * @param {{ x: number, base: number, width: number, height: number, snow?: boolean, lit?: string, shade?: string }} props
 *   `width`: from its middle to the end of its foot. `lit`, `shade`: its two faces' colours.
 */
export function Peak({ x, base, width: w, height: h, snow = false, lit = "var(--edge-2)", shade = "var(--hill-2)" }) {
  const at = (/** @type {number} */ dx, /** @type {number} */ up) => `${(x + dx * w).toFixed(1)} ${(base - up * h).toFixed(1)}`;
  return (
    <>
      <path d={`M${at(-1, 0)}L${at(-0.42, 0.62)}L${at(-0.3, 0.56)}L${at(0, 1)}L${at(0.28, 0.6)}L${at(0.4, 0.66)}L${at(1, 0)}Z`} fill={lit} />
      <path d={`M${at(0, 1)}L${at(0.28, 0.6)}L${at(0.4, 0.66)}L${at(1, 0)}H${(x - w * 0.12).toFixed(1)}L${at(0.1, 0.4)}L${at(-0.08, 0.62)}Z`} fill={shade} />
      {snow && <path d={`M${at(0, 1)}L${at(-0.11, 0.835)}L${at(-0.05, 0.85)}L${at(-0.01, 0.79)}L${at(0.05, 0.84)}L${at(0.112, 0.84)}Z`} fill="var(--snow)" />}
    </>
  );
}

/**
 * A stretch of land across the page, with its ridge over whatever is above.
 * `on` is how near: 0 far and pale, 5 the ground underfoot. What it holds
 * takes its colours from it.
 * @param {{ on: Hill["on"], seed: number, height?: number, trees?: number, treeHeight?: number, homes?: number, lights?: number, className?: string, style?: import("react").CSSProperties, children?: import("react").ReactNode } & Record<string, any>} props
 */
export function Land({ on, seed, height = 44, trees = 0, treeHeight, homes, lights, className, children, ...props }) {
  return (
    <div className={cn("land relative", `land-${on}`, on >= 2 && "dark", className)} {...props}>
      <Ridge on={on} seed={seed} height={height} trees={trees} treeHeight={treeHeight} homes={homes} lights={lights} />
      {children}
    </div>
  );
}

/**
 * Which hill each of `count` stretches of land is on, from the far side of
 * the page to the near: spread over what there is, never getting farther.
 * @param {number} count
 * @returns {Array<Hill["on"]>}
 */
export function hillsFor(count) {
  if (count === 1) return [4];
  if (count === 2) return [3, 5];
  return Array.from({ length: count }, (_, i) => /** @type {Hill["on"]} */ (Math.round(1 + (i * 4) / (count - 1))));
}
