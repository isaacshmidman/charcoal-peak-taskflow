// @ts-nocheck
/** @file The names of the real mountains, over each as it stands out there. */
import { useEffect, useRef } from "react";
import { inMetres, MOUNTAINS } from "@/lib/climb/metres";
import { cn } from "@/lib/utils";

export default function Peaks({ stage, index }) {
  const names = useRef([]);
  useEffect(() => {
    const place = (s) => names.current.forEach((el, i) => {
      const peak = s.peaks?.[i];
      if (!el || !peak) return;
      const p = s.onScreen(peak.at);
      const off = s.play?.kind !== "range" || p.behind || p.x < -80 || p.x > s.width + 80;
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
      el.toggleAttribute("data-away", off);
    });
    stage.watchers.add(place);
    stage.wake(400);
    return () => { stage.watchers.delete(place); };
  }, [stage]);
  return (
    <div aria-hidden="true">
      {MOUNTAINS.map((m, i) => (
        <p key={m.name} data-away="" ref={(el) => { names.current[i] = el; }} className={cn("world-peak", i === index && "is-now")}><b>{m.name}</b>{inMetres(m.height)}</p>
      ))}
    </div>
  );
}
