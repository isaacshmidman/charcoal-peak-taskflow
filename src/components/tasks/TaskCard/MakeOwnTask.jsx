// @ts-check
/** @file "Make it its own task", in a part's form (SubtaskForm). */
import React from "react";
import { Button } from "@/components/ui/button";
import { useTaskActions } from "@/hooks/useTaskActions";

/**
 * @param {{
 *   task: Record<string, any>,
 *   before: () => unknown,  // saves what the form holds and closes it
 * }} props
 */
export default function MakeOwnTask({ task, before }) {
  const { makeOwn } = useTaskActions();
  return (
    <Button
      type="button"
      variant="ghost"
      className="px-2 text-xs text-ink-500 dark:text-ink-400"
      // The save carries the task it is a part of, so it goes first.
      onClick={async () => { await before(); makeOwn(task); }}
    >
      Make it its own task
    </Button>
  );
}
