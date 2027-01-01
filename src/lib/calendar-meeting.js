// @ts-check
/**
 * @file The link to a meeting, if an event carries one. Connected calendars
 * give us no field for it, so it is looked for in the description, and only
 * the well known meeting services count: a link is pressed on trust.
 */
const SERVICES = /(^|\.)(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|meet\.jit\.si)$/;

/**
 * @param {{ description?: string | null } | null | undefined} task
 * @returns {string} the address, or "" when there is none
 */
export function meetingLink(task) {
  // A description may be words or HTML; either way the address is in it.
  for (const [found] of String(task?.description || "").matchAll(/https:\/\/[^\s"'<>\\]+/g)) {
    const url = found.replace(/&amp;/g, "&").replace(/[.,;:!?)\]]+$/, "");
    try {
      const { hostname, pathname } = new URL(url);
      // A bare front page is a mention of the service, not a room.
      if (SERVICES.test(hostname) && pathname.length > 1) return url;
    } catch { /* not an address after all */ }
  }
  return "";
}
