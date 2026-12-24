// @ts-check
/**
 * @file When the sun rises and sets where the person is, so every picture
 * of a day in the app (the sky, the sun's arc, the calendar's hours, a
 * schedule's edge) matches the light outside their window, and the sun
 * becomes a moon once it's dark.
 *
 * Nobody is asked for their location. The browser knows the time zone, and
 * the time zone database gives a place for each one (zone-places.js), which
 * is within a few minutes to half an hour of the truth for most people. A
 * zone that isn't in the table (Etc/GMT+5, or none at all) falls back to a
 * place on the same meridian as its clock.
 *
 * Every time here is minutes after local midnight, as the app counts time
 * everywhere else.
 */
import { ZONE_PLACES } from "./zone-places.js";

export const DAY_MINUTES = 24 * 60;
const RAD = Math.PI / 180;
/** The sun's centre when its top edge touches the horizon, bent by the air. */
const HORIZON = -0.833;
/** Civil twilight: under this it is dark out. */
const DARK = -6;

/** @typedef {{ lat: number, lon: number }} Place */
/**
 * @typedef {{
 *   sunrise: number, sunset: number,
 *   dawn: number, dusk: number,
 *   noon: number,
 *   always: "" | "day" | "night",
 * }} SunTimes
 *   dawn: first light. dusk: when it is dark. Between them and sunrise or
 *   sunset is twilight.
 *   always: the sun never sets ("day") or never rises ("night") that day,
 *   as it does far north and south. The times then close up around noon or
 *   run to midnight, so pictures drawn from them still hold.
 */

/** The browser's time zone, or "". */
export function browserZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

/**
 * Where a time zone is. Cached: it's asked for often and never changes.
 * @type {Map<string, Place>}
 */
const known = new Map();

/**
 * @param {string} [zone]  an IANA name; the browser's own when left out
 * @returns {Place}
 */
export function placeOfZone(zone = browserZone()) {
  const cached = known.get(zone);
  if (cached) return cached;
  const cut = zone.indexOf("/");
  const region = ZONE_PLACES[cut < 0 ? "" : zone.slice(0, cut)] || "";
  const city = zone.slice(cut + 1);
  const entry = city ? ` ${region}`.split(` ${city}:`)[1] : undefined;
  /** @type {Place} */
  let place;
  if (entry) {
    const [lat, lon] = entry.split(" ")[0].split(",").map(Number);
    place = { lat, lon };
  } else {
    // January's offset and July's: the smaller is standard time.
    const year = new Date().getFullYear();
    const standard = 0 - Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
    place = { lat: 38, lon: standard / 4 };
  }
  known.set(zone, place);
  return place;
}

/**
 * The sun's declination (degrees) and the equation of time (minutes) at an
 * instant. NOAA's formulas, good to well under a minute of sunrise.
 * @param {number} ms
 */
function solar(ms) {
  const century = (ms / 86_400_000 + 2440587.5 - 2451545) / 36525;
  const meanLon = (280.46646 + century * (36000.76983 + century * 0.0003032)) % 360;
  const anomaly = 357.52911 + century * (35999.05029 - 0.0001537 * century);
  const eccentricity = 0.016708634 - century * (0.000042037 + 0.0000001267 * century);
  const centre =
    Math.sin(anomaly * RAD) * (1.914602 - century * (0.004817 + 0.000014 * century)) +
    Math.sin(2 * anomaly * RAD) * (0.019993 - 0.000101 * century) +
    Math.sin(3 * anomaly * RAD) * 0.000289;
  const node = (125.04 - 1934.136 * century) * RAD;
  const apparent = (meanLon + centre - 0.00569 - 0.00478 * Math.sin(node)) * RAD;
  const tilt = (23 + (26 + (21.448 - century * 46.815) / 60) / 60 + 0.00256 * Math.cos(node)) * RAD;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(apparent)) / RAD;
  const y = Math.tan(tilt / 2) ** 2;
  const l = meanLon * RAD;
  const m = anomaly * RAD;
  const equation =
    (4 *
      (y * Math.sin(2 * l) -
        2 * eccentricity * Math.sin(m) +
        4 * eccentricity * y * Math.sin(m) * Math.cos(2 * l) -
        0.5 * y * y * Math.sin(4 * l) -
        1.25 * eccentricity * eccentricity * Math.sin(2 * m))) /
    RAD;
  return { declination, equation };
}

