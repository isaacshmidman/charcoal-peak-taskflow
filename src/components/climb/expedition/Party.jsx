// @ts-nocheck
/** @file The climber and the dog on an expedition (engine/party.js), wherever they are on it. */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { BOX, PartyScene } from "@/components/climb/engine/party";
import { useStage } from "@/components/climb/engine/stage";
import { useSky } from "@/hooks/useSky";
import { useLook } from "@/lib/climb/look";

/**
 * @param {{ tall: import("@/lib/climb/tall").Tall, place: number, onMove: (x: number, y: number, going: boolean) => void, onArrive: () => void }} props
 *   `place`: how far along the way they are to stand, 0 to 1
 */
const Party = forwardRef(function Party({ tall, place, onMove, onArrive }, ref) {
  const [scene] = useState(() => new PartyScene());
  const [canvas, redraw] = useStage(scene);
  const { minutes } = useSky();
  const choice = useLook();
  const heard = useRef({ onMove, onArrive });
  heard.current = { onMove, onArrive };
  useEffect(() => {
    scene.onMove = (x, y, going) => {
      if (canvas.current) canvas.current.style.transform = `translate(${(x - BOX.x).toFixed(1)}px, ${(y - BOX.y).toFixed(1)}px)`;
      heard.current.onMove(x, y, going);
    };
    scene.onArrive = () => heard.current.onArrive();
  }, [scene, canvas]);
  useEffect(() => {
    Object.assign(scene, { at: tall.at, length: tall.length, goal: place });
    redraw.current();
  }, [scene, redraw, tall, place, minutes, choice]);
  useImperativeHandle(ref, () => ({ celebrate: (...args) => scene.celebrate(...args), where: () => scene.where() }), [scene]);
  return <canvas ref={canvas} aria-hidden="true" data-testid="expedition-party" className="pointer-events-none absolute left-0 top-0" style={{ width: BOX.w, height: BOX.h }} />;
});
export default Party;
