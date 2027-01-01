// @ts-nocheck
/**
 * @file What the navigation shows, worked out once for the top of the page and
 * the phone's tab bar: the places in the person's own order, the page
 * the app opens on, and the counts beside the links.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, House, ListTodo, NotebookPen, Sun } from "lucide-react";
import { apiClient } from "@/api/apiClient";
import { usePref } from "@/lib/device-prefs";
import { gettingAround, NAV_LABELS, readHiddenViews, readNavOrder, shownPlaces, startPath, tagsPath, tagsShown, tasksPath } from "@/lib/navigation";
import { excludeExternalEvents } from "@/lib/task-filters";
import { isDueByToday, openTasks, tagCounts } from "@/lib/task-views";
import { useCalendarOrderState } from "@/hooks/useCalendarOrder";
import { useTodayStart } from "@/hooks/useTodayStart";

/** The icon of each place, wherever a place is drawn. */
export const NAV_ICONS = {
  "/Home": House,
  "/Today": Sun,
  "/Calendar": CalendarDays,
  "/Active": ListTodo,
  "/Notes": NotebookPen,
};

/**
 * Which pages are off (Settings → Appearance), kept current: it changes
 * with the setting, and with another tab of the app changing it.
 */
export function useHiddenViews() {
  const [hidden, setHidden] = useState(readHiddenViews);
  useEffect(() => {
    const onChange = () => setHidden(readHiddenViews());
    window.addEventListener("navOrderChanged", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("navOrderChanged", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  return hidden;
}

/**
 * The places, in the person's order (Settings → Appearance) and without
 * the ones turned off there, each with where it leads (`to`: Tasks leads
 * to the view it is set to open in), the page the app opens on, where a
 * tag leads from outside Tasks, and whether tags belong in it at all.
 */
export function useNavItems() {
  const read = () => ({ order: shownPlaces(readNavOrder()), defaultNav: startPath(), tasksTo: tasksPath(), tagsTo: tagsPath(), showTags: tagsShown(), way: gettingAround() });
  const [nav, setNav] = useState(read);

  useEffect(() => {
    const onChange = () => setNav(read());
    window.addEventListener("navOrderChanged", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("navOrderChanged", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);

  const items = useMemo(
    () =>
      nav.order
        .map((path) => ({ path, to: path === "/Active" ? nav.tasksTo : path, label: NAV_LABELS[path], icon: NAV_ICONS[path] }))
        .filter((item) => item.icon),
    [nav.order, nav.tasksTo],
  );
  return { items, defaultNav: nav.defaultNav, tagsTo: nav.tagsTo, showTags: nav.showTags, way: nav.way };
}

/**
 * The numbers beside the links. Each is counted the way its page counts
 * its rows (lib/task-views.js), so the two can't disagree.
 * @returns {{ byPath: Record<string, number>, tags: { tag: string, count: number }[] }}
 */
export function useNavCounts() {
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiClient.entities.Task.list("-created_date", 5000),
    select: excludeExternalEvents,
  });
  const { data: savedTags = [] } = useQuery({
    queryKey: ["savedTags"],
    queryFn: () => apiClient.entities.SavedTag.list("name", 100),
  });
  const { hidden } = useCalendarOrderState();
  const todayStart = useTodayStart();
  const numbers = usePref("barNumbers") === "on";

  return useMemo(() => {
    const open = openTasks(tasks, hidden);
    return {
      // Settings → Appearance → "Numbers in the bar". A tag's own count stays.
      byPath: numbers
        ? {
            "/Today": open.filter((task) => isDueByToday(task, todayStart)).length,
            "/Active": open.length,
          }
        : {},
      tags: tagCounts(open, savedTags),
    };
  }, [tasks, savedTags, hidden, todayStart, numbers]);
}
