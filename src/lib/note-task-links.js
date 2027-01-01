// @ts-check
/**
 * @file Keeping a note's marked words pointing at their task. A deleted task
 * that is brought back has a new id, so the marks are moved on to it.
 */

/**
 * @param {{
 *   from: string, to: string,
 *   editor?: any,
 *   queryClient: import("@tanstack/react-query").QueryClient,
 *   update: (id: string, data: any) => Promise<unknown>,
 * }} opts
 */
export function relinkTask({ from, to, editor, queryClient, update }) {
  // The open note first: it saves itself from what its editor holds.
  let inEditor = false;
  if (editor && !editor.isDestroyed) {
    const type = editor.schema.marks.taskLink;
    const tr = editor.state.tr;
    editor.state.doc.descendants((/** @type {any} */ node, /** @type {number} */ pos) => {
      if (!node.marks.some((/** @type {any} */ m) => m.type === type && m.attrs.taskId === from)) return;
      tr.removeMark(pos, pos + node.nodeSize, type).addMark(pos, pos + node.nodeSize, type.create({ taskId: to }));
      inEditor = true;
    });
    if (inEditor) editor.view.dispatch(tr);
  }
  const notes = /** @type {any[]} */ (queryClient.getQueryData(["notes"]) || []);
  const mark = `"taskId":${JSON.stringify(from)}`;
  for (const note of notes) {
    if (!note.content_json?.includes(mark)) continue;
    update(note.id, { content_json: note.content_json.split(mark).join(`"taskId":${JSON.stringify(to)}`) }).catch(() => {});
  }
}
