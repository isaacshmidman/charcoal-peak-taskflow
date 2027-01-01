// @ts-check
/** @file How long Recently deleted keeps things, as chosen on this device. */
export const RETENTION_OPTIONS = [
  { value: "7", label: "1 week" },
  { value: "14", label: "2 weeks" },
  { value: "30", label: "30 days" },
  { value: "180", label: "6 months" },
  { value: "365", label: "1 year" },
];

/** The chosen time in words, "2 weeks". */
export function keptFor(value = localStorage.getItem("deletedTaskRetentionDays") || "7") {
  return RETENTION_OPTIONS.find((o) => o.value === value)?.label || `${value} days`;
}

/** @param {number} n @param {string} one */
export const count = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
