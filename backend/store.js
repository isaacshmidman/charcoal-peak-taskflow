// @ts-check
import { randomUUID } from "node:crypto";
import { HttpError } from "./http.js";
import { backendConfig, getDeletedTaskRetentionMs } from "./config.js";
import {
  deleteAttachmentsForTasks,
  holdAttachmentsForTasks,
  purgeHeldAttachments,
  purgeStaleHeldAttachments,
  releaseHeldAttachments,
  taskIdsOfDeletedTask,
} from "./attachments.js";
import { ARRAY_LIMITS, DEFAULT_FIELD_MAX_CHARS, FIELD_MAX_CHARS } from "./limits.js";
import { scheduleProblem } from "./lib/schedule.js";
import { expeditionProblem } from "./lib/expedition.js";

const ENTITY_DEFINITIONS = {
  Task: {
    table: "tasks",
    idPrefix: "task",
    jsonColumns: ["recurrence_days", "tags"],
    booleanColumns: ["is_sample", "source_writable"],
    fieldMap: { order: "sort_order", recurrence_days: "recurrence_days_json", tags: "tags_json" },
    defaults: {
      description: "",
      description_json: "",
      priority_id: "",
      status: "todo",
      task_type: "one_time",
      recurrence: "none",
      recurrence_days: [],
      recurrence_end_date: "",
      due_date: "",
      task_time: "",
      task_end_time: "",
      tags: [],
      completed_at: "",
      order: null,
      is_sample: false,
      source_provider: "",
      source_kind: "",
      source_calendar_id: "",
      source_calendar_name: "",
      source_color_hex: "",
      source_writable: true,
      source_recurrence_rule: "",
      reminder: "",
    },
    mutableFields: [
      "parent_id",
      "title",
      "description",
      "description_json",
      "priority_id",
      "status",
      "task_type",
      "recurrence",
      "recurrence_days",
      "recurrence_end_date",
      "due_date",
      "task_time",
      "task_end_time",
      "tags",
      "completed_at",
      "order",
      "is_sample",
      "source_provider",
      "source_kind",
      "source_calendar_id",
      "source_calendar_name",
      "source_color_hex",
      "source_writable",
      "source_recurrence_rule",
      "reminder",
    ],
  },
  DeletedTask: {
    table: "deleted_tasks",
    idPrefix: "deleted",
    jsonColumns: ["recurrence_days", "tags", "subtasks"],
    booleanColumns: ["is_sample", "was_completed", "is_completion_record"],
    fieldMap: {
      recurrence_days: "recurrence_days_json",
      tags: "tags_json",
      subtasks: "subtasks_json",
    },
    defaults: {
      description: "",
      description_json: "",
      priority_id: "",
      priority_color: "",
      status: "todo",
      task_type: "one_time",
      recurrence: "none",
      recurrence_days: [],
      recurrence_end_date: "",
      due_date: "",
      task_time: "",
      task_end_time: "",
      tags: [],
      completed_at: "",
      was_completed: false,
      is_completion_record: false,
      subtasks: [],
      is_sample: false,
      reminder: "",
    },
    mutableFields: [
      "task_id",
      "title",
      "description",
      "description_json",
      "priority_id",
      "priority_color",
      "status",
      "task_type",
      "recurrence",
      "recurrence_days",
      "recurrence_end_date",
      "due_date",
      "task_time",
      "task_end_time",
      "tags",
      "completed_at",
      "deleted_at",
      "expires_at",
      "was_completed",
      "is_completion_record",
      "subtasks",
      "is_sample",
      "reminder",
    ],
  },
  Priority: {
    table: "priorities",
    idPrefix: "priority",
    jsonColumns: [],
    booleanColumns: ["is_sample"],
    fieldMap: { order: "sort_order" },
    defaults: {
      color: "slate",
      order: 0,
      is_sample: false,
    },
    mutableFields: ["name", "color", "order", "is_sample"],
  },
  SavedTag: {
    table: "saved_tags",
    idPrefix: "tag",
    jsonColumns: [],
    booleanColumns: ["is_sample"],
    fieldMap: {},
    defaults: {
      // The tag as an expedition (backend/lib/expedition.js), '' if it isn't one.
      expedition_json: "",
      is_sample: false,
    },
    mutableFields: ["name", "expedition_json", "is_sample"],
  },
  DeletedNote: {
    table: "deleted_notes",
    idPrefix: "delnote",
    jsonColumns: ["tags"],
    booleanColumns: ["pinned", "is_sample"],
    fieldMap: { tags: "tags_json" },
    defaults: {
      note_id: "",
      title: "",
      content_json: "",
      content_text: "",
      schedule_json: "",
      pinned: false,
      tags: [],
      priority_id: "",
      is_sample: false,
    },
    mutableFields: ["note_id", "title", "content_json", "content_text", "schedule_json", "pinned", "tags", "priority_id", "deleted_at", "expires_at", "is_sample"],
  },
  // Notes have no manual ordering: the Notes page groups by tag and orders
  // within each group by the sort panel (priority / created date / tag) with
  // pinned notes floating to the top. The `sort_order` DB column is
  // vestigial — kept so the table needs no rebuild, written by nothing.
  Note: {
    table: "notes",
    idPrefix: "note",
    jsonColumns: ["tags"],
    booleanColumns: ["pinned", "is_sample"],
    fieldMap: { tags: "tags_json" },
    defaults: {
      title: "",
      content_json: "",
      content_text: "",
      // The note as a schedule (backend/lib/schedule.js), '' if it never was.
      schedule_json: "",
      tags: [],
      priority_id: "",
      pinned: false,
      is_sample: false,
    },
    mutableFields: ["title", "content_json", "content_text", "schedule_json", "tags", "priority_id", "pinned", "is_sample"],
  },
};

