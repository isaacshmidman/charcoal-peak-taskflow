// @ts-check
/**
 * @file Typing that asks for a list: "/" on an empty line offers things to
 * put there, and "[[" offers other notes. This part only watches the text and
 * says what is being asked for; SuggestMenu.jsx shows the list and does what
 * is picked.
 *
 * Only a character just typed opens it. Opening a note whose words already
 * hold a "/" or "[[" does nothing, and nothing here changes the document.
 */
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/** @typedef {{ kind: "blocks" | "notes", from: number, to: number, query: string }} Asking */

export const suggestKey = new PluginKey("noteSuggest");

const TRIGGERS = { blocks: "/", notes: "[[" };

/**
 * What is typed after the trigger that starts at `from`, if the caret is
 * still there and it still reads as a request; else null.
 * @param {import("@tiptap/pm/state").EditorState} state
 * @param {"blocks" | "notes"} kind
 * @param {number} from
 * @returns {Asking | null}
 */
function read(state, kind, from) {
  const { selection } = state;
  const trigger = TRIGGERS[kind];
  const head = selection.head;
  if (!selection.empty || head < from + trigger.length || from < 0 || head > state.doc.content.size) return null;
  const $from = state.doc.resolve(from);
  const $head = selection.$head;
  if (!$from.sameParent($head) || !$head.parent.isTextblock || $head.parent.type.spec.code) return null;
  const text = state.doc.textBetween(from, head, "\n", "\uFFFC");
  if (!text.startsWith(trigger)) return null;
  const query = text.slice(trigger.length);
  if (kind === "blocks") {
    // The whole line, and only a plain line of the page: not in a list or quote.
    const alone = $head.parent.type.name === "paragraph" && $head.depth === 1 && $from.parentOffset === 0;
    if (!alone || query.length > 20 || $head.parent.textContent.length !== text.length) return null;
  } else if (query.length > 60 || /[[\]\n]/.test(query)) return null;
  return { kind, from, to: head, query };
}

/**
 * The request a single typed character has just started, or null.
 * @param {import("@tiptap/pm/state").Transaction} tr
 * @param {import("@tiptap/pm/state").EditorState} before
 * @param {import("@tiptap/pm/state").EditorState} after
 */
function begun(tr, before, after) {
  const { selection } = after;
  if (!tr.docChanged || !selection.empty || tr.getMeta("paste") || tr.getMeta("uiEvent")) return null;
  if (after.doc.content.size !== before.doc.content.size + 1 || selection.head !== before.selection.from + 1) return null;
  const head = selection.head;
  const last = after.doc.textBetween(Math.max(0, head - 1), head);
  if (last === "/") return read(after, "blocks", head - 1);
  if (last === "[" && after.doc.textBetween(Math.max(0, head - 2), head) === "[[") return read(after, "notes", head - 2);
  return null;
}

/**
 * The menu listens for keys through `storage.onKey`.
 * @type {import("@tiptap/core").Extension<any, { onKey: null | ((event: KeyboardEvent) => boolean) }>}
 */
export const Suggest = Extension.create({
  name: "noteSuggest",
  addStorage() {
    return { onKey: null };
  },
  addProseMirrorPlugins() {
    const { storage } = this;
    return [
      new Plugin({
        key: suggestKey,
        state: {
          init: () => /** @type {Asking | null} */ (null),
          apply(tr, asking, before, after) {
            if (tr.getMeta(suggestKey) === "close") return null;
            if (asking) {
              const moved = tr.mapping.mapResult(asking.from, 1);
              const still = moved.deleted ? null : read(after, asking.kind, moved.pos);
              if (still) return still;
            }
            return begun(tr, before, after);
          },
        },
        props: {
          handleKeyDown: (_view, event) => Boolean(storage.onKey?.(event)),
        },
      }),
    ];
  },
});
