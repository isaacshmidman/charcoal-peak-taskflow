// @ts-check
/**
 * @file One note leading to another: an ordinary web link in the words whose
 * address is the other note's. It is kept like any link, so the server, the
 * AI tools and an export all understand it; the editor follows it inside the
 * app instead of opening a new tab.
 */
import { placePath } from "@/lib/navigation";

const notesPath = () => placePath("/Notes");

/** @param {string} id */
export const noteHref = (id) => `${window.location.origin}${notesPath()}?note=${encodeURIComponent(id)}`;

/**
 * The note an address leads to, or null when it is some other link. Only this
 * app's own address counts: someone else's /Notes is not ours.
 * @param {string | null | undefined} href
 */
export function noteIdOf(href) {
  if (!href) return null;
  try {
    const url = new URL(href);
    return url.origin === window.location.origin && url.pathname === notesPath() ? url.searchParams.get("note") : null;
  } catch {
    return null;
  }
}

/**
 * A note brought back from Recently deleted has a new id, so the links that
 * led to it are moved on, as task marks are (lib/note-task-links.js).
 * @param {{
 *   from: string, to: string,
 *   editor?: any,
 *   queryClient: import("@tanstack/react-query").QueryClient,
 *   update: (id: string, data: any) => Promise<unknown>,
 *   openId?: string | null,   // the note in the editor saves itself
 * }} opts
 */
export function relinkNote({ from, to, editor, queryClient, update, openId }) {
  const moved = (/** @type {string} */ href) => noteIdOf(href) === from;
  if (editor && !editor.isDestroyed) {
    const type = editor.schema.marks.link;
    const tr = editor.state.tr;
    let any = false;
    editor.state.doc.descendants((/** @type {any} */ node, /** @type {number} */ pos) => {
      if (!node.marks.some((/** @type {any} */ m) => m.type === type && moved(m.attrs.href))) return;
      tr.removeMark(pos, pos + node.nodeSize, type).addMark(pos, pos + node.nodeSize, type.create({ href: noteHref(to) }));
      any = true;
    });
    if (any) editor.view.dispatch(tr);
  }
  const notes = /** @type {any[]} */ (queryClient.getQueryData(["notes"]) || []);
  const old = `${JSON.stringify(noteHref(from)).slice(0, -1)}"`;
  for (const note of notes) {
    if (note.id === openId || !note.content_json?.includes(old)) continue;
    update(note.id, { content_json: note.content_json.split(old).join(JSON.stringify(noteHref(to))) }).catch(() => {});
  }
}
