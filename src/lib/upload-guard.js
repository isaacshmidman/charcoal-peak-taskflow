// @ts-check
/**
 * @file While a file is still going up, closing the tab asks first. A file
 * already queued on the device is safe and doesn't count.
 */
let going = 0;

/** @param {BeforeUnloadEvent} event */
function ask(event) {
  event.preventDefault();
  event.returnValue = "";
}

/** Hold the guard until the returned function is called. */
export function holdTab() {
  if (going === 0) window.addEventListener("beforeunload", ask);
  going += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    going -= 1;
    if (going === 0) window.removeEventListener("beforeunload", ask);
  };
}
