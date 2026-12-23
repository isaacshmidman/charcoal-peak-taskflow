#!/usr/bin/env node
/**
 * Writes src/lib/zone-places.js: where on earth each time zone is, so the
 * sky can follow the real sunrise and sunset (src/lib/sun.js) without ever
 * asking for a location. The coordinates are the ones the time zone
 * database itself gives for each zone's city (zone.tab), and its old names
 * ("Asia/Calcutta", which browsers still report) point at the same place.
 *
 *   node scripts/make-zone-places.mjs [/usr/share/zoneinfo]
 */
import { readFileSync, writeFileSync } from "node:fs";

const dir = process.argv[2] || "/usr/share/zoneinfo";
const zi = readFileSync(`${dir}/tzdata.zi`, "utf8");
const version = /version (\S+)/.exec(zi)?.[1] ?? "unknown";

/** ±DDMM or ±DDMMSS (longitude: three-digit degrees) → degrees, to a tenth. */
const degrees = (text, degreeDigits) => {
  const [, sign, digits] = /^([+-])(\d+)$/.exec(text);
  const d = Number(digits.slice(0, degreeDigits));
  const m = Number(digits.slice(degreeDigits, degreeDigits + 2));
  return Math.round((sign === "-" ? -1 : 1) * (d + m / 60) * 10) / 10;
};

const places = new Map();
for (const line of readFileSync(`${dir}/zone.tab`, "utf8").split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const [, where, zone] = line.split("\t");
  const [, lat, lon] = /^([+-]\d+)([+-]\d+)$/.exec(where);
  places.set(zone, `${degrees(lat, 2)},${degrees(lon, 3)}`);
}
const links = [...zi.matchAll(/^L (\S+) (\S+)$/gm)].map(([, to, from]) => [from, to]);
const find = (zone, depth = 0) => places.get(zone) ?? (depth < 4 ? links.filter(([from]) => from === zone).map(([, to]) => find(to, depth + 1))[0] : undefined);
for (const [from] of links) {
  const at = find(from);
  if (at && !places.has(from)) places.set(from, at);
}

// Grouped by region, so each region's name is written once.
const regions = new Map();
for (const [zone, at] of [...places].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const cut = zone.indexOf("/");
  const region = cut < 0 ? "" : zone.slice(0, cut);
  if (!regions.has(region)) regions.set(region, []);
  regions.get(region).push(`${zone.slice(cut + 1)}:${at}`);
}
const lines = [...regions].map(([region, list]) => `  ${JSON.stringify(region)}: ${JSON.stringify(list.join(" "))},`);
writeFileSync(
  new URL("../src/lib/zone-places.js", import.meta.url),
  `// Made by scripts/make-zone-places.mjs from the time zone database, ${version}.
// Don't edit by hand: run the script again.
// Region → "City:latitude,longitude …", in degrees.
export const ZONE_PLACES = /** @type {Record<string, string>} */ ({
${lines.join("\n")}
});
`
);
console.log(`${places.size} zones, ${version}`);
