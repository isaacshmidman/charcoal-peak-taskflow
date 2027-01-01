// @ts-check
/**
 * @file What of the climb is part of the app for this person (Settings →
 * Appearance), kept on this device like the rest of Appearance:
 *   - the climb itself: the climber and the dog on every page, the way in
 *     from the navigation, Home and Today, and the metres that go up when
 *     something is finished
 *   - Training, the place to breathe, which goes on without the climb
 *   - the air: the season on the land, and the weather over it
 */

/** @param {string} key @param {string} event */
function remembered(key, event) {
  return {
    shown() {
      try { return localStorage.getItem(key) !== "true"; } catch { return true; }
    },
    /** @param {boolean} shown */
    set(shown) {
      try {
        if (shown) localStorage.removeItem(key);
        else localStorage.setItem(key, "true");
      } catch { /* storage refused: it stays as it was */ }
      window.dispatchEvent(new Event(event));
    },
    /** Be told when it changes, here or in another tab. @param {() => void} listener */
    subscribe(listener) {
      window.addEventListener(event, listener);
      window.addEventListener("storage", listener);
      return () => {
        window.removeEventListener(event, listener);
        window.removeEventListener("storage", listener);
      };
    },
  };
}

export const { shown: climbShown, set: setClimbShown, subscribe: subscribeToClimbShown } = remembered("climbHidden", "climbShownChanged");
export const { shown: trainingShown, set: setTrainingShown, subscribe: subscribeToTrainingShown } = remembered("trainingHidden", "trainingShownChanged");
export const { shown: airShown, set: setAirShown, subscribe: subscribeToAirShown } = remembered("airHidden", "airShownChanged");
