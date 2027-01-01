// @ts-nocheck
/**
 * @file Desktop-only tag chip row for TaskCard. Hidden on mobile via
 * `hidden sm:flex`. Renders up to 2 tags as plain small text, then "+N" for
 * the rest. The tags give way (and are cut short) before the title does.
 */
// React default import is required: vitest's esbuild transform compiles
// JSX in this file to classic React.createElement calls (the app build
// uses the automatic runtime and doesn't need it).
import React from "react";

export default function TagsRow({ tags: all, hide = "" }) {
  // On one tag's page, every row wearing it would say it again.
  const tags = hide ? all?.filter((tag) => tag.toLowerCase() !== hide.toLowerCase()) : all;
  if (!tags?.length) return null;
  return (
    <div className="hidden sm:flex min-w-0 items-center gap-2" title={tags.length > 2 ? tags.join(", ") : undefined}>
      {tags.slice(0, 2).map((tag) => (
        <span key={tag} className="min-w-0 max-w-[20ch] truncate text-xs text-ink-500 dark:text-ink-400">
          {tag}
        </span>
      ))}
      {tags.length > 2 && (
        <span className="shrink-0 text-xs text-ink-400 dark:text-ink-500">+{tags.length - 2}</span>
      )}
    </div>
  );
}
