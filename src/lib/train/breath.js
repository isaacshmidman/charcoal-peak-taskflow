// @ts-check
/**
 * @file The breathing exercises at Training, and where in one a moment is.
 * All of it is worked out from how long someone has been at it, so what is
 * on the screen, in the picture and in the ears can't drift apart.
 *
 * Only slow ones. Fast breathing and long holds can make people faint, so
 * they aren't here and shouldn't be added.
 */

/** @typedef {{ word: string, seconds: number, to: number }} Step  `to`: how full the lungs are at its end, 0 to 1 */
/** @typedef {{ id: string, name: string, when: string, how: string, minutes: number[], steps: Step[] }} Exercise */

/** @type {Exercise[]} */
export const EXERCISES = [
  {
    id: "settle", name: "Settle", when: "For stress, or a bad moment", how: "A deep breath in, a little more on top, and a long breath out.", minutes: [1, 5],
    steps: [{ word: "Breathe in", seconds: 3, to: 0.78 }, { word: "A little more", seconds: 1, to: 1 }, { word: "Let it all out", seconds: 6, to: 0 }],
  },
  {
    id: "steady", name: "Steady", when: "Before you need to focus", how: "In, hold, out, hold, four seconds each.", minutes: [2, 5],
    steps: [{ word: "Breathe in", seconds: 4, to: 1 }, { word: "Hold", seconds: 4, to: 1 }, { word: "Breathe out", seconds: 4, to: 0 }, { word: "Hold", seconds: 4, to: 0 }],
  },
  {
    id: "slow", name: "Slow", when: "For the end of the day", how: "In for five seconds, out for five.", minutes: [3, 10],
    steps: [{ word: "Breathe in", seconds: 5, to: 1 }, { word: "Breathe out", seconds: 5, to: 0 }],
  },
];

/** Time to sit down before the first breath. */
export const LEAD = 3;

/** @param {string | null | undefined} id */
export const exerciseBy = (id) => EXERCISES.find((exercise) => exercise.id === id) || null;

/** @param {Exercise} exercise */
export const cycleOf = (exercise) => exercise.steps.reduce((sum, step) => sum + step.seconds, 0);

/** How long it really goes on: whole breaths, so it never stops with the lungs full. @param {Exercise} exercise @param {number} minutes */
export const lengthOf = (exercise, minutes) => Math.max(1, Math.round((minutes * 60) / cycleOf(exercise))) * cycleOf(exercise);

const smooth = (/** @type {number} */ t) => (1 - Math.cos(Math.PI * t)) / 2;

/**
 * Where it has got to.
 * @param {Exercise} exercise
 * @param {number} minutes
 * @param {number} seconds  since it was started, the getting ready included
 * @returns {{ step: number, word: string, left: number, full: number, share: number, over: boolean }}
 *   `step`: a number of its own for every step there is, -1 while getting ready. `left`: whole
 *   seconds of it to go. `full`: the lungs, 0 to 1. `share`: of the whole exercise.
 */
export function breathAt(exercise, minutes, seconds) {
  if (seconds < LEAD) return { step: -1, word: "Get comfortable", left: Math.ceil(LEAD - Math.max(0, seconds)), full: 0, share: 0, over: false };
  const total = lengthOf(exercise, minutes);
  const at = seconds - LEAD;
  if (at >= total) return { step: Math.round(total / cycleOf(exercise)) * exercise.steps.length, word: "", left: 0, full: 0, share: 1, over: true };
  const cycle = cycleOf(exercise);
  const round = Math.floor(at / cycle);
  let into = at - round * cycle;
  let from = exercise.steps[exercise.steps.length - 1].to;
  let i = 0;
  while (i < exercise.steps.length - 1 && into >= exercise.steps[i].seconds) {
    into -= exercise.steps[i].seconds;
    from = exercise.steps[i].to;
    i += 1;
  }
  const { word, seconds: long, to } = exercise.steps[i];
  return { step: round * exercise.steps.length + i, word, left: Math.max(1, Math.ceil(long - into)), full: from + (to - from) * smooth(Math.min(1, into / long)), share: at / total, over: false };
}