const DEFAULT_PRIORITIES = [
  { name: "Urgent", color: "red", order: 0 },
  { name: "High", color: "orange", order: 1 },
  { name: "Normal", color: "blue", order: 2 },
  { name: "Low", color: "green", order: 3 },
];

/**
 * The definition for an entity name taken from a URL. An own-property
 * check, not a bare lookup: `ENTITY_DEFINITIONS["constructor"]` is
 * inherited from Object and truthy, which turned /entities/constructor
 * into a SQL error and a 500 instead of a 404.
 *
 * @param {string} entityName
 */
function definitionFor(entityName) {
  return Object.hasOwn(ENTITY_DEFINITIONS, entityName) ? ENTITY_DEFINITIONS[entityName] : undefined;
}

/**
 * Every field a record of this entity can carry — what an export holds
 * and a restore may copy back (restore.js).
 *
 * @param {string} entityName
 * @returns {string[]}
 */
export function entityFieldNames(entityName) {
  const definition = definitionFor(entityName);
  if (!definition) return [];
  return [...new Set([...Object.keys(definition.defaults), ...definition.mutableFields])];
}

function toIsoString(value, fallback = "") {
  if (!value) return fallback;
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function parseJsonColumn(value, fallback) {
  if (value == null || value === "") return fallback;
  if (Array.isArray(value) || typeof value === "object") return value;

  try {
    return JSON.parse(String(value));
  } catch {
    return fallback;
  }
}

function toBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function normalizedFieldList(fields) {
  if (!fields) return null;
  const rawList = Array.isArray(fields) ? fields : String(fields).split(",");
  const trimmed = rawList.map((field) => field.trim()).filter(Boolean);
  return trimmed.length ? trimmed : null;
}

function mapFieldName(entityName, fieldName) {
  const definition = definitionFor(entityName);
  if (!definition) return fieldName;
  return definition.fieldMap[fieldName] || fieldName;
}

function mapFieldNameFromDb(entityName, fieldName) {
  const definition = definitionFor(entityName);
  if (!definition) return fieldName;
  const inverse = Object.entries(definition.fieldMap).find(([, dbField]) => dbField === fieldName);
  return inverse ? inverse[0] : fieldName;
}

const PLAIN = 0;
const JSON_LIST = 1;
const BOOLEAN = 2;
const JSON_OBJECT = 3;

/**
 * What to do with each database column of an entity when turning a row
 * into a record: its name in the record, and how to read its value.
 *
 * Worked out once per column and remembered. It used to be worked out
 * again for every field of every row — a search through the entity's
 * field map each time — and that search was most of the cost of listing
 * tasks: a few thousand rows of ~35 columns is over a hundred thousand of
 * them per request.
 *
 * @type {Map<string, Map<string, { name: string, kind: number }>>}
 */
const columnPlans = new Map();

function columnPlan(entityName, definition, dbField) {
  let plan = columnPlans.get(entityName);
  if (!plan) {
    plan = new Map();
    columnPlans.set(entityName, plan);
  }
  let column = plan.get(dbField);
  if (!column) {
    const name = mapFieldNameFromDb(entityName, dbField);
    const kind = definition.jsonColumns.includes(name)
      ? JSON_LIST
      : definition.booleanColumns.includes(name)
        ? BOOLEAN
        : name === "preferences"
          ? JSON_OBJECT
          : PLAIN;
    column = { name, kind };
    plan.set(dbField, column);
  }
  return column;
}

/**
 * @param {string} entityName
 * @param {Record<string, unknown> | null | undefined} row
 */
export function hydrateRecord(entityName, row) {
  if (!row) return null;
  const definition = definitionFor(entityName);
  if (!definition) return { ...row };

  /** @type {Record<string, unknown>} */
  const record = {};

  for (const dbField in row) {
    if (!Object.hasOwn(row, dbField)) continue;
    const value = row[dbField];
    const { name, kind } = columnPlan(entityName, definition, dbField);
    if (kind === PLAIN) record[name] = value;
    else if (kind === JSON_LIST) record[name] = parseJsonColumn(value, []);
    else if (kind === BOOLEAN) record[name] = toBoolean(value);
    else record[name] = parseJsonColumn(value, {});
  }

  return record;
}

function stableUserScope(user) {
  return [user?.id || "", String(user?.email || "").toLowerCase()];
}

function authWhereClause(entityName) {
  const definition = definitionFor(entityName);
  if (!definition) {
    return {
      clause: "",
      params: () => [],
    };
  }
  return {
    clause: " AND ((created_by_id = ? AND created_by_id != '') OR LOWER(created_by) = ?)",
    params: stableUserScope,
  };
}

const textOrder = new Intl.Collator(undefined, { sensitivity: "base" });

/** A string's value as a date, or NaN — what compareValues tries first. */
const asDate = (value) => (typeof value === "string" ? Date.parse(value) : Number.NaN);

/**
 * The one ordering rule: nothing sorts first; two dates by time; two
 * numbers by size; anything else as text, ignoring case and accents.
 * `leftDate` / `rightDate` are asDate() of each side, passed in so a sort
 * can work them out once per record instead of twice per comparison.
 */
function compareWithDates(left, right, leftDate, rightDate) {
  if (left == null && right == null) return 0;
  if (left == null) return -1;
  if (right == null) return 1;

  if (!Number.isNaN(leftDate) && !Number.isNaN(rightDate)) {
    return leftDate - rightDate;
  }

  if (typeof left === "number" && typeof right === "number") {
    return left - right;
  }

  return textOrder.compare(String(left), String(right));
}

function compareValues(left, right) {
  return compareWithDates(left, right, asDate(left), asDate(right));
}

function sortRecords(records, sortParam) {
  if (!sortParam) return [...records];
  const sortFields = String(sortParam)
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  if (sortFields.length === 0) return [...records];

  const keys = sortFields.map((sortField) => {
    const descending = sortField.startsWith("-");
    return { field: descending ? sortField.slice(1) : sortField, descending };
  });
  // Each record's sort values, and their dates, read once. Sorting a few
  // thousand tasks by date makes ~50,000 comparisons, and parsing both
  // dates inside every one of them was the rest of the cost of a list.
  const decorated = records.map((record) => ({
    record,
    values: keys.map(({ field }) => record[field]),
    dates: keys.map(({ field }) => asDate(record[field])),
  }));
  decorated.sort((left, right) => {
    for (let i = 0; i < keys.length; i += 1) {
      const result = compareWithDates(left.values[i], right.values[i], left.dates[i], right.dates[i]);
      if (result !== 0) return keys[i].descending ? -result : result;
    }
    return 0;
  });
  return decorated.map((entry) => entry.record);
}

function arrayContains(haystack, needle) {
  if (!Array.isArray(haystack)) return false;
  return haystack.some((value) => compareValues(value, needle) === 0);
}

function matchesOperator(recordValue, operator, operatorValue) {
  switch (operator) {
    case "$eq":
      return Array.isArray(recordValue) ? arrayContains(recordValue, operatorValue) : compareValues(recordValue, operatorValue) === 0;
    case "$ne":
      return Array.isArray(recordValue) ? !arrayContains(recordValue, operatorValue) : compareValues(recordValue, operatorValue) !== 0;
    case "$in":
      return Array.isArray(operatorValue) && operatorValue.some((value) => matchesOperator(recordValue, "$eq", value));
    case "$contains":
      if (Array.isArray(recordValue)) return arrayContains(recordValue, operatorValue);
      return String(recordValue || "").toLowerCase().includes(String(operatorValue || "").toLowerCase());
    case "$exists":
      return operatorValue ? recordValue != null && recordValue !== "" : recordValue == null || recordValue === "";
    case "$gt":
      return compareValues(recordValue, operatorValue) > 0;
    case "$gte":
      return compareValues(recordValue, operatorValue) >= 0;
    case "$lt":
      return compareValues(recordValue, operatorValue) < 0;
    case "$lte":
      return compareValues(recordValue, operatorValue) <= 0;
    default:
      return false;
  }
}

function matchesQuery(record, query) {
  if (!query || typeof query !== "object") return true;

  for (const [field, expected] of Object.entries(query)) {
    if (field === "$or") {
      if (!Array.isArray(expected) || !expected.some((part) => matchesQuery(record, part))) return false;
      continue;
    }

    if (field === "$and") {
      if (!Array.isArray(expected) || !expected.every((part) => matchesQuery(record, part))) return false;
      continue;
    }

    const actual = record[field];
    if (expected && typeof expected === "object" && !Array.isArray(expected)) {
      const operators = Object.entries(expected);
      if (!operators.every(([operator, operatorValue]) => matchesOperator(actual, operator, operatorValue))) {
        return false;
      }
      continue;
    }

    if (Array.isArray(actual)) {
      if (!arrayContains(actual, expected)) return false;
      continue;
    }

    if (compareValues(actual, expected) !== 0) return false;
  }

  return true;
}

function pickFields(record, fields) {
  const selectedFields = normalizedFieldList(fields);
  if (!selectedFields) return record;
  return selectedFields.reduce((accumulator, field) => {
    accumulator[field] = record[field];
    return accumulator;
  }, /** @type {Record<string, unknown>} */ ({}));
}

function assertNonEmptyString(value, message) {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, message, "validation_error");
  }
}

