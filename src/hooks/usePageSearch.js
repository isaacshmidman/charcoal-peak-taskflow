// @ts-check
/**
 * @file A page's search words, kept in its address as `?q=`, so Back and a
 * reload bring them back. Typing replaces the entry rather than adding one,
 * so Back leaves the page instead of undoing it letter by letter.
 */
import { useCallback, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";

/** @returns {[string, (words: string) => void]} */
export function usePageSearch() {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const inAddress = params.get("q") || "";
  // The box reads from here, not from the address: a router that updates a
  // beat late would throw the caret to the end.
  const [search, setLocal] = useState(inAddress);
  const [seen, setSeen] = useState(inAddress);
  if (seen !== inAddress) {
    setSeen(inAddress);
    setLocal(inAddress);
  }
  const setSearch = useCallback((/** @type {string} */ words) => {
    setLocal(words);
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (words) next.set("q", words);
      else next.delete("q");
      return next;
    }, { replace: true, state });
  }, [setParams, state]);
  return [search, setSearch];
}
