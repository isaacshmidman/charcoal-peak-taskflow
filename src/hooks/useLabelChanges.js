// @ts-check
/**
 * @file Renaming, merging and deleting tags, and giving a deleted priority
 * back, across every task and note that wears them.
 *
 * The order is what makes a break part-way safe: tasks and notes change
 * first, the tag's own record last. Until it has, the old tag is still
 * listed with what is left on it, and doing the same again finishes the job.
 * Each change goes through the offline queue like any other edit.
 */
import { useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/apiClient";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";
import { SavedTagOffline } from "@/lib/offlineEntityRegistry";

/** The lists whose records wear tags and priorities, as their pages ask for them. */
export const WEARERS = {
  tasks: { queryKey: ["tasks"], queryFn: () => apiClient.entities.Task.list("-created_date", 5000) },
  notes: { queryKey: ["notes"], queryFn: () => apiClient.entities.Note.list("-updated_date", 500) },
};

const KINDS = /** @type {const} */ (["tasks", "notes"]);

/** A tag list with `from` turned into `to`, or taken off when there is no `to`. Never the same tag twice. */
export function swapTag(tags, from, to) {
  return [...new Set((tags || []).flatMap((tag) => (tag !== from ? [tag] : to ? [to] : [])))];
}

const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

export function useLabelChanges() {
  const queryClient = useQueryClient();
  const task = useOfflineEntityMutation("Task");
  const note = useOfflineEntityMutation("Note");
  const saved = useOfflineEntityMutation("SavedTag");
  const writers = { tasks: task, notes: note };

  const records = (kind) => queryClient.ensureQueryData(WEARERS[kind]);
  const tagRecords = () => /** @type {any[]} */ (queryClient.getQueryData(["savedTags"]) || []);

  /** One record's change. One that was deleted elsewhere has nothing left to change. */
  const write = async (kind, id, data) => {
    try {
      await writers[kind].update(id, data);
    } catch (error) {
      if (/** @type {any} */ (error)?.status !== 404) throw error;
    }
  };

  /** A tag not yet sent is named in the queue, not by an id. */
  const removeRecord = async (record) => {
    if (String(record.id).startsWith("offline_")) {
      SavedTagOffline.dequeueCreateWhere((m) => m.data?.name === record.name);
      queryClient.setQueryData(["savedTags"], tagRecords().filter((tag) => tag.id !== record.id));
      return;
    }
    await saved.remove(record.id);
  };
  const createRecord = (name, expedition_json) => saved.create(expedition_json ? { name, expedition_json } : { name });
  const renameRecord = async (record, name) => {
    if (!String(record.id).startsWith("offline_")) return saved.update(record.id, { name });
    await removeRecord(record);
    return createRecord(name, record.expedition_json);
  };

  /** The Home block that shows one tag keeps showing it. Never worth failing a rename over. */
  const followOnHome = async (from, to) => {
    try {
      const layout = await apiClient.homeLayout.get();
      if (!layout?.some((block) => /** @type {any} */ (block).tag === from)) return;
      await apiClient.homeLayout.set(layout.map((block) => (/** @type {any} */ (block).tag === from ? { ...block, tag: to } : block)));
    } catch { /* it shows as an empty block, and can be pointed at the new name there */ }
  };

  /** Change the tags of everything wearing `from`; what it changed goes into `changed`. */
  const rewear = async (from, to, changed) => {
    for (const kind of KINDS) {
      for (const record of await records(kind)) {
        if (!record.tags?.includes(from)) continue;
        const next = swapTag(record.tags, from, to);
        await write(kind, record.id, { tags: next });
        changed.push({ kind, id: record.id, before: record.tags, after: next });
      }
    }
  };

  /** Put each record's tags back as they were, leaving what has been edited since to keep its edit. */
  const restoreTags = async (changed) => {
    for (const { kind, id, before, after } of changed) {
      const now = (await records(kind)).find((record) => record.id === id);
      if (now && same(now.tags || [], after)) await write(kind, id, { tags: before });
    }
  };

  const counted = (changed) => ({
    tasks: changed.filter((item) => item.kind === "tasks").length,
    notes: changed.filter((item) => item.kind === "notes").length,
  });

  /**
   * Rename a tag, or merge it into one that has the name already.
   * @param {string} from
   * @param {string} to
   * @returns {Promise<{ tasks: number, notes: number, undo: () => Promise<void> }>}
   */
  const renameTag = async (from, to) => {
    const changed = [];
    await rewear(from, to, changed);
    const old = tagRecords().find((tag) => tag.name === from);
    const target = tagRecords().find((tag) => tag.name === to);
    let gave = false;
    if (old && target) {
      // An expedition isn't lost to the merge: the tag that stays takes it on.
      if (old.expedition_json && !target.expedition_json) {
        await saved.update(target.id, { expedition_json: old.expedition_json });
        gave = true;
      }
      await removeRecord(old);
    } else if (old) {
      await renameRecord(old, to);
    } else if (!target) {
      await createRecord(to);
    }
    await followOnHome(from, to);

    const undo = async () => {
      await restoreTags(changed);
      const now = tagRecords().find((tag) => tag.name === to);
      if (old && target) {
        if (gave && now) await saved.update(now.id, { expedition_json: "" });
        await createRecord(from, old.expedition_json);
      } else if (old && now) {
        await renameRecord(now, from);
      } else if (!old && !target && now) {
        await removeRecord(now);
      }
      await followOnHome(to, from);
    };
    return { ...counted(changed), undo };
  };

  /**
   * Take a tag off everything and forget it. The tasks and notes stay.
   * @param {string} name
   */
  const deleteTag = async (name) => {
    const changed = [];
    await rewear(name, null, changed);
    const old = tagRecords().find((tag) => tag.name === name);
    if (old) await removeRecord(old);
    const undo = async () => {
      if (old && !tagRecords().some((tag) => tag.name === name)) await createRecord(name, old.expedition_json);
      await restoreTags(changed);
    };
    return { ...counted(changed), undo };
  };

  /** Who had a priority, to hand back to when it returns. */
  const wearersOfPriority = async (priorityId) => {
    const found = [];
    for (const kind of KINDS) {
      for (const record of await records(kind)) {
        if (record.priority_id === priorityId) found.push({ kind, id: record.id });
      }
    }
    return found;
  };

  const givePriority = async (wearers, priorityId, oldId) => {
    for (const { kind, id } of wearers) {
      const now = (await records(kind)).find((record) => record.id === id);
      if (now && (!now.priority_id || now.priority_id === oldId)) await write(kind, id, { priority_id: priorityId });
    }
  };

  return { renameTag, deleteTag, wearersOfPriority, givePriority };
}
