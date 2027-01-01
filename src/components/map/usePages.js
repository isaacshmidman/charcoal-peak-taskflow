// @ts-nocheck
/**
 * @file The pages as places: what each is called on the map
 * (map/TrailMap.jsx) and on the mountain (world/World.jsx), a number worth
 * knowing where there is one, and where it leads. A place has the one name
 * its page has. Pages turned off in Settings aren't among them.
 */
import { useMemo } from "react";
import { useHiddenViews, useNavCounts } from "@/components/nav/useNav";
import { useExpeditions } from "@/hooks/useExpeditions";
import { leftOn } from "@/lib/climb/metres";
import { countsSaid } from "@/lib/day-picture";
import { isPlaceShown, isViewShown, NAV_LABELS, placePath } from "@/lib/navigation";
import { BOARD_PATH, CAMP_PATH, RANGE_PATH, TODAY_PATH } from "@/lib/world/parts";

const n = (count) => count.toLocaleString("en-US");

export function usePages({ route, shown, tasks }) {
  const hidden = useHiddenViews();
  const counts = useNavCounts();
  const { all } = useExpeditions();
  return useMemo(() => {
    const done = tasks.filter((t) => t.status === "done" && !t.parent_id).length;
    const under = all.filter((way) => !way.stored.reached).length;
    const left = leftOn(route);
    const open = counts.byPath["/Active"];
    return [
      { id: "home", name: NAV_LABELS["/Home"], sub: "", to: "/Home", on: isPlaceShown("/Home", hidden) },
      { id: "today", name: NAV_LABELS["/Today"], sub: countsSaid(left.today, left.late), to: "/Today", on: isPlaceShown("/Today", hidden) },
      { id: "climb", name: route.name, sub: route.stops.length ? `${n(route.at)} of ${n(route.stops.length + route.waiting)} done` : "today's mountain", to: TODAY_PATH, on: shown },
      { id: "tasks", name: NAV_LABELS["/Active"], sub: open ? `${n(open)} open` : "", to: placePath("/Active"), on: isPlaceShown("/Active", hidden) },
      { id: "completed", name: "Completed", sub: done ? `${n(done)} done` : "", to: "/Completed", on: isViewShown("/Completed", hidden) },
      { id: "calendar", name: NAV_LABELS["/Calendar"], sub: "", to: "/Calendar", on: isPlaceShown("/Calendar", hidden) },
      { id: "notes", name: NAV_LABELS["/Notes"], sub: "", to: "/Notes", on: isPlaceShown("/Notes", hidden) },
      { id: "camp", name: "Camp", sub: "", to: CAMP_PATH, on: shown },
      { id: "expeditions", name: "Expeditions", sub: under ? `${n(under)} under way` : "", to: BOARD_PATH, on: shown },
      { id: "range", name: "Your range", sub: "", to: RANGE_PATH, on: shown },
      { id: "settings", name: "Settings", sub: "", to: "/Settings", on: true },
      { id: "deleted", name: "Recently deleted", sub: "", to: "/RecentlyDeleted", on: true },
    ].filter((page) => page.on);
  }, [hidden, counts, all, route, shown, tasks]);
}
