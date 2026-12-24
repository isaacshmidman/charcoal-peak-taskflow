// @ts-nocheck
/** @file The top right of every part of the climb: sound, and Climb · Camp · Range · Expeditions. */
import { Link } from "react-router-dom";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { headerIconButton } from "@/components/PageHeader";
import { setSound, useSound } from "@/lib/climb/sound";

const VIEWS = [
  { view: "", label: "Climb" },
  { view: "camp", label: "Camp" },
  { view: "range", label: "Range" },
  { view: "expeditions", label: "Expeditions", to: "/Expeditions" },
];

export default function ClimbBar({ view = "" }) {
  const on = useSound();
  return (
    <div className="flex items-center gap-1 sm:gap-1.5">
      <Button type="button" variant="ghost" size="icon" className={headerIconButton} aria-pressed={on} aria-label="Sound" title={on ? "Turn sound off" : "Turn sound on"} onClick={() => setSound(!on)}>
        {on ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </Button>
      <nav aria-label="Parts of the climb" className="ds-seg shrink-0">
        {VIEWS.map((v) => (
          <Link
            key={v.label}
            to={v.to || (v.view ? `/Climb?view=${v.view}` : "/Climb")}
            data-on={v.view === view ? "true" : undefined}
            aria-current={v.view === view ? "page" : undefined}
            className="ds-seg-item px-2.5 py-1.5 text-sm sm:px-3.5"
          >
            {v.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
