// @ts-check
/** @file Under a found task's title, the piece of its details or of a part that has the searched words. */
import { Found, useSearchedWords } from "@/components/search/Found";
import { foundPiece } from "@/lib/search-tasks";
import { cn } from "@/lib/utils";

/** @param {{ task: any, parts?: any[], className?: string }} props */
export default function FoundIn({ task, parts = [], className }) {
  const words = useSearchedWords();
  const piece = foundPiece(task, parts, words);
  if (!piece) return null;
  return (
    <p data-testid="found-in" className={cn("truncate text-[13px] text-ink-600 dark:text-ink-300", className)}>
      <Found text={piece} />
    </p>
  );
}
