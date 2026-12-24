// @ts-check
/** @file The climber on the path up the tasks (sky/TrailPicture.jsx), a stop higher for each one finished. */
import { lazy, Suspense } from "react";
import { useClimb } from "@/components/climb/ClimbContext";

const PathFigures = lazy(() => import("./PathFigures"));

/** @param {import("./PathFigures").PathProps} props */
export default function OnTheWay(props) {
  if (!useClimb()?.shown) return null;
  return <Suspense fallback={null}><PathFigures {...props} /></Suspense>;
}
