// @ts-nocheck
/**
 * @file Whichever part of the mountain the address asks for
 * (lib/world/parts.js), at the side of it. The same panels are used where
 * the mountain can't be drawn; `stage` is the picture, or null.
 */
import { Navigate } from "react-router-dom";
import { useClimb } from "@/components/climb/ClimbContext";
import { useExpeditions } from "@/hooks/useExpeditions";
import { BOARD_PATH } from "@/lib/world/parts";
import Board from "./Board";
import Camp from "./Camp";
import Climbing from "./Climbing";
import Range from "./Range";
import Training from "./Training";
import Way from "./Way";

export default function Parts({ part, of, stage, plain = false, places, faces, spotBy, ui }) {
  const climb = useClimb();
  const { all, tags, ready, today } = useExpeditions();
  if (!climb.ready) return null;
  const { route, tasks, priorities, hidden, todayStart } = climb;
  const at = (id) => places.find((p) => p.id === id);
  const here = { stage, route, tasks, priorities, hidden, todayStart, ui };
  if (part === "climb") return <Climbing id={of} faces={faces} {...here} />;
  if (part === "camp") return <Camp place={at("camp")} {...here} />;
  if (part === "range") return <Range place={at("range")} {...here} />;
  if (part === "training") return <Training place={at("training")} {...here} />;
  if (!ready) return null;
  if (part === "expeditions") return <Board spot={spotBy?.("expeditions")} all={all} tags={tags} tasks={tasks} today={today} stage={stage} ui={ui} />;
  const way = all.find((e) => e.name === of);
  if (!way) return <Navigate to={BOARD_PATH} replace />;
  return <Way key={way.id} plain={plain} way={way} face={faces.find((f) => f.way?.id === way.id)} today={today} stage={stage} ui={ui} />;
}
