// @ts-nocheck
/**
 * @file The mountain where it can't be drawn (a browser or a machine with no
 * 3D): the same places with the same few facts, as a plain list on the sky.
 */
import { Link } from "react-router-dom";
import { Map as MapIcon, Mountain } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { unfoldMap } from "@/lib/climb/unfold";
import { glanceOf } from "@/lib/world/glance";
import { NIGHT } from "@/lib/world/night";
import { climbPath } from "@/lib/world/parts";
import { cn } from "@/lib/utils";

export default function Plain({ places, known, next, shown, parts, night, onTick, onAnyway }) {
  if (parts) return <div className={cn("world world-plain", night && "dark")} style={night ? NIGHT : undefined} data-testid="world-plain">{parts}</div>;
  return (
    <div className="world world-plain sky on-sky" data-testid="world-plain">
      <div className="mx-auto max-w-5xl px-[var(--gutter)] pb-32 pt-[calc(var(--header-height)+1.25rem)]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="ds-page-title">The mountain</h1>
            <p className="ds-page-sub">
              {onAnyway ? "This computer would be slow to draw it in 3D, so here is everything on it." : "This browser can't draw it in 3D, so here is everything on it."}
              {onAnyway && <button type="button" onClick={onAnyway} className="ml-1.5 rounded font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">Draw it anyway</button>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
          {shown && <Button asChild className="h-11 px-5"><Link to={climbPath()}><Mountain className="mr-2 h-4 w-4" />Pick something to climb</Link></Button>}
          <Button type="button" variant="outline" className="h-11 px-5" onClick={unfoldMap}><MapIcon className="mr-2 h-4 w-4" />Unfold the map</Button>
          </div>
        </div>
        {next && (
          <div className="mt-5 flex items-center gap-3">
            <Checkbox size="task" checked={false} onCheckedChange={() => onTick(next.task)} aria-label={`Finish ${next.task.title}`} />
            <span className="min-w-0"><span className="block truncate font-medium">{next.task.title}</span><span className="block text-sm opacity-75">{next.why}</span></span>
            {shown && <Link to={climbPath(next.task.id)} className="shrink-0 rounded font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">Climb it</Link>}
          </div>
        )}
        <ol aria-label="Places" className="mt-6 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {places.map((place) => {
            const { line, facts } = glanceOf(place, known);
            return (
              <li key={place.id} className="border-t border-ink-900/15 dark:border-white/15">
                <Link to={place.to} className="block rounded-lg py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <b className="text-[17px] font-semibold">{place.name}</b>
                  <span className="block text-sm">{line}</span>
                  {facts.length > 0 && <span className="block text-sm opacity-75">{facts.map((f) => `${f.n} ${f.label}`).join(", ")}</span>}
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