function validateEntityInput(entityName, input, { mode = "create" } = {}) {
  if (entityName === "Task") {
    if (mode === "create") {
      assertNonEmptyString(input.title, "Task title is required.");
    } else if ("title" in input) {
      assertNonEmptyString(input.title, "Task title cannot be empty.");
    }
  }

  if (entityName === "DeletedTask") {
    if (mode === "create") {
      assertNonEmptyString(input.task_id, "Deleted task records require the original task id.");
      assertNonEmptyString(input.title, "Deleted task title is required.");
    } else {
      if ("task_id" in input) {
        assertNonEmptyString(input.task_id, "Deleted task records require the original task id.");
      }
      if ("title" in input) {
        assertNonEmptyString(input.title, "Deleted task title cannot be empty.");
      }
    }
  }

  if (entityName === "Priority") {
    if (mode === "create" || "name" in input) {
      assertNonEmptyString(input.name, "Priority name is required.");
    }
  }

  if (entityName === "SavedTag") {
    if (mode === "create" || "name" in input) {
      assertNonEmptyString(input.name, "Tag name is required.");
    }
  }

  // Note: no required fields — untitled notes are allowed (client shows
  // "Untitled"); content may be empty while a draft is being typed.
}

/**
 * @param {string} field
 * @param {string} problem
 */
