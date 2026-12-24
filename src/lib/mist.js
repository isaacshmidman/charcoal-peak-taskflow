// @ts-check
/** @file Recently deleted as hills in mist: what is soonest gone is farthest and palest. */
const DAY = 24 * 60 * 60 * 1000;

/**
 * Whole days until a deleted record is gone for good; 0 is any time now.
 * @param {Record<string, any>} record
 * @param {number} now
 * @param {number} keptFor  days things are kept, for a record that doesn't say when it goes
 */
export function daysLeft(record, now, keptFor) {
  const at = Date.parse(record.expires_at) || Date.parse(record.deleted_at) + keptFor * DAY;
  return Number.isNaN(at) ? keptFor : Math.max(0, Math.floor((at - now) / DAY));
}

/** @type {Array<{ upTo: number, title: string }>}  past a week, a hill holds more than a day */
const FARTHER = [
  { upTo: 14, title: "Within 2 weeks" },
  { upTo: 31, title: "Within a month" },
  { upTo: 183, title: "Within 6 months" },
  { upTo: Infinity, title: "Within a year" },
];

/** @param {number} days @returns {{ key: number, title: string }} */
function hillOf(days) {
  if (days <= 0) return { key: 0, title: "Last day" };
  if (days <= 7) return { key: days, title: days === 1 ? "1 day left" : `${days} days left` };
  const i = FARTHER.findIndex(({ upTo }) => days <= upTo);
  return { key: 8 + i, title: FARTHER[i].title };
}

/**
 * The hills, soonest gone first. Records keep the order they came in.
 * @param {Array<Record<string, any>>} tasks
 * @param {Array<Record<string, any>>} notes
 * @param {number} now
 * @param {number} keptFor
 * @returns {Array<{ key: number, title: string, tasks: any[], notes: any[] }>}
 */
export function mistHills(tasks, notes, now, keptFor) {
  /** @type {Map<number, { key: number, title: string, tasks: any[], notes: any[] }>} */
  const hills = new Map();
  const put = (/** @type {"tasks" | "notes"} */ kind) => (/** @type {Record<string, any>} */ record) => {
    const hill = hillOf(daysLeft(record, now, keptFor));
    if (!hills.has(hill.key)) hills.set(hill.key, { ...hill, tasks: [], notes: [] });
    hills.get(hill.key)?.[kind].push(record);
  };
  tasks.forEach(put("tasks"));
  notes.forEach(put("notes"));
  return [...hills.values()].sort((a, b) => a.key - b.key);
}
