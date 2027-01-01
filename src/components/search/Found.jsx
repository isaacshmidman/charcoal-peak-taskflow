// @ts-check
/**
 * @file What a page's search shows of itself: the words found underlined in
 * the titles (as Search everything does), and a way to look further when the
 * page has none.
 */
import { createContext, useContext } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchEverything } from "@/lib/search-everything";

const Words = createContext("");

/** Around a list, so the titles in it know what was searched for. @param {{ words: string, children: import("react").ReactNode }} props */
export function SearchWords({ words, children }) {
  return <Words.Provider value={words.trim()}>{children}</Words.Provider>;
}

/** The words being searched for around here, or "". */
export const useSearchedWords = () => useContext(Words);

/**
 * A title, or the stretch of it from `from` to `to`, with the first place
 * the searched words appear underlined.
 * @param {{ text: string, from?: number, to?: number }} props
 */
export function Found({ text, from = 0, to = text.length }) {
  const words = useContext(Words);
  const at = words ? text.toLowerCase().indexOf(words.toLowerCase()) : -1;
  const start = Math.min(Math.max(at, from), to);
  const end = Math.min(Math.max(at + words.length, from), to);
  if (at < 0 || start >= end) return <>{text.slice(from, to)}</>;
  return (
    <>
      {text.slice(from, start)}
      <mark className="bg-transparent text-inherit underline decoration-sun-400 decoration-[3px] underline-offset-4">{text.slice(start, end)}</mark>
      {text.slice(end, to)}
    </>
  );
}

/** @param {{ words: string, className?: string }} props */
export function SearchEverything({ words, className }) {
  const asked = words.trim();
  if (!asked) return null;
  return (
    <Button type="button" variant="outline" className={`mt-3 h-auto min-h-9 max-w-full whitespace-normal text-left [overflow-wrap:anywhere] ${className || ""}`} onClick={() => searchEverything(asked)}>
      <Search className="mr-2 h-4 w-4 shrink-0" aria-hidden="true" />
      Search everything for “{asked}”
    </Button>
  );
}