function fieldError(field, problem) {
  return new HttpError(400, `${field} ${problem}.`, "validation_error", { field });
}

/**
 * @param {string} field
 * @param {unknown} value
 */
function checkListField(field, value) {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      // Unparseable text is stored as the field's default; nothing to check.
      return;
    }
  }
  if (!Array.isArray(list)) throw fieldError(field, "must be a list");
  const limits = ARRAY_LIMITS[field];
  if (limits?.maxItems && list.length > limits.maxItems) {
    throw new HttpError(400, `${field} has more than ${limits.maxItems} items.`, "field_too_long", { field });
  }
  if (limits?.maxItemChars) {
    for (const item of list) {
      if (typeof item !== "string") throw fieldError(field, "must be a list of text");
      if (item.length > limits.maxItemChars) {
        throw new HttpError(400, `Each ${field} item must be at most ${limits.maxItemChars} characters.`, "field_too_long", { field });
      }
    }
  }
}

/**
 * Shape and size checks for a record sent by the browser, run before a
 * create or update. Values used to go to SQLite as-is: an object where
 * text belonged failed inside the driver as a 500, and nothing bounded how
 * much text a single field could hold. Limits live in limits.js.
 *
 * Calendar sync and the Base44 import call the store directly and skip
 * this — they are trusted, and a long imported event must not stall sync.
 *
 * @param {string} entityName
 * @param {unknown} input
 */
