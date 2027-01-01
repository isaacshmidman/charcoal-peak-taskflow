// @ts-check
/**
 * @file The sky behind a grid of hours: midnight to midnight, with the
 * sunrise and the sunset where they really are on that date in the
 * person's time zone. Also which hours are pale, so a label written on
 * them can be read.
 */
import { useMemo } from "react";
import { useTheme } from "@/lib/ThemeProvider";
import { colorAt, dayGradient, dayStops, isPale, sunTimes } from "@/lib/sun";

/** The lines between hours and between days, faint on noon and midnight alike. */
export const gridLine = "cal-line border-white/35 dark:border-white/[0.08]";

/** @param {Date} date */
export function useHourSky(date) {
  const { isDark } = useTheme();
  const day = date.toDateString();
  return useMemo(() => {
    const sun = sunTimes(new Date(day));
    const stops = dayStops(sun, isDark);
    return {
      background: dayGradient({ sun, dark: isDark }),
      /** @param {number} hour */
      label: (hour) => (isPale(colorAt(stops, Math.min(1439, hour * 60))) ? "text-ink-800" : "text-ink-100"),
    };
  }, [day, isDark]);
}
