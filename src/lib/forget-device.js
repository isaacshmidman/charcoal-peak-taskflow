// @ts-check
/**
 * @file Logging out on purpose leaves nothing of the person's on this
 * device: the offline copy of their lists, what was still waiting to be
 * sent (they are told first), unsaved words, what they searched for, and
 * reminders to this device. How the app looks stays; that is the device's.
 * A session that ends by itself keeps all of it, for when they sign back in.
 */
import { apiClient } from "@/api/apiClient";
import * as attachments from "@/lib/attachmentQueue";
import { forgetOfflineCopyInMemory } from "@/lib/offlineCache";
import { closeListStore } from "@/lib/offlineListStore";
import { changes, waitingCount } from "@/lib/waiting";

const DRAFTS = "zephyrly_note_unsaved:";
/** Kept under their own names, and holding the person's words or names. */
const THEIRS = ["commandPaletteRecents", "paletteChosen", "tagOpens", "tagPins", "headingsFolded", "climbPitch", "climbWall", "climbPutDown", "heldDeletes", "calendar_order", "calendar_hidden_global", "calendar_hidden_calendars", "calendar_hidden_tags", "calendar_hide_untagged", "lastExport", "lastTrouble"];
/** The longest the server is waited for on the way out. */
const PATIENCE = 2000;

const keys = () => {
  try {
    return Object.keys(window.localStorage);
  } catch {
    return [];
  }
};

/** What would be lost by logging out now, in words, or "" when nothing would. */
export async function unsentWords() {
  let count = 0;
  try { count += waitingCount(); } catch { /* nothing readable is nothing to lose */ }
  count += await attachments.count();
  count += keys().filter((key) => key.startsWith(DRAFTS)).length;
  return count ? changes(count) : "";
}

/** No more reminders here. Before the session ends, while the server still listens. */
export async function stopReminders() {
  const stop = async () => {
    const registration = await navigator.serviceWorker?.getRegistration("/");
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return;
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    await apiClient.notifications.unsubscribe(endpoint);
  };
  try {
    await Promise.race([stop(), new Promise((resolve) => setTimeout(resolve, PATIENCE))]);
  } catch { /* offline: the device's half is done, and the server drops a dead address */ }
}

/** @param {string | undefined} email whose copy this is */
export async function forgetThisDevice(email) {
  const whose = String(email || "").trim().toLowerCase();
  // Anything still waiting to be written would put the copy back.
  forgetOfflineCopyInMemory();
  for (const key of keys()) {
    // Another account's copy on a shared computer is theirs, and stays.
    const copy = /^taskflow_(offline|pending)_/.test(key) && (!key.includes("::") || key.endsWith(`::${whose}`));
    if (copy || key.startsWith(DRAFTS) || THEIRS.includes(key)) {
      try { window.localStorage.removeItem(key); } catch { /* storage is off */ }
    }
  }
  try {
    window.sessionStorage.clear();
  } catch { /* storage is off */ }
  for (const record of await attachments.listAll()) await attachments.remove(record.id);
  await closeListStore();
  if (typeof indexedDB !== "undefined") {
    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase("zephyrly-offline-copy");
      request.onsuccess = request.onerror = request.onblocked = () => resolve(undefined);
    });
  }
}
