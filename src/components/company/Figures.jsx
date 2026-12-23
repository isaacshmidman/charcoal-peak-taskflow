// @ts-check
/** @file The strip of canvas the climber and the dog are drawn on, and the way to press the dog. See Company.jsx. */
import { useEffect, useMemo, useRef, useState } from "react";
import { rises } from "@/components/sky/Scene";
import { AIR, CompanyScene, UNDER } from "@/components/climb/engine/company";
import { useStage } from "@/components/climb/engine/stage";
import { useSky } from "@/hooks/useSky";
import { askDog } from "@/lib/climb/fetch";
import { useLook } from "@/lib/climb/look";
import { landLine } from "@/lib/sky";
import { lastWay } from "@/lib/travel";
import { cn } from "@/lib/utils";
import { onCompanyNews } from "./company-news";

/**
 * @typedef {{
 *   doing: import("@/components/climb/engine/company").Doing, on?: number, seed?: number, height: number, width?: number,
 *   line?: Array<[number, number]>, box?: number, foot?: number, spot?: number, size?: number,
 *   stops?: import("@/components/climb/engine/company").Stop[], at?: number,
 *   pressable?: boolean, className?: string, style?: import("react").CSSProperties,
 * }} FiguresProps
 *   `on`, `seed`, `height`, `width`: as the `Ridge` has them. Or `line`, for
 *   land drawn another way, in a box `width` by `height` (`box`: how tall
 *   that box is on the page, when it is not the same). `foot`: that box is
 *   the lowest so many hundredths of what holds them, for a hill in a
 *   picture that fills it.
 *   `spot`: how far across they stay. `size`: 1 is a climber 58 pixels tall.
 */

/** @param {FiguresProps} props */
export default function Figures({ doing, on = 4, seed = 1, height, width = 1440, line, box, foot, spot = 0.6, size = 0.76, stops, at = 0, pressable = true, className, style }) {
  const [scene] = useState(() => new CompanyScene());
  const [canvas, redraw] = useStage(scene);
  const dog = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const { minutes } = useSky();
  const choice = useLook();
  const own = useMemo(() => line ?? landLine({ on, seed, height, width }), [line, on, seed, height, width]);

  useEffect(() => {
    scene.way = lastWay();
    scene.onDog = ({ x, y, here }) => {
      const button = dog.current;
      if (!button) return;
      button.style.transform = `translate(${Math.round(x - 22)}px, ${Math.round(y - 38)}px)`;
      button.style.visibility = here ? "visible" : "hidden";
    };
    return onCompanyNews((news) => {
      if (news === "hooray") scene.hooray();
      else scene.send(news === "out");
      redraw.current();
    });
  }, [scene, redraw]);

  useEffect(() => {
    Object.assign(scene, { doing, spot, k: size, land: { line: own, width, height, box: foot ? "rest" : box, under: foot ? 0 : UNDER }, stops: stops ?? [], at });
    redraw.current();
  }, [scene, redraw, doing, spot, size, own, width, height, box, foot, stops, at, minutes, choice]);

  return (
    <div
      data-testid="company"
      data-doing={doing}
      className={cn("hills-rise pointer-events-none absolute inset-x-0 z-[2]", className)}
      style={{ ...(foot ? { bottom: 0, height: `calc(${foot}% + ${AIR}px)` } : { bottom: `calc(100% - ${UNDER}px)`, height: (box ?? height) + AIR + UNDER }), ...rises(on, height), ...style }}
    >
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      {pressable && (
        <button
          ref={dog}
          type="button"
          data-testid="dog"
          aria-label={`Ask ${choice.name || "the dog"} what to do next`}
          title={`Ask ${choice.name || "the dog"} what to do next (f)`}
          onPointerEnter={() => { scene.dogHop = Math.max(scene.dogHop || 0, 0.35); }}
          onClick={() => { scene.love(); askDog(); }}
          className="pointer-events-auto absolute left-0 top-0 h-11 w-11 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sun-400"
          style={{ visibility: "hidden" }}
        />
      )}
    </div>
  );
}
