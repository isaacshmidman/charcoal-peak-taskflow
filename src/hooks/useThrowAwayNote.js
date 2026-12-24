// @ts-nocheck
/**
 * @file Throwing a note away, wherever it is done from: a copy goes into
 * Recently deleted first, then the note goes. If the copy can't be made the
 * note stays, so nothing is ever lost without one.
 */
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";

export function useThrowAwayNote() {
  const notes = useOfflineEntityMutation("Note");
  const deleted = useOfflineEntityMutation("DeletedNote");

  /** @returns the copy in Recently deleted, for `bringBack` */
  const throwAway = async (note) => {
    const record = await deleted.create({
      note_id: note.id,
      title: note.title || "",
      content_json: note.content_json || "",
      content_text: note.content_text || "",
      schedule_json: note.schedule_json || "",
      pinned: !!note.pinned,
      tags: note.tags || [],
      priority_id: note.priority_id || "",
    });
    await notes.remove(note.id);
    return record;
  };

  /** @returns the note, which has a new id */
  const bringBack = async (note, record) => {
    const { id: _id, ...snapshot } = note;
    const restored = await notes.create(snapshot);
    if (record?.id) await deleted.remove(record.id);
    return restored;
  };

  return { throwAway, bringBack };
}
