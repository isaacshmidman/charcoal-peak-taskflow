// @ts-check
/**
 * @file The top of a page: when it was begun and where the climb was that
 * day, filled in on printed lines as they are in a field notebook, with the
 * page's stamp beside them. On a phone it is one line, which opens to the
 * rest, so the title stands near the top.
 */
import { memo, useMemo, useState } from "react";
import { format } from "date-fns/format";
import { ChevronRight } from "lucide-react";
import { useMedia } from "@/hooks/useMedia";
import { cn } from "@/lib/utils";
import { useClimb } from "@/components/climb/ClimbContext";
import { sayDateTime } from "@/lib/clock";
import { toDateStr } from "@/lib/dates";
import { inMetres, peakName } from "@/lib/climb/metres";
import { minutesOf, partOfDay, sunTimes } from "@/lib/sun";
import Stamp from "./Stamp";

const SKY = { night: "After dark", dawn: "First light", day: "Broad daylight", dusk: "Low sun" };

/** @param {{ note: any, metresOn?: (day: string) => number }} props */
function PageHead({ note, metresOn }) {
  const climb = useClimb();
  const begun = useMemo(() => new Date(note.created_date || note.updated_date || Date.now()), [note.created_date, note.updated_date]);
  const day = toDateStr(begun);
  const metres = metresOn?.(day) || 0;
  const thisYear = begun.getFullYear() === new Date().getFullYear();
  const sky = SKY[partOfDay(minutesOf(begun), sunTimes(begun))];
  const phone = useMedia("(max-width: 639px)");
  const [open, setOpen] = useState(false);
  const fields = [
    ["Begun", `${format(begun, thisYear ? "EEE, MMM d" : "MMM d yyyy")}, ${sayDateTime(begun)}`],
    ["Sky", sky],
    ...(climb?.shown ? [["Peak", peakName(day)], ["Climbed", metres ? inMetres(metres) : "Nothing, a rest day"]] : []),
  ];
  const page = (
    <div className="flex items-start justify-between gap-5 sm:gap-8">
      <dl className="grid min-w-0 flex-1 gap-x-6 pt-1 min-[900px]:max-w-[30rem] min-[900px]:grid-cols-[1.15fr_1fr]" data-testid="page-head">
        {fields.map(([name, value], i) => (
          // Beside the list there is room for half of them; opened on a phone, all.
          <div key={name} className={cn("journal-field", (i === 1 || i === 3) && "sm:max-[899px]:hidden")}>
            <dt>{name}</dt>
            <dd className="by-hand">{value}</dd>
          </div>
        ))}
      </dl>
      <Stamp at={begun} metres={metres} postmark={[format(begun, "MMM d").toUpperCase(), format(begun, "yyyy")]} className="mr-1 h-[76px] w-[63px] shrink-0 rotate-2 sm:h-[92px] sm:w-[77px]" />
    </div>
  );
  if (!phone) return page;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        data-testid="page-head-line"
        className="by-hand -mx-1 flex min-h-11 max-w-full items-center gap-1.5 self-start rounded px-1 text-left text-[17px] text-ink-500 dark:text-ink-400"
      >
        <span className="truncate">{format(begun, thisYear ? "EEE, MMM d" : "MMM d yyyy")}, {sky.toLowerCase()}</span>
        <ChevronRight aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-90")} />
      </button>
      {open && page}
    </>
  );
}
export default memo(PageHead);
