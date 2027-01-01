// @ts-nocheck
/**
 * @file What stands where, worked out once for both pictures of it: the
 * mountain (components/world/World.jsx) and the paper map (components/map/
 * TrailMap.jsx). Which tags are mountains, and what was moved by hand, are
 * the same on the two because they are both this.
 */
import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useClimb } from "@/components/climb/ClimbContext";
import { usePages } from "@/components/map/usePages";
import { useNavItems } from "@/components/nav/useNav";
import { useExpeditions } from "@/hooks/useExpeditions";
import { taskPagePath } from "@/hooks/useTagFilter";
import { useWorldLayout } from "@/hooks/useWorldLayout";
import { calendarKeyForTask } from "@/lib/calendar-order";
import { tagsOnMap } from "@/lib/climb/map";
import { expeditionPath, MOUNTAIN_PATH, partOf } from "@/lib/world/parts";
import { MOST_TAGS, tagsOn, worldFor } from "@/lib/world/world";

/**
 * @param {{ roomy?: boolean }} [how]  `roomy`: with the tags that aren't on the mountain too, as far as there are
 *   spots, on the ones after those that are. The map has room for them.
 */
export function useLand({ roomy = false } = {}) {
  const { pathname, search } = useLocation();
  const { route, shown, tasks: all, hidden } = useClimb();
  const { tags: saved, all: ways, today } = useExpeditions();
  const { tagsTo, showTags } = useNavItems();
  const { arrangement, arranged, save } = useWorldLayout();
  const tasks = useMemo(() => all.filter((t) => !hidden.has(calendarKeyForTask(t))), [all, hidden]);
  const pages = usePages({ route, shown, tasks });

  /** Every tag, oldest first. */
  const inUse = useMemo(() => {
    const { shown: on, rest } = tagsOnMap(showTags ? saved : saved.filter((t) => t.expedition_json), showTags ? tasks : [], today);
    const known = [...on, ...rest].sort((a, b) => a.since.localeCompare(b.since) || a.name.localeCompare(b.name));
    // A tag put on the mountain by hand is there before it has any tasks.
    const names = new Set(known.map((t) => t.name));
    const bare = saved.filter((t) => !names.has(t.name) && (showTags || t.expedition_json));
    return [...known, ...bare.map((t) => ({ name: t.name, since: t.created_date || "9999", open: 0, done: 0, late: 0 }))];
  }, [saved, tasks, today, showTags]);

  // An expedition under way is on it before any other tag, and one being looked at is there whatever was chosen.
  const { part, of } = partOf(new URLSearchParams(pathname === MOUNTAIN_PATH ? search : ""));
  const looked = part === "way" ? of : "";
  const { on: onIt } = useMemo(() => {
    const goals = new Set(shown ? ways.map((w) => w.name) : []);
    const under = new Set(shown ? ways.filter((w) => !w.stored.reached).map((w) => w.name) : []);
    return tagsOn(arrangement.tags ? inUse : inUse.filter((t) => t.open + t.done > 0 || goals.has(t.name)), arrangement.tags, under, looked);
  }, [inUse, arrangement.tags, ways, shown, looked]);

  const { places, trails, rest } = useMemo(() => {
    const names = new Set(onIt.map((t) => t.name));
    const others = roomy ? inUse.filter((t) => !names.has(t.name) && t.open + t.done > 0) : [];
    const { on: more, off } = tagsOn(others, null, new Set(), "", Math.max(0, MOST_TAGS - onIt.length));
    // Where a tag stood before it was taken off the mountain says nothing about where it is on the map.
    const spots = Object.fromEntries(Object.entries(arrangement.spots).filter(([id]) => !id.startsWith("tag:") || names.has(id.slice(4))));
    return {
      rest: off,
      ...worldFor({
        pages, tags: [...onIt, ...more], ways: shown ? ways : [], arrangement: { ...arrangement, spots },
        tagPath: (name) => taskPagePath(tagsTo, name), wayPath: expeditionPath,
      }),
    };
  }, [pages, onIt, inUse, roomy, ways, shown, arrangement, tagsTo]);

  return { tasks, ways, today, inUse, onIt, places, trails, rest, arrangement, arranged, save, tagsTo };
}