export function validateClientInput(entityName, input) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpError(400, "Request body must be a JSON object.", "validation_error");
  }
  const record = /** @type {Record<string, unknown>} */ (input);
  const fields = new Set([...Object.keys(definition.defaults), ...definition.mutableFields]);

  for (const field of fields) {
    if (!Object.hasOwn(record, field)) continue;
    const value = record[field];
    if (value == null) continue;

    if (definition.jsonColumns.includes(field)) {
      checkListField(field, value);
      continue;
    }
    if (typeof value === "object") {
      throw fieldError(field, definition.booleanColumns.includes(field) ? "must be true or false" : "must be text or a number");
    }
    if (typeof value === "string") {
      const max = FIELD_MAX_CHARS[field] ?? DEFAULT_FIELD_MAX_CHARS;
      if (value.length > max) {
        throw new HttpError(400, `${field} is longer than ${max} characters.`, "field_too_long", { field });
      }
      if (field === "schedule_json" && value) checkSchedule(value);
      if (field === "expedition_json" && value) checkExpedition(value);
    }
  }
}

/**
 * A note's schedule has to be sound — every page and AI tool that reads
 * one relies on its slots never overlapping — so a broken one is refused
 * rather than stored.
 * @param {string} value
 */
function checkSchedule(value) {
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw fieldError("schedule_json", "isn't a schedule");
  }
  const problem = scheduleProblem(parsed);
  if (problem) throw fieldError("schedule_json", problem);
}

/**
 * The same for a tag that is an expedition.
 * @param {string} value
 */
function checkExpedition(value) {
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw fieldError("expedition_json", "isn't an expedition");
  }
  const problem = expeditionProblem(parsed);
  if (problem) throw fieldError("expedition_json", problem);
}

function buildInsertRow(entityName, input, { appId, user, config, allowSystemFields = false }) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  const now = new Date().toISOString();
  const row = {
    id: allowSystemFields && input.id ? String(input.id) : `${definition.idPrefix}_${randomUUID()}`,
    app_id: appId,
    created_date: allowSystemFields && input.created_date ? String(input.created_date) : now,
    updated_date: allowSystemFields && input.updated_date ? String(input.updated_date) : now,
    // Ownership comes from the signed-in user, never from the request.
    // Taking it from the body let anyone create tasks and notes inside
    // another account just by naming its email. Only the Base44 import
    // (allowSystemFields) carries owners over from an export.
    created_by_id: String((allowSystemFields && input.created_by_id) || user?.id || ""),
    created_by: String((allowSystemFields && input.created_by) || user?.email || ""),
    is_sample: toBoolean(input.is_sample) ? 1 : 0,
  };

  for (const [field, defaultValue] of Object.entries(definition.defaults)) {
    const value = input[field] ?? defaultValue;
    const dbField = mapFieldName(entityName, field);
    if (definition.jsonColumns.includes(field)) {
      row[dbField] = JSON.stringify(parseJsonColumn(value, defaultValue));
    } else if (definition.booleanColumns.includes(field)) {
      row[dbField] = toBoolean(value) ? 1 : 0;
    } else {
      row[dbField] = value;
    }
  }

  for (const field of definition.mutableFields) {
    if (!(field in input) || field in definition.defaults) continue;
    const dbField = mapFieldName(entityName, field);
    const value = input[field];
    if (definition.jsonColumns.includes(field)) {
      row[dbField] = JSON.stringify(parseJsonColumn(value, []));
    } else if (definition.booleanColumns.includes(field)) {
      row[dbField] = toBoolean(value) ? 1 : 0;
    } else {
      row[dbField] = value;
    }
  }

  if (entityName === "DeletedTask" || entityName === "DeletedNote") {
    row.deleted_at = String(input.deleted_at || now);
    row.expires_at = String(
      input.expires_at ||
        new Date(new Date(row.deleted_at).getTime() + getDeletedTaskRetentionMs(config)).toISOString()
    );
  }
  if (entityName === "DeletedTask") {
    row.was_completed =
      "was_completed" in input ? (toBoolean(input.was_completed) ? 1 : 0) : row.status === "done" ? 1 : 0;
    row.subtasks_json = JSON.stringify(parseJsonColumn(input.subtasks, []));
  }

  return row;
}

