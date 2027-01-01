// @ts-check
/**
 * @file Coming in from outside: holding the app's icon (the manifest's
 * shortcuts) and sharing a page to it (its share_target). Both arrive as
 * an address with `?do=`, which is acted on once and taken off, so a
 * reload doesn't do it again.
 */
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { startPath } from "@/lib/navigation";
import { searchEverything } from "@/lib/search-everything";
import { openNewTask } from "@/lib/task-window";

/** What a share can bring (public/manifest.json names the same three). */
const SHARED = ["title", "text", "url"];
const TITLE_LENGTH = 200;

/**
 * Where "/" and "/share" lead: the page the app opens on, with what was
 * asked for still on it.
 * @param {{ pathname: string, search: string }} location
 */
export function launchAddress({ pathname, search }) {
  const params = new URLSearchParams(search);
  if (pathname === "/share") params.set("do", "new");
  const kept = params.toString();
  return `${startPath()}${kept ? `?${kept}` : ""}`;
}

/**
 * A new task's start from what was shared. Browsers differ: a page may come
 * as a title and an address, or with the address inside the text.
 * @param {URLSearchParams} params
 * @returns {Record<string, string> | null}
 */
export function sharedTask(params) {
  const [title, text, url] = SHARED.map((name) => (params.get(name) || "").trim());
  const first = title || text.split("\n")[0];
  const name = (first || url).slice(0, TITLE_LENGTH);
  const more = [text !== name ? text : "", url && url !== name && !text.includes(url) ? url : ""].filter(Boolean).join("\n");
  return name ? { title: name, ...(more && { description: more }) } : null;
}

/** For the app's frame: do what the address asks. */
export function useLaunchRequest() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(search);
    const asked = params.get("do");
    if (asked !== "new" && asked !== "search") return;
    const draft = sharedTask(params);
    for (const name of ["do", ...SHARED]) params.delete(name);
    const left = params.toString();
    navigate(`${pathname}${left ? `?${left}` : ""}`, { replace: true, state });
    // A moment later: whoever answers is listening by then.
    setTimeout(() => (asked === "new" ? openNewTask(draft) : searchEverything("")), 50);
  }, [pathname, search, state, navigate]);
}
