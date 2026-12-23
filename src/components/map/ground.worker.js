// @ts-nocheck
/** @file Works out the map's ground beside the page, so the page stays free to move. */
import { workOut } from "./ground";

self.onmessage = (e) => {
  const done = workOut(e.data);
  self.postMessage(done, [done.out.buffer]);
};
