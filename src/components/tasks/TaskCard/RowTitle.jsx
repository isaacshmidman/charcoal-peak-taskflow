// @ts-check
/**
 * @file A row's title. Usually one button, so the keyboard can open the task.
 * With a web address in it, the address shows as its site's name and opens in
 * a new tab, so the button can't hold it: the words open the task on a press,
 * and a button only a keyboard or a screen reader meets does the same.
 */
import React from "react";
import { Found } from "@/components/search/Found";
import { cn } from "@/lib/utils";
import { readableTitle, titleParts } from "./titleLinks";

/**
 * @param {{
 *   title: string,
 *   onOpen: (e: React.MouseEvent) => void,
 *   verb?: string,            // what the button's name starts with; "" for the title alone
 *   pressed?: boolean,        // while rows are being chosen
 *   className?: string,
 *   after?: React.ReactNode,  // a flag after the title
 *   plain?: React.ReactNode,  // the words of a title with no address, drawn some other way
 * }} props
 */
export default function RowTitle({ title, onOpen, verb = "Edit", pressed, className, after = null, plain = null }) {
  const parts = titleParts(title);
  const named = verb ? `${verb} ${readableTitle(title)}` : readableTitle(title);
  if (!parts) {
    return (
      <button
        type="button"
        data-row-title
        title={title}
        aria-label={named}
        aria-pressed={pressed}
        onClick={(e) => { e.stopPropagation(); onOpen(e); }}
        className={cn("max-w-full rounded text-left outline-none [overflow-wrap:anywhere]", className)}
      >
        {plain ?? <><Found text={title} />{after}</>}
      </button>
    );
  }
  /** @param {React.MouseEvent} e */
  const open = (e) => { e.stopPropagation(); onOpen(e); };
  return (
    <span title={title} className={cn("max-w-full cursor-pointer text-left [overflow-wrap:anywhere] [&:has(button:focus-visible)]:underline", className)}>
      <button type="button" data-row-title aria-label={named} aria-pressed={pressed} onClick={open} className="sr-only" />
      {parts.map((part) => (part.href ? (
        <a
          key={part.from}
          href={part.href}
          target="_blank"
          rel="noopener noreferrer"
          title={part.href}
          onClick={(e) => e.stopPropagation()}
          className="rounded underline decoration-ink-400 underline-offset-2 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {part.label}
        </a>
      ) : (
        // The button above is this press for the keyboard.
        <span key={part.from} onClick={open}><Found text={title} from={part.from} to={part.to} /></span>
      )))}
      {after}
    </span>
  );
}
