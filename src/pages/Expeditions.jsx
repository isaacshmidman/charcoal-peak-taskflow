// @ts-nocheck
/**
 * @file Expeditions: goals too big for a day, as mountains of their own.
 *
 *   /Expeditions            all of them, and setting off on another
 *   /Expeditions?to=Thesis  one of them, to climb up through
 *
 * An expedition is a tag with a little more to it (backend/lib/
 * expedition.js), so its steps are tasks like any other: on Today, on the
 * calendar, in the climb, and within reach of every AI app connected.
 */
import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import Expedition from "@/components/climb/expedition/Expedition";
import Expeditions from "@/components/climb/expedition/Expeditions";
import { expeditionPath } from "@/components/climb/expedition/paths";
import SetOff from "@/components/climb/expedition/SetOff";
import { useClimb } from "@/components/climb/ClimbContext";
import { useTaskDialogs } from "@/components/tasks/useTaskDialogs";
import { useExpeditions } from "@/hooks/useExpeditions";
import { useShortcutEvent } from "@/hooks/useShortcutEvent";
import { SHORTCUT_EVENTS } from "@/lib/shortcuts";
import "@/components/climb/climb.css";

export default function ExpeditionsPage() {
  const { tasks } = useClimb();
  const { all, tags, ready, today } = useExpeditions();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const dialogs = useTaskDialogs(tasks);
  const to = params.get("to") || "";
  const way = all.find((e) => e.name === to);
  // `?new` opens the plan, with a tag's name in it for one that is there already.
  const wanted = params.get("new");
  const [planning, setPlanning] = useState(null);
  const start = planning ?? wanted;

  // On an expedition a new task is a step of it.
  useShortcutEvent(SHORTCUT_EVENTS.newTask, () => (way ? dialogs.openNew({ tags: [way.name] }) : dialogs.openNew()));

  const close = () => {
    setPlanning(null);
    if (wanted != null) setParams((now) => { const next = new URLSearchParams(now); next.delete("new"); return next; }, { replace: true });
  };

  return (
    <div className="fixed inset-0 overflow-hidden" data-testid="expeditions-page">
      {!ready ? <div className="sky absolute inset-0" />
        : way ? <Expedition key={way.id} way={way} today={today} ui={dialogs} />
          : to ? <Navigate to="/Expeditions" replace />
            : <Expeditions all={all} tags={tags} tasks={tasks} onNew={setPlanning} />}
      <SetOff
        open={ready && start != null}
        onOpenChange={(open) => { if (!open) close(); }}
        start={start || ""}
        tags={tags}
        tasks={tasks}
        today={today}
        ui={dialogs}
        onDone={(name) => { setPlanning(null); navigate(expeditionPath(name)); }}
      />
      {dialogs.dialogs}
    </div>
  );
}