function buildUpdateRow(entityName, input) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");

  /** @type {Record<string, unknown>} */
  const patch = { updated_date: new Date().toISOString() };

  for (const field of definition.mutableFields) {
    if (!(field in input)) continue;
    const dbField = mapFieldName(entityName, field);
    const value = input[field];
    if (definition.jsonColumns.includes(field)) {
      patch[dbField] = JSON.stringify(parseJsonColumn(value, []));
    } else if (definition.booleanColumns.includes(field)) {
      patch[dbField] = toBoolean(value) ? 1 : 0;
    } else {
      patch[dbField] = value;
    }
  }

  return patch;
}

function insertRow(db, table, row) {
  const columns = Object.keys(row);
  const placeholders = columns.map(() => "?").join(", ");
  db.prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`).run(
    ...columns.map((column) => row[column])
  );
}

function updateRow(db, table, id, patch, whereClause, params) {
  const columns = Object.keys(patch);
  if (columns.length === 0) return;
  const assignments = columns.map((column) => `${column} = ?`).join(", ");
  db.prepare(`UPDATE ${table} SET ${assignments} WHERE id = ?${whereClause}`).run(
    ...columns.map((column) => patch[column]),
    id,
    ...params
  );
}

/**
 * Recently deleted's timer: expired items go, and the files held for them
 * with them (attachments.js), as do held files no item stands for once
 * they've been held as long as an item would have been.
 *
 * @param {any} db
 * @param {string} appId
 * @param {any} [config]
 */
export function purgeExpiredDeletedTasks(db, appId, config = backendConfig) {
  const now = new Date().toISOString();
  const expired = db
    .prepare("SELECT task_id, subtasks_json, created_by_id, created_by FROM deleted_tasks WHERE app_id = ? AND expires_at <= ?")
    .all(appId, now);
  if (expired.length) {
    db.prepare("DELETE FROM deleted_tasks WHERE app_id = ? AND expires_at <= ?").run(appId, now);
    for (const record of expired) {
      purgeHeldAttachments(db, config, {
        appId,
        owner: { id: record.created_by_id || "", email: record.created_by || "" },
        taskIds: taskIdsOfDeletedTask(record),
      });
    }
  }
  const retentionMs = getDeletedTaskRetentionMs(config);
  if (Number.isFinite(retentionMs)) {
    purgeStaleHeldAttachments(db, config, { appId, heldBefore: new Date(Date.now() - retentionMs).toISOString() });
  }
}

export function purgeExpiredDeletedNotes(db, appId) {
  db.prepare("DELETE FROM deleted_notes WHERE app_id = ? AND expires_at <= ?").run(
    appId,
    new Date().toISOString()
  );
}

function listRowsForEntity(db, entityName, appId, user) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  const scope = authWhereClause(entityName);
  return db
    .prepare(`SELECT * FROM ${definition.table} WHERE app_id = ?${scope.clause}`)
    .all(appId, ...scope.params(user));
}

export function listEntityRecords(db, { entityName, appId, user, sort, skip = 0, limit, fields, query, config = backendConfig }) {
  if (entityName === "User") {
    return [pickFields(hydrateRecord("User", user), fields)];
  }
  if (entityName === "DeletedTask") {
    purgeExpiredDeletedTasks(db, appId, config);
  }
  if (entityName === "DeletedNote") {
    purgeExpiredDeletedNotes(db, appId);
  }

  const records = listRowsForEntity(db, entityName, appId, user)
    .map((row) => hydrateRecord(entityName, row))
    .filter((record) => matchesQuery(record, query));

  const sorted = sortRecords(records, sort);
  const sliced = sorted.slice(Math.max(0, skip), limit ? Math.max(0, skip) + Math.max(0, limit) : undefined);
  return sliced.map((record) => pickFields(record, fields));
}

export function getEntityRecord(db, { entityName, appId, user, id, config = backendConfig }) {
  if (entityName === "User" && id === "me") {
    return hydrateRecord("User", user);
  }

  if (entityName === "DeletedTask") {
    purgeExpiredDeletedTasks(db, appId, config);
  }
  if (entityName === "DeletedNote") {
    purgeExpiredDeletedNotes(db, appId);
  }

  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  const scope = authWhereClause(entityName);
  const row = db
    .prepare(`SELECT * FROM ${definition.table} WHERE id = ? AND app_id = ?${scope.clause}`)
    .get(id, appId, ...scope.params(user));

  if (!row) {
    throw new HttpError(404, `${entityName} not found.`, "not_found");
  }

  return hydrateRecord(entityName, row);
}

/**
 * `restoresTaskId`: a Task being restored names the deleted task it
 * brings back (from Recently deleted, or an Undo), and the files held for
 * that task move onto it. A task that comes back under its old id — a
 * restore from an export — gets its held files back the same way.
 */
export function createEntityRecord(db, { entityName, appId, user, input, config, allowSystemFields = false, restoresTaskId = "" }) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  validateEntityInput(entityName, input, { mode: "create" });

  const row = buildInsertRow(entityName, input, { appId, user, config, allowSystemFields });
  insertRow(db, definition.table, row);
  const record = hydrateRecord(entityName, row);
  if (entityName === "Task" && record) {
    const files = releaseHeldAttachments(db, {
      appId,
      userId: user?.id || "",
      fromTaskIds: [restoresTaskId, row.id],
      toTaskId: row.id,
    });
    if (files) record.attachment_count = files;
  }
  return record;
}

export function importEntityRecord(db, { entityName, appId, user, input, config }) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");

  if (input.id) {
    db.prepare(`DELETE FROM ${definition.table} WHERE id = ? AND app_id = ?`).run(String(input.id), appId);
  }

  return createEntityRecord(db, {
    entityName,
    appId,
    user,
    input,
    config,
    allowSystemFields: true,
  });
}

export function updateEntityRecord(db, { entityName, appId, user, id, input, config = backendConfig }) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  validateEntityInput(entityName, input, { mode: "update" });
  getEntityRecord(db, { entityName, appId, user, id, config });

  const scope = authWhereClause(entityName);
  const patch = buildUpdateRow(entityName, input);
  updateRow(db, definition.table, id, patch, ` AND app_id = ?${scope.clause}`, [appId, ...scope.params(user)]);
  return getEntityRecord(db, { entityName, appId, user, id, config });
}

/**
 * A Task goes with its subtasks, and their files with them: held for
 * Recently deleted with `holdFiles` — the app's delete, which moves the
 * task there — and otherwise removed for good (calendar sync, an AI
 * app's Undo). A DeletedTask leaving Recently deleted takes whatever is
 * still held for it: nothing, when it was restored, since restoring moved
 * its files onto the restored task.
 */
export function deleteEntityRecord(db, { entityName, appId, user, id, config = backendConfig, holdFiles = false }) {
  const definition = definitionFor(entityName);
  if (!definition) throw new HttpError(404, `Unknown entity: ${entityName}`, "unknown_entity");
  const existing = getEntityRecord(db, { entityName, appId, user, id, config });
  const scope = authWhereClause(entityName);
  const subtaskIds =
    entityName === "Task"
      ? db
          .prepare(`SELECT id FROM ${definition.table} WHERE parent_id = ? AND app_id = ?${scope.clause}`)
          .all(id, appId, ...scope.params(user))
          .map((row) => String(row.id))
      : [];
  db.prepare(`DELETE FROM ${definition.table} WHERE id = ? AND app_id = ?${scope.clause}`).run(
    id,
    appId,
    ...scope.params(user)
  );

  if (entityName === "Task") {
    db.prepare(`DELETE FROM ${definition.table} WHERE parent_id = ? AND app_id = ?${scope.clause}`).run(
      id,
      appId,
      ...scope.params(user)
    );
    const taskIds = [id, ...subtaskIds];
    if (holdFiles) holdAttachmentsForTasks(db, { appId, taskIds });
    else deleteAttachmentsForTasks(db, config, { appId, taskIds });
  }
  if (entityName === "DeletedTask") {
    purgeHeldAttachments(db, config, { appId, owner: user, taskIds: taskIdsOfDeletedTask(existing) });
  }

  return { success: true };
}

export function findUserByEmail(db, appId, email) {
  if (!email) return null;
  return db.prepare("SELECT * FROM users WHERE app_id = ? AND LOWER(email) = ?").get(appId, String(email).toLowerCase());
}

/**
 * Admins of an app: the people who see Settings → Server. The first
 * account made by signing up becomes one (auth.js); accounts that came in
 * by import don't, so a server filled by import has none until someone is
 * made one (scripts/make-admin.js).
 */
export function listAdmins(db, appId) {
  return db.prepare("SELECT id, email FROM users WHERE app_id = ? AND role = 'admin' ORDER BY created_date").all(appId);
}

/**
 * Make an account admin, or a regular user again. Takes effect at the
 * person's next request: the role is read from the database each time.
 * @returns {{ email: string, role: string, was: string } | null} null when no account has that email
 */
export function setUserRole(db, { appId, email, role }) {
  if (role !== "admin" && role !== "user") throw new Error(`A role is "admin" or "user", not "${role}".`);
  const user = findUserByEmail(db, appId, String(email || "").trim());
  if (!user) return null;
  db.prepare("UPDATE users SET role = ?, updated_date = ? WHERE id = ?").run(role, new Date().toISOString(), user.id);
  return { email: user.email, role, was: user.role || "user" };
}

export function upsertImportedUser(db, { appId, id, email, fullName = "", role = "user", provider = "import" }) {
  if (!email) return null;
  const now = new Date().toISOString();
  const existing = findUserByEmail(db, appId, email);
  if (existing) {
    db.prepare(
      `
        UPDATE users
        SET full_name = ?, role = ?, auth_provider = ?, updated_date = ?
        WHERE app_id = ? AND LOWER(email) = ?
      `
    ).run(
      fullName || existing.full_name || "",
      // Importing again never takes admin away from someone who has it.
      existing.role === "admin" ? "admin" : role || existing.role || "user",
      provider,
      now,
      appId,
      String(email).toLowerCase()
    );
    return db.prepare("SELECT * FROM users WHERE app_id = ? AND LOWER(email) = ?").get(appId, String(email).toLowerCase());
  }

  const row = {
    id: id || `user_${randomUUID()}`,
    app_id: appId,
    full_name: fullName,
    email: String(email).toLowerCase(),
    role,
    auth_provider: provider,
    password_hash: null,
    google_subject: null,
    avatar_url: null,
    preferences_json: "{}",
    created_date: now,
    updated_date: now,
    last_login_at: null,
  };

  insertRow(db, "users", row);
  return row;
}

export function ensureDefaultPrioritiesForUser(db, { appId, user, config }) {
  const countRow = db
    .prepare(
      `
        SELECT COUNT(*) AS total
        FROM priorities
        WHERE app_id = ?
          AND ((created_by_id = ? AND created_by_id != '') OR LOWER(created_by) = ?)
      `
    )
    .get(appId, user.id || "", String(user.email || "").toLowerCase());

  if (Number(countRow?.total || 0) > 0) return;

  for (const priority of DEFAULT_PRIORITIES) {
    createEntityRecord(db, {
      entityName: "Priority",
      appId,
      user,
      input: priority,
      config,
    });
  }
}
