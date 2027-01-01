// @ts-check
/**
 * @file A named part of a page that is a hill: its name and count, and
 * what stands on it. On a wide screen the name is to the left of the rest.
 *
 * Its ridge rises over the section above, so each leaves room at its foot
 * for the next one's.
 */
import { forwardRef } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import Company from "@/components/company/Company";
import { Ridge } from "./Scene";

/**
 * @typedef {{
 *   title: string, heading?: import("react").ReactNode, sub?: import("react").ReactNode, count?: import("react").ReactNode, late?: boolean,
 *   on: 0 | 1 | 2 | 3 | 4 | 5, seed: number, ridge?: number, trees?: number, homes?: number, lights?: number,
 *   houseName?: (i: number) => string, onHouse?: (i: number) => void,
 *   doing?: import("@/components/climb/engine/company").Doing, spot?: number, last?: boolean, aside?: import("react").ReactNode, className?: string,
 *   children?: import("react").ReactNode, beside?: import("react").ReactNode, stickyName?: boolean,
 * } & Record<string, any>} HillSectionProps
 *   `on`: which hill, 0 far and pale to 5 underfoot. `homes` and `lights`:
 *   a village on its ridge; with `onHouse`, its lit houses can be pressed. `last`: the ground at the foot of the page.
 *   `heading`: drawn in place of the title, when the name does something.
 *   `beside`: a small control after the name. `stickyName`: on a wide screen the name stays in view
 *   beside a long list (`--stick-top` says below what).
 *   `doing`: the climber and the dog are on its ridge, and what they do there; `spot`: how far across.
 */

/** @type {import("react").ForwardRefExoticComponent<HillSectionProps & import("react").RefAttributes<HTMLElement>>} */
const HillSection = forwardRef(function HillSection(
  { title, heading, sub, count, late = false, on, seed, ridge, trees = 0, homes = 0, lights = 0, houseName, onHouse, doing, spot = 0.7, last = false, aside, beside, stickyName = false, className, children, ...props },
  ref,
) {
  const phone = useIsMobile();
  const height = ridge ?? (phone ? 34 : 50);
  return (
    <section
      ref={ref}
      aria-label={title}
      className={cn("land relative px-[var(--gutter)] pt-2 sm:pt-3", `land-${on}`, on >= 2 && "dark", last ? "flex-1 pb-28 sm:pb-12" : "pb-12 sm:pb-[4.75rem]", className)}
      {...props}
    >
      <Ridge
        on={on}
        seed={seed}
        height={height}
        trees={trees}
        treeHeight={phone ? 20 : 30}
        homes={homes}
        lights={lights}
        houseName={houseName}
        onHouse={onHouse}
        width={phone ? 520 : undefined}
        from={phone ? 74 : 230}
        to={phone ? 440 : 1210}
        homeSize={phone ? 0.95 : 1.25}
      />
      {doing && <Company doing={doing} on={on} seed={seed} height={height} width={phone ? 520 : 1440} spot={spot} size={phone ? 0.66 : 0.86} />}
      <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-x-8">
        <header className={cn("flex items-start justify-between gap-3 pb-1.5 lg:block", stickyName && "lg:sticky lg:top-[var(--stick-top,0px)] lg:self-start lg:pt-1")}>
          <div className={cn("min-w-0", beside && "flex items-start gap-2.5")}>
            <div className="min-w-0">
            <h2 className="line-clamp-2 text-[1.55rem] [overflow-wrap:anywhere] font-semibold leading-tight tracking-[-0.025em] text-ink-900 dark:text-ink-50 lg:text-[1.75rem]" title={title}>
              {heading ?? title}
              {count != null && <span className={cn("ml-2 text-base font-normal tracking-normal tabular-nums", late ? "font-medium text-red-700 dark:text-sun-300" : "text-ink-600 dark:text-ink-300")}>{count}</span>}
            </h2>
            {sub && <p className="text-[14px] text-ink-600 dark:text-ink-300">{sub}</p>}
            </div>
            {beside && <div className="shrink-0 pt-1">{beside}</div>}
          </div>
          {aside && <div className="shrink-0 lg:pt-3">{aside}</div>}
        </header>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
});
export default HillSection;