/**
 * Half the time the sun spends above `altitude` that day, in minutes:
 * 0 when it never gets there, half a day when it never goes below.
 * @param {number} lat
 * @param {number} declination
 * @param {number} altitude
 */
function halfDay(lat, declination, altitude) {
  const cos = (Math.sin(altitude * RAD) - Math.sin(lat * RAD) * Math.sin(declination * RAD)) / (Math.cos(lat * RAD) * Math.cos(declination * RAD));
  if (cos >= 1) return 0;
  if (cos <= -1) return DAY_MINUTES / 2;
  return (Math.acos(cos) / RAD) * 4;
}

/**
 * The sun's day at a place, for the calendar day `date` falls on in the
 * browser's time zone.
 * @param {Date} [date]
 * @param {Place} [place]
 * @returns {SunTimes}
 */
export function sunTimes(date = new Date(), place = placeOfZone()) {
  const midday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const { declination, equation } = solar(midday.getTime());
  // Solar noon in UTC, then on this clock. The offset at midday is the one
  // that holds at sunrise and sunset: clocks change in the small hours.
  let noon = 720 - 4 * place.lon - equation - midday.getTimezoneOffset();
  noon = ((noon % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const light = halfDay(place.lat, declination, HORIZON);
  const twilight = halfDay(place.lat, declination, DARK);
  // On a clock far from its sun (western China) noon is late in the day:
  // what falls outside the day is held at its edge.
  const at = (/** @type {number} */ minutes) => Math.round(Math.min(DAY_MINUTES, Math.max(0, minutes)));
  return {
    noon: Math.round(noon),
    sunrise: at(noon - light),
    sunset: at(noon + light),
    dawn: at(noon - twilight),
    dusk: at(noon + twilight),
    always: light >= DAY_MINUTES / 2 ? "day" : light <= 0 ? "night" : "",
  };
}

/** @param {Date} date */
export const minutesOf = (date) => date.getHours() * 60 + date.getMinutes();

/**
 * Whether the sun is up at a minute of the day. Once it isn't, the app
 * draws the moon.
 * @param {number} minutes
 * @param {SunTimes} sun
 */
export function isSunUp(minutes, sun) {
  if (sun.always) return sun.always === "day";
  return minutes >= sun.sunrise && minutes < sun.sunset;
}

/**
 * How far across the sky the sun, or the moon, is: 0 where it comes up,
 * 1 where it goes down.
 * @param {number} minutes
 * @param {SunTimes} sun
 */
export function skyProgress(minutes, sun) {
  const clamp = (/** @type {number} */ n) => Math.min(1, Math.max(0, n));
  if (sun.always) return clamp(minutes / DAY_MINUTES);
  if (isSunUp(minutes, sun)) return clamp((minutes - sun.sunrise) / Math.max(1, sun.sunset - sun.sunrise));
  const night = Math.max(1, DAY_MINUTES - sun.sunset + sun.sunrise);
  return clamp((minutes >= sun.sunset ? minutes - sun.sunset : minutes + DAY_MINUTES - sun.sunset) / night);
}

/**
 * The parts of a day, by name, for what light there is.
 * @param {number} minutes
 * @param {SunTimes} sun
 * @returns {"night" | "dawn" | "day" | "dusk"}
 */
export function partOfDay(minutes, sun) {
  if (sun.always === "day") return "day";
  if (minutes < sun.dawn || minutes >= sun.dusk) return "night";
  if (sun.always === "night") return "dusk";
  if (minutes < sun.sunrise + 45 && minutes < sun.noon) return "dawn";
  if (minutes >= sun.sunset - 50) return "dusk";
  return "day";
}

// ── The colour of an hour ───────────────────────────────────────────────

/** Hex colours at an hour, light theme and dark. */
const HOURS = {
  light: { night: "#1c2450", early: "#6f5f93", rise: "#f6b48e", morning: "#fbe3b4", day: "#a9d6e2", noon: "#c4e4e6", golden: "#ffe1a0", set: "#f0a07c", late: "#7a5a8c" },
  dark: { night: "#071823", early: "#1a2745", rise: "#5b4154", morning: "#4a4a4c", day: "#1f4f60", noon: "#27606f", golden: "#54503f", set: "#6b4040", late: "#2b2547" },
};

/**
 * The colours of a stretch of time as gradient stops, each `at` a minute:
 * night, first light, sunrise, the day, the low sun, sunset, dark. Every
 * picture of a day in the app is drawn from this one list.
 * @param {SunTimes} sun
 * @param {boolean} [dark]
 * @returns {Array<{ at: number, color: string }>}
 */
export function dayStops(sun, dark = false) {
  const c = dark ? HOURS.dark : HOURS.light;
  if (sun.always === "day") return [{ at: 0, color: c.golden }, { at: 360, color: c.day }, { at: sun.noon, color: c.noon }, { at: 1080, color: c.day }, { at: DAY_MINUTES, color: c.golden }];
  if (sun.always === "night") {
    // No sun, but around noon the sky can still lighten.
    if (sun.dusk - sun.dawn < 2) return [{ at: 0, color: c.night }, { at: DAY_MINUTES, color: c.night }];
    return [{ at: 0, color: c.night }, { at: sun.dawn, color: c.night }, { at: sun.noon, color: c.early }, { at: sun.dusk, color: c.night }, { at: DAY_MINUTES, color: c.night }];
  }
  const length = sun.sunset - sun.sunrise;
  const edge = Math.min(100, length / 4);
  const stops = [
    { at: 0, color: c.night },
    { at: sun.dawn - 25, color: c.night },
    { at: (sun.dawn + sun.sunrise) / 2, color: c.early },
    { at: sun.sunrise + 4, color: c.rise },
    { at: sun.sunrise + edge * 0.5, color: c.morning },
    { at: sun.sunrise + edge * 1.3, color: c.day },
    { at: (sun.sunrise + sun.sunset) / 2, color: c.noon },
    { at: sun.sunset - edge * 1.4, color: c.day },
    { at: sun.sunset - edge * 0.6, color: c.golden },
    { at: sun.sunset - 4, color: c.set },
    { at: (sun.sunset + sun.dusk) / 2, color: c.late },
    { at: sun.dusk + 25, color: c.night },
    { at: DAY_MINUTES, color: c.night },
  ];
  let last = 0;
  return stops.map((stop) => {
    last = Math.min(DAY_MINUTES, Math.max(last, Math.round(stop.at)));
    return { at: last, color: stop.color };
  });
}

/** @param {string} hex @returns {[number, number, number]} */
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
/**
 * A colour between two hex colours.
 * @param {string} a
 * @param {string} b
 * @param {number} t  0 is a, 1 is b
 */
export function mix(a, b, t) {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The colour at one minute of a list of stops.
 * @param {Array<{ at: number, color: string }>} stops
 * @param {number} minutes
 */
export function colorAt(stops, minutes) {
  const next = stops.findIndex((stop) => stop.at >= minutes);
  if (next < 0) return stops[stops.length - 1].color;
  if (next === 0) return stops[0].color;
  const [a, b] = [stops[next - 1], stops[next]];
  return b.at === a.at ? b.color : mix(a.color, b.color, (minutes - a.at) / (b.at - a.at));
}

/**
 * Whether dark words can be read on a hex colour (else use light ones).
 * @param {string} hex
 */
export function isPale(hex) {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2;
}

/**
 * The sky from `from` to `to` as a CSS gradient. The stretch can run past
 * midnight, and over several days: pass one day's sun, or a function that
 * gives the sun for each day counted from the first.
 * @param {{ from?: number, to?: number, sun: SunTimes | ((day: number) => SunTimes), dark?: boolean, direction?: string }} options
 */
export function dayGradient({ from = 0, to = DAY_MINUTES, sun, dark = false, direction = "to bottom" }) {
  const sunOn = typeof sun === "function" ? sun : () => sun;
  const span = Math.max(1, to - from);
  /** @type {string[]} */
  const parts = [];
  const place = (/** @type {number} */ minute) => `${Math.round(((minute - from) / span) * 10000) / 100}%`;
  for (let day = Math.floor(from / DAY_MINUTES); day * DAY_MINUTES < to; day += 1) {
    const stops = dayStops(sunOn(day), dark);
    const start = Math.max(from - day * DAY_MINUTES, 0);
    const end = Math.min(to - day * DAY_MINUTES, DAY_MINUTES);
    parts.push(`${colorAt(stops, start)} ${place(day * DAY_MINUTES + start)}`);
    for (const stop of stops) if (stop.at > start && stop.at < end) parts.push(`${stop.color} ${place(day * DAY_MINUTES + stop.at)}`);
    parts.push(`${colorAt(stops, end)} ${place(day * DAY_MINUTES + end)}`);
  }
  return `linear-gradient(${direction}, ${parts.join(", ")})`;
}
