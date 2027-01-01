// @ts-check
/**
 * @file A tag given from outside the task form is remembered like one typed
 * there: any name that isn't saved yet gets its record (through the offline
 * queue), so the tag menus offer it next time.
 */
import { useQueryClient } from "@tanstack/react-query";
import { useOfflineEntityMutation } from "@/hooks/useOfflineEntityMutation";

export function useKeepTags() {
  const queryClient = useQueryClient();
  const saved = useOfflineEntityMutation("SavedTag");

  /**
   * @param {string[]} names
   * @returns {() => Promise<void>}  forgets the ones this made, for an Undo
   */
  return (names) => {
    const known = /** @type {{ name: string }[]} */ (queryClient.getQueryData(["savedTags"]) || []);
    const there = new Set(known.map((tag) => String(tag.name).toLowerCase()));
    const made = names
      .filter((name) => !there.has(name.toLowerCase()))
      // One that can't be saved is said by the save itself; the task still wears the tag.
      .map((name) => saved.create({ name }).catch(() => null));
    return async () => {
      for (const record of await Promise.all(made)) {
        if (record?.id) await saved.remove(record.id);
      }
    };
  };
}
