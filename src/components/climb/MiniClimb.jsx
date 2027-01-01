// @ts-nocheck
/**
 * @file The climber, wherever you are in the app: a small piece of today's
 * mountain with them on it, and the metres so far. It is the way in to the
 * mountain. While something is being climbed it is the clock instead, and
 * the way back to it.
 */
import { Link, useLocation } from "react-router-dom";
import { inMetres } from "@/lib/climb/metres";
import NavTip from "@/components/nav/NavTip";
import { usePref } from "@/lib/device-prefs";
import { clockOf } from "@/lib/climb/pitch";
import { cn } from "@/lib/utils";
import { climbPath, MOUNTAIN_PATH, TODAY_PATH } from "@/lib/world/parts";
import { useClimb } from "./ClimbContext";
import { usePitchClock } from "./usePitchClock";
import Profile, { HikerMark } from "./Profile";
import "./climb.css";

/** What the way in is called, for someone who can't see the picture. */
function says(route) {
  if (!route.stops.length) return "The climb. Nothing on it today";
  if (route.at === route.stops.length) return `The climb. ${route.name}, all ${inMetres(route.top)} climbed`;
  return `The climb. ${inMetres(route.climbed)} of ${inMetres(route.top)} up ${route.name}`;
}

/** In the navigation along the top. */
export function NavClimb() {
  const { route, ready, shown } = useClimb();
  const { pitch, seconds, left, over, resting, since } = usePitchClock();
  const here = useLocation().pathname === MOUNTAIN_PATH;
  const singleKeys = usePref("singleKeys") === "on";
  if (!shown && !pitch) return null;
  if (pitch) {
    return (
      <Link
        to={climbPath(pitch.taskId)}
        aria-label={over ? `Time's up: ${pitch.title}` : since ? `${since}: ${pitch.title}` : `Climbing: ${pitch.title}`}
        title={since ? `${since}: ${pitch.title}` : pitch.title}
        data-testid="nav-climb"
        className={cn("mr-1 flex h-10 shrink-0 items-center gap-1 rounded-full bg-sun-400 px-1.5 text-[15px] font-semibold tabular-nums text-ink-950 outline-none min-[1400px]:pl-2 min-[1400px]:pr-3.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", over && "motion-safe:animate-pulse")}
      >
        <HikerMark stepping={!resting && !over} className="h-7 w-7" />
        {/* Up to a small laptop the navigation has room for the climber alone. */}
        <span className="max-[1399px]:sr-only">{over ? "Time" : since ? since.replace("Paused since", "Since") : clockOf(pitch.minutes ? left : seconds)}</span>
      </Link>
    );
  }
  const label = says(route);
  return (
    <NavTip label="Today's way up" keys={singleKeys ? "g m" : undefined}>
    <Link
      to={TODAY_PATH}
      aria-label={label}
      aria-current={here ? "page" : undefined}
      data-testid="nav-climb"
      className={cn("mr-0.5 flex h-10 shrink-0 items-center gap-2 rounded-full px-1.5 text-sm font-medium tabular-nums text-ink-800 outline-none transition-colors hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-200 min-[1400px]:pr-3.5", here && "bg-selected")}
    >
      <Profile route={route} width={74} height={32} figure={16} stepping={here} className="hidden min-[1400px]:block [--profile-line:currentColor]" />
      <HikerMark className="h-7 w-7 min-[1400px]:hidden" />
      <span className="hidden min-w-[2.6rem] min-[1400px]:block">{ready && route.stops.length ? inMetres(route.climbed) : ""}</span>
    </Link>
    </NavTip>
  );
}

/** The way in from a page's own picture. `small`: the climber alone, where there is no room for words. */
export function ClimbDoor({ className, small = false }) {
  const { route, ready, shown } = useClimb();
  if (!shown || !ready || !route.stops.length) return null;
  const done = route.at === route.stops.length;
  const words = done ? "See the view" : route.at ? "Keep climbing" : "Start climbing";
  const door = (
    <Link
      to={TODAY_PATH}
      aria-label={small ? words : undefined}
      data-testid="climb-door"
      className={cn(
        "group inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--hill-5)] text-[15px] font-semibold text-white outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transform-none",
        small ? "h-9 w-9 justify-center" : "h-11 pl-2.5 pr-5",
        className,
      )}
    >
      <HikerMark cheer={done} className={small ? "h-6 w-6" : "h-8 w-8"} />
      {!small && words}
    </Link>
  );
  // Alone, it is a picture: it gets the same quick label as the buttons beside it.
  return small ? <NavTip label={`${words}: ${route.name}`}>{door}</NavTip> : door;
}

/** On a phone: along the top edge of the tab bar, which becomes the mountain. */
export function TabRidge() {
  const { route, shown } = useClimb();
  const { pitch, seconds, left, over, resting, since } = usePitchClock();
  const here = useLocation().pathname === MOUNTAIN_PATH;
  if (here || (!shown && !pitch)) return null;
  const total = route.stops.length;
  const at = total ? route.at / total : 0;
  const x = 5 + at * 86;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[26px] -translate-y-full">
      <svg viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <path d="M0 27V24L100 9V27z" fill="var(--hill-5)" />
        <path d="M0 24 100 9" stroke="var(--edge-3)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {total > 0 && <path d={`M0 24L${x} ${24 - x * 0.15}`} stroke="#ffc02e" strokeWidth="3" vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* Only the climber can be pressed: the rest of the slope lies over the page. */}
      <Link
        to={pitch ? climbPath(pitch.taskId) : TODAY_PATH}
        aria-label={pitch ? (over ? `Time's up: ${pitch.title}` : since ? `${since}: ${pitch.title}` : `Climbing: ${pitch.title}`) : says(route)}
        data-testid="tab-climb"
        className="pointer-events-auto absolute flex items-center gap-0.5 rounded-full px-2 pb-2 pt-1.5 outline-none transition-[left,top] duration-1000 touch-manipulation focus-visible:ring-2 focus-visible:ring-sun-400"
        style={{ left: `clamp(0px, calc(${x}% - 19px), calc(100% - 92px))`, top: `${24 - x * 0.15 - 31}px` }}
      >
        <HikerMark className="h-6 w-6 text-white" stepping={Boolean(pitch) && !resting && !over} cheer={total > 0 && route.at === total} />
        {(pitch || total > 0) && (
          <span className={cn("rounded-full px-1.5 py-[3px] text-[11px] font-semibold tabular-nums leading-none", pitch ? "bg-sun-400 text-ink-950" : "bg-[var(--hill-5)] text-white")}>
            {pitch ? (over ? "Time" : since ? since.replace("Paused since", "Since") : clockOf(pitch.minutes ? left : seconds)) : inMetres(route.climbed)}
          </span>
        )}
      </Link>
    </div>
  );
}
