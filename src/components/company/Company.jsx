// @ts-check
/**
 * @file The climber and the dog on a page's own ridge (engine: climb/
 * engine/company.js). Put it beside the `Ridge` they stand on, in the same
 * holder, with the same numbers:
 *
 *   <Ridge on={4} seed={6} height={46} />
 *   <Company doing="camp" on={4} seed={6} height={46} spot={0.7} />
 *
 * They are part of the picture, hidden from screen readers and in nobody's
 * way; only the dog can be pressed, and it goes to fetch something to do.
 * Turning the climb off in Settings takes them away.
 */
import { lazy, Suspense } from "react";
import { useClimb } from "@/components/climb/ClimbContext";
import { climbShown } from "@/lib/climb/shown";

const Figures = lazy(() => import("./Figures"));

/** @typedef {import("./Figures").FiguresProps} CompanyProps */

/** @param {CompanyProps} props */
export default function Company(props) {
  // Outside the app's frame (signing in) there is no climb to ask.
  const climb = useClimb();
  if (climb ? !climb.shown : !climbShown()) return null;
  return <Suspense fallback={null}><Figures {...props} /></Suspense>;
}
