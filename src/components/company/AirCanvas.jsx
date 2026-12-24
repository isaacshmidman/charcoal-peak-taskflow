// @ts-check
/** @file The canvas the air is drawn on. See Air.jsx. */
import { useState } from "react";
import { AirScene } from "@/components/climb/engine/air";
import { useStage } from "@/components/climb/engine/stage";

export default function AirCanvas() {
  const [scene] = useState(() => new AirScene());
  const [canvas] = useStage(scene);
  return <canvas ref={canvas} className="absolute inset-0 h-full w-full" />;
}
