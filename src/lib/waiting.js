// @ts-check
/**
 * @file How many changes made offline are still to be sent: one for each
 * thing changed, however many times. (The copies that go to Recently
 * deleted ride along with their delete and aren't counted twice.)
 */
import { getOfflineEntityHandle } from "@/lib/offlineEntityRegistry";

const COUNTED = ["Task", "Priority", "SavedTag", "Note"];

export function waitingCount() {
  return COUNTED.reduce((total, name) => {
    const changed = getOfflineEntityHandle(name).getPending().map((entry) => entry.data?._offlineId ?? entry.id ?? entry.data?.name);
    return total + new Set(changed).size;
  }, 0);
}

/** "1 change", "3 changes". @param {number} count */
export const changes = (count) => `${count} change${count === 1 ? "" : "s"}`;
