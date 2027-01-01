// @ts-nocheck
/**
 * @file Title input + rich-text Description editor. The first two fields
 * of the TaskForm dialog.
 *
 * The TipTap editor (~133 KB gzipped) is lazy-loaded so it never enters
 * the initial PWA bundle — it loads when a TaskForm first opens. Two
 * fallbacks guard the load:
 *   - Suspense: a textarea-shaped skeleton while the chunk is in flight.
 *   - EditorLoadBoundary: if the chunk FAILS to load (e.g. the user is
 *     offline and it isn't cached yet), degrade to a plain <textarea>
 *     that edits the plaintext `description`. Without this boundary a
 *     failed lazy import throws in render and unmounts the whole form
 *     subtree (detaching the title input) — which is exactly what the
 *     offline e2e test caught.
 */
import { Component, lazy, Suspense } from "react";
import { Textarea } from "@/components/ui/textarea";
import TitleTokenInput from "@/components/tasks/QuickAdd/TitleTokenInput";
import { formTitleClass } from "./parts.jsx";

const RichDescriptionEditor = lazy(() => import("@/components/tasks/RichDescriptionEditor"));

/** Catches a failed lazy editor load and renders `fallback` instead.
 * Exported for reuse by other rich-text hosts (NoteEditor). */
export class EditorLoadBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    // Swallow — the fallback textarea keeps the form usable. (A console
    // error here would just be noise; the offline case is expected.)
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

/** Plain-text degradation when the rich editor can't load. Edits the
 * plaintext mirror and clears the rich JSON (only on actual edits). */
function PlainDescriptionFallback({ form, setForm }) {
  return (
    <Textarea
      dir="auto"
      placeholder="Add details (optional)"
      value={form.description || ""}
      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value, description_json: "" }))}
      className="h-20 resize-none"
    />
  );
}

/** The editor's outline while its code is still arriving — the same
 * box, so nothing jumps when the real one takes its place. */
/**
 * Stands in for the editor while it loads, at exactly the editor's own
 * height (82px): 6px taller, as it was, and everything below it in the
 * form jumped up as the editor arrived — under the pointer, if you were
 * quick.
 */
export function EditorPlaceholder() {
  return (
    <div className="min-h-[5.125rem] rounded-lg border border-border-strong bg-surface-card px-3 py-2 text-sm text-ink-400 dark:bg-night-sunken dark:text-ink-500">
      Add details (optional)
    </div>
  );
}

/**
 * The details box on its own, for a form that puts it somewhere else.
 * The editor reads its words once, as it mounts: `task`'s, or a new one's `seed`.
 */
export function Description({ form, setForm, task, seed = null, round = 0, readOnly = false }) {
  // The editor hydrates ONCE at mount. Read its initial content straight
  // from the `task` prop (available on first render) rather than from
  // `form.description_json` — the form's hydration effect runs after the
  // first paint, so reading the form here would mount the editor empty
  // and miss an existing task's content. Keying by task id (or "new")
  // remounts the editor when you switch which task you're editing, but
  // NOT on every keystroke (onChange writes to form, never to the key).
  const editorKey = task?.id || `new-${round}`;
  return (
    <EditorLoadBoundary fallback={<PlainDescriptionFallback form={form} setForm={setForm} />}>
      <Suspense fallback={<EditorPlaceholder />}>
        <RichDescriptionEditor
          key={editorKey}
          valueJson={task ? task.description_json : seed?.description_json}
          plainFallback={task ? task.description : seed?.description}
          // The form's <fieldset disabled> reaches inputs but not a
          // contenteditable, so a read-only event's description stayed
          // typeable — and every edit was silently thrown away.
          disabled={readOnly}
          onChange={({ json, text }) => setForm((f) => ({ ...f, description_json: json, description: text }))}
        />
      </Suspense>
    </EditorLoadBoundary>
  );
}

export default function TitleAndDescription({
  form, setForm, task, priorities = [], savedTags = [], onTitleEnter, readOnly = false,
  seed = null,        // a new task's description, when it starts with one
  round = 0,          // counts the fresh forms of "Add another"
  lead = null,        // before the title: the task's tick box
  under = null,       // between the title and the description
  titleEvents = {},
  details = true,     // false: the form shows the Description elsewhere
  placeholder = "What needs to be done?",
}) {
  return (
    <>
      {/* Title understands !priority / #tag tokens (with a dropdown),
          applied to the real fields on completion. A day or a time in the
          words is only offered (in `under`), never taken by itself. */}
      <div className="relative z-30 flex items-start gap-3">
      {lead}
      <div className="min-w-0 flex-1">
      <TitleTokenInput
        form={form}
        setForm={setForm}
        grammar={{ tags: true, priority: true }}
        priorities={priorities}
        savedTags={savedTags}
        placeholder={placeholder}
        testid="task-form-title"
        inputClassName={formTitleClass}
        // Enter in the title finishes the task (already autosaved); the
        // description below keeps Enter as a paragraph break.
        onEnter={onTitleEnter}
        {...titleEvents}
      />
      </div>
      </div>
      {under}

      {details && (
        <div className="mt-2">
          <Description form={form} setForm={setForm} task={task} seed={seed} round={round} readOnly={readOnly} />
        </div>
      )}
    </>
  );
}
