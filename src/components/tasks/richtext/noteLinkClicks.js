// @ts-check
/**
 * @file A press on a link to another note goes to that note, here in the app.
 * Every other link behaves as it does anywhere (extensions.js): the caret is
 * placed, and the link bar offers to open it. Ctrl or Cmd still opens a new tab.
 */
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";

/** @param {(href: string) => boolean} follow  whether the address was ours and has been gone to */
export const noteLinkClicks = (follow) =>
  Extension.create({
    name: "noteLinkClicks",
    addProseMirrorPlugins: () => [
      new Plugin({
        key: new PluginKey("noteLinkClicks"),
        props: {
          handleDOMEvents: {
            click(view, event) {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return false;
              const anchor = event.target instanceof Element ? event.target.closest("a") : null;
              if (!anchor || !view.dom.contains(anchor) || !follow(anchor.getAttribute("href") || "")) return false;
              event.preventDefault();
              return true;
            },
          },
        },
      }),
    ],
  });
