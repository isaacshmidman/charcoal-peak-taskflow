// @ts-nocheck
/**
 * @file The pages as places: what each is called on the map
 * (map/TrailMap.jsx) and on the mountain (world/World.jsx), what it is
 * there, and where it leads. Pages turned off in Settings aren't among them.
 */
import { useEffect, useMemo, useState } from "react";
import { useHiddenViews, useNavCounts } from "@/components/nav/useNav";
import { useExpeditions } from "@/hooks/useExpeditions";
import { isPlaceShown, isViewShown, NAV_LABELS, placePath } from "@/lib/navigation";
import { subscribeToTrainingShown, trainingShown } from "@/lib/climb/shown";
import { BOARD_PATH, CAMP_PATH, RANGE_PATH, setOffPath, TODAY_PATH, TRAINING_PATH } from "@/lib/world/parts";

const n = (count) => count.toLocaleString("en-US");

export function usePages({ route, shown, tasks }) {
  const hidden = useHiddenViews();
  const counts = useNavCounts();
  const { all } = useExpeditions();
  const [training, setTraining] = useState(trainingShown);
  useEffect(() => subscribeToTrainingShown(() => setTraining(trainingShown())), []);
  return useMemo(() => {
    const done = tasks.filter((t) => t.status === "done" && !t.parent_id).length;
    const under = all.filter((way) => !way.stored.reached).length;
    const left = route.stops.length - route.at;
    return [
      { id: "home", name: NAV_LABELS["/Home"], sub: "base camp", to: "/Home", on: isPlaceShown("/Home", hidden) },
      { id: "today", name: NAV_LABELS["/Today"], sub: counts.byPath["/Today"] ? `${n(counts.byPath["/Today"])} to go` : "all clear", to: "/Today", on: isPlaceShown("/Today", hidden) },
      { id: "climb", name: route.name, sub: !route.stops.length ? "today's mountain" : left ? `${route.at} of ${route.stops.length} climbed` : "you were up here today", to: TODAY_PATH, on: shown },
      { id: "tasks", name: NAV_LABELS["/Active"], sub: `the crossroads${counts.byPath["/Active"] ? `, ${n(counts.byPath["/Active"])} open` : ""}`, to: placePath("/Active"), on: isPlaceShown("/Active", hidden) },
      { id: "completed", name: "Completed", sub: done ? `the cairns, ${n(done)} stones` : "the cairns", to: "/Completed", on: isViewShown("/Completed", hidden) },
      { id: "calendar", name: NAV_LABELS["/Calendar"], sub: "the bridge", to: "/Calendar", on: isPlaceShown("/Calendar", hidden) },
      { id: "notes", name: NAV_LABELS["/Notes"], sub: "the hut by the lake", to: "/Notes", on: isPlaceShown("/Notes", hidden) },
      { id: "camp", name: "Evening camp", sub: "the fire", to: CAMP_PATH, on: shown },
      { id: "expeditions", name: "Expeditions", sub: under ? `the guides' board, ${under} under way` : "the guides' board", to: BOARD_PATH, on: shown },
      { id: "range", name: "Your range", sub: "the lookout", to: RANGE_PATH, on: shown },
      { id: "training", name: "Training", sub: "the clearing", to: TRAINING_PATH, on: training },
      { id: "settings", name: "Settings", sub: "your pack", to: "/Settings", on: true },
      { id: "deleted", name: "Recently deleted", sub: "the crevasse", to: "/RecentlyDeleted", on: true },
      { id: "unclimbed", name: "Unclimbed", sub: "plan an expedition", to: setOffPath(), on: shown },
    ].filter((page) => page.on);
  }, [hidden, counts, all, route, shown, tasks, training]);
}
