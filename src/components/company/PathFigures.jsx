// @ts-check
/** @file The canvas for the climber on a path. See OnTheWay.jsx. */
import { useEffect, useRef, useState } from "react";
import { PathScene } from "@/components/climb/engine/company";
import { useStage } from "@/components/climb/engine/stage";
import { useSky } from "@/hooks/useSky";
import { useLook } from "@/lib/climb/look";
import { onCompanyNews } from "./company-news";

/** @typedef {{ at: (t: number) => number[], width: number, height: number, place: number, done: number }} PathProps  `at`: the path, from 0 at its foot to 1 at its top, in a picture `width` by `height`. `place`: where they stand on it */

/** @param {PathProps} props */
export default function PathFigures({ at, width, height, place, done }) {
  const [scene] = useState(() => new PathScene());
  const [canvas, redraw] = useStage(scene);
  const { minutes } = useSky();
  const choice = useLook();
  const before = useRef(done);
  useEffect(() => {
    Object.assign(scene, { at, width, height, goal: place });
    // The stops move down the picture as one is finished, so they start a stop lower and walk up to it.
    if (done > before.current) scene.back(0.05);
    before.current = done;
    redraw.current();
  }, [scene, redraw, at, width, height, place, done, minutes, choice]);
  useEffect(() => onCompanyNews((news) => { scene.away = news === "out" || (news === "hooray" && scene.away); redraw.current(); }), [scene, redraw]);
  return <canvas ref={canvas} aria-hidden="true" data-testid="on-the-way" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
