// @ts-check
/**
 * @file Lighting what was searched for, in a note opened from a search: the
 * first place it is found is tinted for a moment. A decoration only, so the
 * words aren't touched and nothing is saved.
 */
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const key = new PluginKey("foundWords");
/** As long as the tint takes to come and go (journal.css). */
export const FOUND_MS = 1800;

/**
 * What to look for, in turn: all of it, then its longer words, the longest
 * first (the search over everything finds notes by letters scattered about).
 * @param {string} search
 */
export function soughtFor(search) {
  const all = search.trim().toLowerCase();
  if (!all) return [];
  const words = all.split(/\s+/).filter((word) => word.length > 2 && word !== all);
  return [all, ...words.sort((a, b) => b.length - a.length)];
}

/**
 * Where the search is first found in a document, or null.
 * @param {import("@tiptap/pm/model").Node} doc
 * @param {string} search
 * @returns {{ from: number, to: number } | null}
 */
export function firstMatch(doc, search) {
  for (const sought of soughtFor(search)) {
    /** @type {{ from: number, to: number } | null} */
    let found = null;
    doc.descendants((node, pos) => {
      if (found || !node.isTextblock) return !found;
      // A line break or the like takes one place, so the count stays true.
      const at = node.textBetween(0, node.content.size, undefined, "\ufffc").toLowerCase().indexOf(sought);
      if (at >= 0) found = { from: pos + 1 + at, to: pos + 1 + at + sought.length };
      return false;
    });
    if (found) return found;
  }
  return null;
}

export const FoundWords = Extension.create({
  name: "foundWords",
  addProseMirrorPlugins: () => [
    new Plugin({
      key,
      state: {
        init: () => DecorationSet.empty,
        apply(tr, set) {
          const range = tr.getMeta(key);
          if (range === undefined) return set.map(tr.mapping, tr.doc);
          return range ? DecorationSet.create(tr.doc, [Decoration.inline(range.from, range.to, { class: "note-found" })]) : DecorationSet.empty;
        },
      },
      props: { decorations: (state) => key.getState(state) },
    }),
  ],
});

/**
 * Light the first place the search is found. The editor needs FoundWords.
 * @param {any} editor
 * @param {string} search
 * @returns {{ at: number, clear: () => void } | null}  `at`: where it is, to scroll to
 */
export function lightFound(editor, search) {
  const range = firstMatch(editor.state.doc, search);
  if (!range) return null;
  const show = (/** @type {{ from: number, to: number } | null} */ value) => {
    if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(key, value));
  };
  show(range);
  return { at: range.from, clear: () => show(null) };
}
