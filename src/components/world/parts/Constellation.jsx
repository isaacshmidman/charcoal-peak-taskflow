// @ts-nocheck
/**
 * @file What was finished today, joined up in the sky over camp. Each star
 * keeps its place among the others when you look about; the names are
 * written beside them where there is room.
 */
import { useEffect, useMemo, useRef } from "react";
import { chance } from "@/lib/climb/terrain";

const RAD = Math.PI / 180;

export default function Constellation({ stage, names, seed }) {
  const drawing = useRef(null);
  const stars = useMemo(() => names.map((name, i) => ({
    name,
    x: names.length === 1 ? 0.5 : (i + 0.5) / names.length + (chance(i, seed + 3) - 0.5) * (0.5 / names.length),
    y: 0.12 + chance(i * 3 + 1, seed + 7) * 0.76,
  })), [names, seed]);

  useEffect(() => {
    const el = drawing.current;
    if (!el || !stars.length) return undefined;
    const [dots, texts, line] = [[...el.querySelectorAll("circle")], [...el.querySelectorAll("text")], el.querySelector("path")];
    let shape = "";
    let ways = [];
    const place = (s) => {
      const { play, width: w, height: h, room } = s;
      if (play?.kind !== "camp" || !s.stand) { el.style.opacity = "0"; return; }
      el.style.opacity = "1";
      // Where each is in the sky: worked out once for this window, for someone looking straight out.
      const now = `${w}x${h}x${Math.round(room.wantX)}x${Math.round(room.wantY)}`;
      const left = -room.wantX * 2;
      const free = w - left;
      if (now !== shape) {
        shape = now;
        const f = h / 2 / Math.tan(29 * RAD);
        const [cx, cy] = [w / 2 - room.wantX, h / 2 - room.wantY];
        const tall = h - room.wantY * 2;
        const box = { x: left + free * 0.09, w: free * 0.8, y: Math.max(76, tall * 0.13), h: tall * 0.32 };
        const out = Math.atan2(play.place.x, play.place.z);
        ways = stars.map((star) => ({ turn: out - Math.atan((box.x + star.x * box.w - cx) / f), tilt: play.tilt + Math.atan((cy - box.y - star.y * box.h) / f) }));
      }
      const small = free < 560;
      const room1 = (free * 0.8) / stars.length;
      const taken = [];
      const at = ways.map(({ turn, tilt }) => {
        const p = s.camera.position.clone();
        p.x += Math.sin(turn) * Math.cos(tilt) * 400; p.y += Math.sin(tilt) * 400; p.z += Math.cos(turn) * Math.cos(tilt) * 400;
        return s.onScreen(p);
      });
      line.setAttribute("d", at.map((p, i) => (p.behind ? "" : `${i && !at[i - 1].behind ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)).join(""));
      at.forEach((p, i) => {
        for (const dot of [dots[i * 2], dots[i * 2 + 1]]) { dot.setAttribute("cx", p.x); dot.setAttribute("cy", p.y); dot.style.display = p.behind ? "none" : ""; }
        const most = Math.floor((room1 * 1.25) / (small ? 6 : 7.4));
        const name = stars[i].name.length > most ? `${stars[i].name.slice(0, most - 1).trim()}…` : stars[i].name;
        const half = name.length * (small ? 3 : 3.7);
        const x = Math.max(left + half + 8, Math.min(w - half - 8, p.x));
        const y = (i % 2 ? [-17, 27] : [27, -17]).map((d) => p.y + d).find((v) => taken.every(([a, b, far]) => Math.abs(b - v) > 17 || Math.abs(a - x) > far + half + 8));
        const show = !p.behind && room1 > 76 && y != null;
        texts[i].style.display = show ? "" : "none";
        if (show) { taken.push([x, y, half]); texts[i].setAttribute("x", x); texts[i].setAttribute("y", y); if (texts[i].textContent !== name) texts[i].textContent = name; }
      });
    };
    stage.watchers.add(place);
    stage.wake(400);
    return () => { stage.watchers.delete(place); };
  }, [stage, stars]);

  if (!stars.length) return null;
  return (
    <svg ref={drawing} aria-hidden="true" className="world-stars">
      <path fill="none" stroke="#ffd678" strokeOpacity="0.6" strokeWidth="1.6" strokeDasharray="2 6" strokeLinecap="round" />
      {stars.map((star, i) => <g key={i}><circle r="11" fill="#ffd678" opacity="0.22" /><circle r="3.6" fill="#fff6dc" /><text textAnchor="middle" fill="#e9eef0" /></g>)}
    </svg>
  );
}
