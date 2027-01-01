// @ts-check
/** @file What a page is called in the browser's tab and read out on arriving. */
import { NAV_LABELS } from "@/lib/navigation";

const OTHERS = { "/Settings": "Settings", "/RecentlyDeleted": "Recently deleted" };

/**
 * "Calendar", "work · Tasks", or "" for an address with no page.
 * @param {string} pathname
 * @param {string} [search]
 */
export function pageName(pathname, search = "") {
  const name = NAV_LABELS[pathname] || OTHERS[pathname] || "";
  const tag = new URLSearchParams(search).get("tag");
  return name && tag ? `${tag} · ${name}` : name;
}
