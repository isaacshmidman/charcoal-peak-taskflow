// @ts-check
/** @file The middle of the night, for camp: it is always night there, whatever the time is. */
import { skyVars } from "@/lib/sky";

export const NIGHT = skyVars(0, { sunrise: 420, sunset: 1020, dawn: 390, dusk: 1050, noon: 720, always: null }, true);
