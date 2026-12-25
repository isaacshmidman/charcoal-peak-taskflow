// @ts-nocheck
/**
 * @file The guides' board: every expedition, the ones under way and the
 * ones that got there, and room for the next. Each is a mountain on the
 * land, and pressing one goes to it.
 */
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { format } from "date-fns/format";
import { Button } from "@/components/ui/button";
import MiniMountain from "@/components/climb/expedition/MiniMountain";
import SetOff from "@/components/climb/expedition/SetOff";
import { fromDateStr } from "@/lib/dates";
import { inMetres } from "@/lib/climb/metres";
import { stepsOf, timeLeft, whereabouts } from "@/lib/climb/expedition";
import { BOARD_PATH, expeditionPath } from "@/lib/world/parts";
import Panel from "./Panel";

/** Tags with enough still to do to be one. */
function couldBe(tags, tasks) {
  const names = new Set([...tags.map((t) => t.name), ...tasks.flatMap((t) => t.tags || [])]);
  const taken = new Set(tags.filter((t) => t.expedition_json).map((t) => t.name));
  return [...names]
    .filter((name) => !taken.has(name))
    .map((name) => ({ name, open: stepsOf(name, tasks).filter((t) => t.status !== "done").length }))
    .filter((t) => t.open >= 3)
    .sort((a, b) => b.open - a.open)
    .slice(0, 4);
}

export default function Board({ stage, spot, all, tags, tasks, today, ui }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // `new` opens the plan, with a tag's name in it for one that is there already.
  const wanted = params.get("new");
  const [planning, setPlanning] = useState(null);
  const start = planning ?? wanted;
  const under = all.filter((way) => !way.stored.reached).length;
  const ideas = couldBe(tags, tasks);
  useEffect(() => { stage?.leave({ stay: true }); if (spot) stage?.standAt(spot, { ms: 1500 }); else stage?.whole(); }, [stage, spot]);
  const close = () => { setPlanning(null); if (wanted != null) navigate(BOARD_PATH, { replace: true }); };

  return (
    <Panel stage={stage} label="Expeditions" className="is-tall" data-testid="expeditions">
      <h1 className="ds-page-title">Expeditions</h1>
      <p className="mt-1 text-[15px] text-ink-200">{!all.length ? "A big goal is a mountain that takes weeks." : under ? `${under} under way${all.length > under ? `, ${all.length - under} climbed` : ""}` : `${all.length} climbed`}</p>
      <ul aria-label="Your expeditions" className="mt-3">
        {all.map((way) => (
          <li key={way.id}>
            <Link to={expeditionPath(way.name)} aria-label={`${way.name}. ${way.total ? `${way.at} of ${way.total} steps` : "No steps yet"}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sun-400">
              <MiniMountain way={way} className="h-14 w-20 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-[17px] font-semibold tracking-[-0.015em]">{way.name}</span>
                <span className="block truncate text-[15px] text-ink-200">{way.stored.reached ? `${inMetres(way.height)}, reached ${format(fromDateStr(way.stored.reached), "MMM d, yyyy")}` : way.total ? `${way.at} of ${way.total} steps${timeLeft(way) ? `, ${timeLeft(way).toLowerCase()}` : ""}` : whereabouts(way)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Button className="mt-3 h-11 gap-1.5 px-5 text-[15px]" onClick={() => setPlanning("")}><Plus aria-hidden="true" className="h-4 w-4" />Plan an expedition</Button>
      {ideas.length > 0 ? (
        <section aria-label="Ideas" className="mt-5">
          <p className="text-[15px] text-ink-200">Or make one of a tag you have:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {ideas.map((idea) => <Button key={idea.name} type="button" variant="outline" className="h-9 max-w-full gap-1.5" onClick={() => setPlanning(idea.name)}><span className="truncate">{idea.name}</span> <span className="text-ink-300">{idea.open} to do</span></Button>)}
          </div>
        </section>
      ) : <p className="mt-4 text-[15px] text-ink-300">Its steps are ordinary tasks with its name as their tag, so they&apos;re on Today and the calendar too.</p>}
      <SetOff
        open={start != null}
        onOpenChange={(open) => { if (!open) close(); }}
        start={start || ""}
        tags={tags}
        tasks={tasks}
        today={today}
        ui={ui}
        onDone={(name) => { setPlanning(null); navigate(expeditionPath(name)); }}
      />
    </Panel>
  );
}
