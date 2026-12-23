// @ts-check
/**
 * @file The stamp on a page of the journal: a small picture of the moment
 * it was begun. The sky is that hour's, the sun or the moon is where it
 * was, the mountain is that day's own, and its price is how far up it the
 * person got. It is printed, so it looks the same in both themes.
 */
import { memo, useId, useMemo } from "react";
import { hillPath, paletteAt, PALETTES, ridge, rng, treesOn } from "@/lib/sky";
import { isSunUp, minutesOf, skyProgress, sunTimes } from "@/lib/sun";
import { seedOf } from "@/lib/climb/metres";
import { toDateStr } from "@/lib/dates";

const [W, H] = [60, 72];

/** The edge of a stamp, torn along its holes. */
const EDGE = (() => {
  const r = 1.75;
  const side = (/** @type {number} */ long, /** @type {number} */ n) => {
    const step = long / n;
    return { step, flat: step - r * 2 };
  };
  const [across, down] = [side(W, 11), side(H, 13)];
  const run = (/** @type {number} */ n, /** @type {{ flat: number }} */ s, /** @type {[number, number]} */ d) => {
    const go = (/** @type {number} */ k) => `l${d[0] * k} ${d[1] * k}`;
    return Array.from({ length: n }, () => `${go(s.flat / 2)}a${r} ${r} 0 0 0 ${d[0] * r * 2} ${d[1] * r * 2}${go(s.flat / 2)}`).join("");
  };
  return `M0 0${run(11, across, [1, 0])}${run(13, down, [0, 1])}${run(11, across, [-1, 0])}${run(13, down, [0, -1])}Z`;
})();

/**
 * @param {{ at: Date, metres?: number, className?: string, postmark?: string[] }} props
 *   `at`: when the page was begun. `metres`: how far up that day got them.
 *   `postmark`: lines struck across its corner.
 */
function StampDrawing({ at, metres = 0, className, postmark }) {
  const clip = useId();
  const day = toDateStr(at);
  const minutes = minutesOf(at);
  const picture = useMemo(() => {
    const sun = sunTimes(at);
    const up = isSunUp(minutes, sun);
    const p = paletteAt(minutes, sun, false);
    const deep = PALETTES.dark.night;
    // At night the stamp is night, whatever the theme.
    const night = !up && (minutes < sun.dawn || minutes > sun.dusk);
    const colours = night ? { ...deep, sky: ["#0b1c36", "#1d3a5c", "#3f6c86"], hill: ["#33566e", "#27465d", "#1b3549", "#142a3c", "#0d2030", "#081621"] } : p;
    const seed = seedOf(day);
    const r = rng(seed * 7 + 1);
    const progress = skyProgress(minutes, sun);
    const top = { x: 19 + r() * 22, y: 24 + r() * 7, w: 21 + r() * 7 };
    const near = ridge({ width: W, y: 55, amp: 7, seed: seed % 9973, rough: 0.45, detail: 5 });
    const far = ridge({ width: W, y: 45, amp: 10, seed: (seed % 7919) + 3, rough: 0.5, detail: 5 });
    return { up, colours, night, top, body: up ? p.body : "#f7f1d6", x: 10 + progress * 40, y: 33 - Math.sin(Math.PI * progress) * 19, near: hillPath(near, H + 4), far: hillPath(far, H + 4), trees: treesOn(near, { count: 9, height: 9, seed: seed % 881 }) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, minutes]);
  const { colours: c, top } = picture;
  const foot = 58;
  const p = (/** @type {number} */ dx, /** @type {number} */ up) => `${(top.x + dx * top.w).toFixed(1)} ${(foot - up * (foot - top.y)).toFixed(1)}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true" data-testid="stamp" style={{ overflow: "visible" }}>
      <defs>
        <clipPath id={`${clip}w`}><rect x="4.5" y="4.5" width={W - 9} height={H - 9} rx="1" /></clipPath>
        <linearGradient id={`${clip}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sky[0]} /><stop offset=".5" stopColor={c.sky[1]} /><stop offset=".78" stopColor={c.sky[2]} />
        </linearGradient>
      </defs>
      <path d={EDGE} fill="#fffdf6" style={{ filter: "drop-shadow(0 .6px .7px rgb(40 26 8 / .35))" }} />
      <g clipPath={`url(#${clip}w)`}>
        <rect width={W} height={H} fill={`url(#${clip}s)`} />
        {picture.night && [[12, 12], [26, 9], [41, 14], [50, 24], [17, 23], [34, 19]].map(([x, y]) => <circle key={x} cx={x} cy={y} r=".55" fill="#fff" opacity=".85" />)}
        <circle cx={picture.x} cy={picture.y} r="9" fill={c.glow} opacity=".35" />
        <circle cx={picture.x} cy={picture.y} r="4.8" fill={picture.body} />
        <path d={picture.far} fill={c.hill[0]} />
        <path d={`M${p(-1.1, 0)}L${p(-0.42, 0.62)}L${p(-0.3, 0.56)}L${p(0, 1)}L${p(0.28, 0.6)}L${p(0.4, 0.66)}L${p(1.1, 0)}Z`} fill={c.hill[1]} />
        <path d={`M${p(0, 1)}L${p(0.28, 0.6)}L${p(0.4, 0.66)}L${p(1.1, 0)}H${(top.x - top.w * 0.12).toFixed(1)}L${p(0.1, 0.4)}L${p(-0.08, 0.62)}Z`} fill={c.hill[2]} />
        <path d={`M${p(0, 1)}L${p(-0.17, 0.79)}L${p(-0.08, 0.8)}L${p(-0.02, 0.72)}L${p(0.07, 0.79)}L${p(0.165, 0.765)}Z`} fill="#fff" />
        <path d={picture.trees} fill={c.hill[4]} />
        <path d={picture.near} fill={c.hill[4]} />
        {metres > 0 && <text x="7.5" y="13.4" fontSize="7.4" fontWeight="700" fill={picture.night ? "#fff" : "#0e323c"} letterSpacing="-.1">{metres}</text>}
      </g>
      {postmark && (
        <g transform="translate(-5 57) rotate(-12)" fill="none" className="stroke-[#31424a] dark:stroke-[#d9c8a4]" strokeWidth=".9" opacity=".7">
          <circle r="15.5" /><circle r="10.4" strokeWidth=".6" />
          {[-7, -2.4, 2.4, 7].map((y) => <path key={y} d={`M16.5 ${y}q4-2.4 8 0t8 0 8 0 8 0 8 0`} />)}
          <g className="fill-[#31424a] dark:fill-[#d9c8a4]" stroke="none" fontWeight="600" textAnchor="middle" fontSize="5.1">
            {postmark.map((line, i) => <text key={line} y={i * 5.6 - (postmark.length - 1) * 2.8 + 1.8}>{line}</text>)}
          </g>
        </g>
      )}
    </svg>
  );
}
export default memo(StampDrawing);
