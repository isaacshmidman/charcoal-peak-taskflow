// @ts-check
/**
 * @file For what is pressed beside the title: a day, a flag, a tag. With the
 * caret in the title, the press mustn't take it, or a phone's keyboard goes
 * away mid-sentence. Goes on `onMouseDown`, which touch sends too.
 */

/** Whether the caret is in a form's title box. */
export const inTitle = () => !!document.activeElement?.hasAttribute("data-title-input");

/** @param {{ preventDefault: () => void }} e */
export const keepCaret = (e) => {
  if (inTitle()) e.preventDefault();
};
