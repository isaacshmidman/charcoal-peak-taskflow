// @ts-check
/**
 * @file A whole task written in Search everything: "call mum friday 5pm
 * #family !high". Tags and priority are read as the task's form reads them
 * (QuickAdd/titleTokens), and the day, time and "every weekday" by the
 * form's own reading (TaskForm/useTitleReading). Pure.
 */
import { completedTokenAt } from "@/components/tasks/QuickAdd/titleTokens";
import { freshReading, readForm } from "@/components/tasks/TaskForm/useTitleReading";
import { sayTime } from "@/lib/clock";
import { toDateStr } from "@/lib/dates";
import { sayDay } from "@/lib/quick-days";
import { sameTag } from "@/lib/task-form-words";

const GRAMMAR = { tags: true, priority: true };

/**
 * Take every `#tag` and `!priority` out of the words, wherever they stand.
 * @param {string} typed
 * @param {{ id: string, name: string }[]} priorities
 */
function takeTokens(typed, priorities) {
  let text = typed.trim();
  /** @type {string[]} */
  const tags = [];
  let priorityId = "";
  // From the end, so what is still to be looked at stays where it was.
  for (let end = text.length; end > 0; end -= 1) {
    if (/\s/.test(text[end - 1]) || (end < text.length && !/\s/.test(text[end]))) continue;
    const token = completedTokenAt(text, end, GRAMMAR, priorities);
    if (!token || (token.start > 0 && !/\s/.test(text[token.start - 1]))) continue;
    if (token.fields.tags) tags.unshift(token.fields.tags[0]);
    else priorityId ||= token.fields.priority_id;
    text = `${text.slice(0, token.start).trimEnd()} ${text.slice(end).trimStart()}`.trim();
    end = Math.min(token.start, text.length) + 1;
  }
  return { text, tags, priorityId };
}

/**
 * @param {string} typed
 * @param {{ priorities?: { id: string, name: string }[], known?: string[], today?: Date }} [about]  `known`: the tags there are
 * @returns {{ title: string, fields: Record<string, any>, understood: string[] } | null}  `fields`:
 *   what the words set; `understood`: the same in words. Null when no name is left.
 */
export function readNewTask(typed, { priorities = [], known = [], today = new Date() } = {}) {
  const { text, tags, priorityId } = takeTokens(typed, priorities);
  if (!text) return null;
  const { form, taken } = readForm(/** @type {Record<string, any>} */ ({ title: text }), freshReading(), today);
  const { title, ...when } = form;
  const worn = [...new Set(tags.map((name) => sameTag(name, known)))];
  /** @type {Record<string, any>} */
  const fields = { ...when, ...(worn.length && { tags: worn }), ...(priorityId && { priority_id: priorityId }) };
  // Where it will land is said even when no day was: it is today.
  const day = fields.due_date || toDateStr(today);
  const said = sayDay(day, today);
  const understood = [
    said.charAt(0).toUpperCase() + said.slice(1),
    taken.time ? sayTime(fields.task_time) : "",
    taken.repeat ? "Every weekday" : "",
    ...worn.map((name) => `#${name}`),
    priorityId ? `!${priorities.find((p) => p.id === priorityId)?.name}` : "",
  ].filter(Boolean);
  return { title, fields: { due_date: day, ...fields }, understood };
}
