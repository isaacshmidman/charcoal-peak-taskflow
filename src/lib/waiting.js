// @ts-check
/**
 * @file The changes made offline that are still to be sent: one for each
 * thing changed, however many times. (The copies that go to Recently
 * deleted ride along with their delete and aren't counted twice.)
 */
import { getOfflineEntityHandle } from "@/lib/offlineEntityRegistry";
import { loadFromCache } from "@/lib/offlineCache";

/** What is counted, and the word for one of each. */
const COUNTED = [["Task", "task"], ["Priority", "priority"], ["SavedTag", "tag"], ["Note", "note"]];

/** An entity's queued changes, together by the thing changed. @param {string} name */
function byThing(name) {
  /** @type {Map<any, Record<string, any>[]>} */
  const things = new Map();
  for (const entry of getOfflineEntityHandle(name).getPending()) {
    const key = entry.data?._offlineId ?? entry.id ?? entry.data?.name;
    things.set(key, [...(things.get(key) || []), entry]);
  }
  return things;
}

export function waitingCount() {
  return COUNTED.reduce((total, [name]) => total + byThing(name).size, 0);
}

/** "1 change", "3 changes". @param {number} count */
export const changes = (count) => `${count} change${count === 1 ? "" : "s"}`;

/** Names of tasks that are gone from the list, from their copies in Recently deleted. */
function deletedNames() {
  const records = [
    ...(loadFromCache("deletedTasks") || []),
    ...getOfflineEntityHandle("DeletedTask").getPending().map((entry) => entry.data).filter(Boolean),
  ];
  return new Map(records.flatMap((record) => [
    [record.task_id, record.title],
    ...(record.subtasks || []).map((/** @type {any} */ part) => [part.id, part.title]),
  ]));
}

/**
 * Each waiting change in words: what happened, and to what.
 * @param {(cacheKey: string) => Record<string, any>[] | undefined} listOf  the list on screen
 * @returns {{ key: string, did: string, name: string }[]}
 */
export function waitingChanges(listOf) {
  const gone = deletedNames();
  return COUNTED.flatMap(([entity, word]) => {
    const { cacheKey } = getOfflineEntityHandle(entity).def;
    const list = listOf(cacheKey) || loadFromCache(cacheKey) || [];
    return [...byThing(entity)].map(([id, entries]) => {
      const has = (/** @type {string} */ type) => entries.some((entry) => entry.type === type);
      const did = has("delete") ? `Deleted ${word}` : has("create") ? `New ${word}` : `Changed ${word}`;
      const record = list.find((/** @type {any} */ item) => item.id === id);
      // The latest words queued, else what it is called now (or was).
      const queued = [...entries].reverse().map((entry) => entry.data?.title || entry.data?.name).find(Boolean);
      return { key: `${entity}:${id}`, did, name: queued || record?.title || record?.name || gone.get(id) || "" };
    });
  });
}
