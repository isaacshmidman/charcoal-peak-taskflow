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

/** Whether anything in a stored document links to the note. @param {any} node @param {string} id @returns {boolean} */
const leadsTo = (node, id) =>
  Boolean(node?.marks?.some((/** @type {any} */ mark) => mark.type === "link" && noteIdOf(mark.attrs?.href) === id))
  || Boolean(node?.content?.some((/** @type {any} */ child) => leadsTo(child, id)));

/**
 * The notes whose words link to this one, the last changed first.
 * @param {any[]} notes @param {string} id
 */
export function linkingTo(notes, id) {
  return notes
    .filter((note) => {
      // The id is in the text of any document that links to it: the rest aren't read.
      if (note.id === id || !note.content_json?.includes(encodeURIComponent(id))) return false;
      try {
        return leadsTo(JSON.parse(note.content_json), id);
      } catch {
        return false;
      }
    })
    .sort((a, b) => String(b.updated_date || "").localeCompare(String(a.updated_date || "")));
}

/**
 * The words a new note opens with when it carries on from a full one: a link
 * back, and an empty line to write on. A note that isn't saved yet has no
 * lasting address, so it is only named.
 * @param {{ id: string }} note  the full one
 * @param {string} name  what it is called
 */
export function goingOnFrom(note, name) {
  const link = note.id.startsWith("offline_") ? {} : { marks: [{ type: "link", attrs: { href: noteHref(note.id) } }] };
  const lead = "Goes on from ";
  return {
    content_json: JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: lead }, { type: "text", text: name, ...link }] },
        { type: "paragraph" },
      ],
    }),
    content_text: `${lead}${name}`,
  };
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
