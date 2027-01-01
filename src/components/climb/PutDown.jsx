// @ts-check
/**
 * @file When a climb ends, what was put down for later during it: "2 things
 * put down for later", which opens them in the list. It is a line on the
 * "Climbed" panel when the thing was finished, and the app's message when
 * the climb was left some other way.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { showDeleteToast } from "@/components/tasks/DeleteToast";
import { usePitch } from "@/lib/climb/pitch";
import { forgetPutDown, readPutDown, stillPutDown } from "@/lib/climb/put-down";
import { lightRow } from "@/lib/light-row";
import { tagsPath } from "@/lib/navigation";
import { readFolded, writeFolded } from "@/lib/task-headings";
import { usePanelSlot } from "./usePanelSlot";

const PANEL = '[data-testid="climbed"]';
/** Long enough for the "Climbed" panel to be drawn, if it is going to be. */
const PANEL_WAIT_MS = 500;

/** "1 thing put down for later" @param {number} n */
const said = (n) => `${n} thing${n === 1 ? "" : "s"} put down for later`;

/** @param {{ tasks: any[] }} props */
export default function PutDown({ tasks }) {
  const at = usePitch()?.startedAt || 0;
  const navigate = useNavigate();
  const [ended, setEnded] = useState(/** @type {import("@/lib/climb/put-down").Thought[] | null} */ (null));

  useEffect(() => {
    const kept = readPutDown();
    // What is kept is of a climb that is no longer on.
    if (!kept || kept.at === at) return;
    forgetPutDown();
    setEnded(kept.items);
  }, [at]);

  const ids = useMemo(() => (ended ? stillPutDown(ended, tasks) : []), [ended, tasks]);
  const slot = usePanelSlot(`${PANEL} .world-part-body`, (body, made) => {
    const says = body.querySelector("[role=status]");
    if (says) says.after(made);
    else body.append(made);
  });

  const open = useCallback((/** @type {string[]} */ wanted) => {
    // They have no date, and that heading may have been folded away.
    const folded = readFolded();
    if (folded.delete("date:No date")) writeFolded(folded);
    setEnded(null);
    navigate(tagsPath());
    lightRow(wanted);
  }, [navigate]);

  // Read when the wait is over, not when it began.
  const latest = useRef(ids);
  latest.current = ids;
  useEffect(() => {
    if (!ended) return undefined;
    const timer = setTimeout(() => {
      const wanted = latest.current;
      if (document.querySelector(PANEL) || !wanted.length) return;
      setEnded(null);
      showDeleteToast({ label: said(wanted.length), action: { label: "Show them", run: () => open(wanted) } });
    }, PANEL_WAIT_MS);
    return () => clearTimeout(timer);
  }, [ended, open]);

  // The panel it was written on has gone: it has been said.
  const shown = useRef(false);
  useEffect(() => {
    if (slot && ended) shown.current = true;
    else if (!slot && shown.current) { shown.current = false; setEnded(null); }
  }, [slot, ended]);

  if (!slot || !ids.length) return null;
  return createPortal(
    <button
      type="button"
      onClick={() => open(ids)}
      data-testid="put-down-count"
      className="-mx-2 mt-2 rounded-full px-2 py-1.5 text-[15px] font-medium text-ink-100 underline underline-offset-4 outline-none hover:bg-white/10 hover:text-ink-50 focus-visible:ring-2 focus-visible:ring-sun-400"
    >
      {said(ids.length)}
    </button>,
    slot,
  );
}
