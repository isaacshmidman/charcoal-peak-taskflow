// @ts-nocheck
/**
 * @file The navigation: where everything is, along the top of the screen
 * from a tablet up. (A phone gets the tab bar, nav/PhoneTabs.jsx.)
 *
 * Left to right: the name, the places (in the person's order, each with
 * its count), then search, tags, the person's own menu (Settings and
 * Recently deleted) and the main button. It never moves from page to
 * page: the links begin at the same place whether the page is a sheet of
 * paper beside the picture or all picture.
 *
 * It lies on the sky, and past the picture's edge on the paper, and is
 * solid in both, so what scrolls passes beneath it.
 */
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Hash, Map as MapIcon, MountainSnow, Plus, Search, Settings, Trash2, UserRound, Wind } from "lucide-react";
import Logo from "@/components/Logo";
import OfflineStatus from "@/components/nav/OfflineStatus";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/lib/AuthContext";
import { MOUNTAIN, navRouteFor, TASK_VIEWS } from "@/lib/navigation";
import { placeOf } from "@/lib/climb/map";
import { isMacLike } from "@/lib/shortcuts";
import { taskPagePath, useTagFilter } from "@/hooks/useTagFilter";
import { trainingShown } from "@/lib/climb/shown";
import { TRAINING_PATH } from "@/lib/world/parts";
import { unfoldMap } from "@/lib/climb/unfold";
import { NavClimb } from "@/components/climb/MiniClimb";
import { cn } from "@/lib/utils";

/** How many tags show before "Show all". */
const TAGS_SHOWN = 8;

const round =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-700 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-selected dark:text-ink-300 dark:hover:text-ink-100";
const menuRow = "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-ink-700 transition-colors hover:bg-selected hover:text-ink-900 dark:text-ink-200 dark:hover:text-ink-100";

/** The tags, each with how many open tasks wear it. */
function TagsMenu({ tags, activeTag, tagsTo, onTaskPage }) {
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => { setOpen(false); }, [pathname, search]);
  const shown = all ? tags : tags.slice(0, TAGS_SHOWN);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Tags" title="Tags" className={cn(round, activeTag && "bg-chosen text-chosen-foreground hover:bg-chosen hover:text-chosen-foreground dark:text-chosen-foreground dark:hover:text-chosen-foreground")}>
          <Hash className="h-[18px] w-[18px]" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[70dvh] w-60 overflow-y-auto p-1.5">
        <nav aria-label="Tags" className="flex flex-col gap-0.5">
          {shown.map(({ tag: name, count }) => (
            <Link
              key={name}
              to={taskPagePath(onTaskPage ? pathname : tagsTo, name)}
              aria-label={`Tag ${name}`}
              aria-current={activeTag === name ? "page" : undefined}
              className={cn(menuRow, activeTag === name && "bg-selected font-semibold text-ink-900 dark:text-ink-50")}
            >
              <Hash className="h-[15px] w-[15px] shrink-0 text-ink-400 dark:text-ink-500" />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {count > 0 && <span className="text-xs tabular-nums text-ink-400 dark:text-ink-500">{count}</span>}
            </Link>
          ))}
        </nav>
        {tags.length > TAGS_SHOWN && (
          <button
            type="button"
            onClick={() => setAll((value) => !value)}
            className="mt-0.5 h-8 w-full rounded-lg px-2.5 text-left text-xs text-ink-500 transition-colors hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100"
          >
            {all ? "Show fewer" : `Show all ${tags.length}`}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** The person's own menu: Settings, and what they've deleted. */
function YouMenu() {
  const { pathname, search } = useLocation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [pathname, search]);
  const letter = (user?.full_name || user?.email || "").trim().charAt(0).toUpperCase();
  const here = pathname === "/Settings" || pathname === "/RecentlyDeleted";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="You"
          title="Settings and more"
          className={cn(
            "mx-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chosen text-sm font-semibold text-chosen-foreground outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-sun-400 focus-visible:ring-offset-2",
            here && "ring-[3px] ring-sun-400",
          )}
        >
          {letter || <UserRound className="h-4 w-4" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-1.5">
        {user?.email && <p className="truncate px-2.5 pb-1.5 pt-1 text-xs text-ink-500 dark:text-ink-400">{user.email}</p>}
        {/* It has a button of its own where there is room for one; it is here on every screen. */}
        <button type="button" onClick={() => { setOpen(false); unfoldMap(); }} className={cn(menuRow, "w-full text-left")}>
          <MapIcon className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
          Unfold the map
        </button>
        {trainingShown() && (
          <Link to={TRAINING_PATH} onClick={() => setOpen(false)} className={menuRow}>
            <Wind className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
            Training
          </Link>
        )}
        <Link
          to="/Settings"
          onClick={() => { setOpen(false); window.dispatchEvent(new Event("settingsNavClicked")); }}
          aria-current={pathname === "/Settings" ? "page" : undefined}
          className={cn(menuRow, pathname === "/Settings" && "bg-selected font-medium")}
        >
          <Settings className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
          Settings
        </Link>
        <Link
          to="/RecentlyDeleted"
          onClick={() => setOpen(false)}
          aria-current={pathname === "/RecentlyDeleted" ? "page" : undefined}
          className={cn(menuRow, pathname === "/RecentlyDeleted" && "bg-selected font-medium")}
        >
          <Trash2 className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
          Recently deleted
        </Link>
      </PopoverContent>
    </Popover>
  );
}

/** For someone who gets around by the mountain: back out to it, beside the place you are in. */
function ToMountain() {
  const { pathname, search } = useLocation();
  if (pathname === MOUNTAIN) return null;
  return (
    <Link
      to={`${MOUNTAIN}?at=${encodeURIComponent(placeOf(pathname, search))}`}
      title="The mountain (g then o)"
      className="flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-[15px] font-medium text-ink-800 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-200 dark:hover:text-ink-50 xl:px-3.5"
    >
      <MountainSnow className="h-[18px] w-[18px] shrink-0" />
      The mountain
    </Link>
  );
}

export default function TopNav({ mountain = false, items, counts, defaultNav, tagsTo = "/Active", showTags = true, onSearch, onAdd, addLabel, online, paper, clear, night }) {
  const { pathname } = useLocation();
  const tag = useTagFilter();
  const onTaskPage = TASK_VIEWS.some((view) => view.path === pathname);
  const activeTag = onTaskPage ? tag : "";
  // With the list and the board both turned off, a tag has nowhere to open.
  const tags = showTags ? counts.tags : [];

  return (
    <header data-testid="top-nav" className={cn("fixed inset-x-0 top-0 z-40 hidden h-[var(--header-height)] sm:block", night && "dark")}>
      {/* What it lies on. */}
      {!clear && <div aria-hidden="true" className="absolute inset-0 bg-[var(--sky-top)]" />}
      {paper && <div aria-hidden="true" className="absolute inset-y-0 left-[var(--picture)] right-0 hidden bg-surface-page lg:block" />}

      <div className="relative flex h-full items-center px-[var(--gutter)] lg:pl-0">
        <Link
          to={defaultNav}
          aria-label="Zephyrly"
          className="flex shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-lg:mr-3 lg:ml-[var(--gutter)] lg:w-[calc(var(--nav-start)-2px)]"
        >
          <Logo size={26} />
          <span className="hidden truncate text-[1.375rem] font-bold tracking-[-0.03em] text-ink-900 dark:text-ink-100 lg:block">Zephyrly</span>
        </Link>

        <nav aria-label="Main" className="flex min-w-0 flex-1 items-center lg:-ml-3">
          {mountain && <ToMountain />}
          {!mountain && items.map((item) => {
            const active = !activeTag && navRouteFor(pathname) === item.path;
            const count = counts.byPath[item.path] || 0;
            return (
              <Link
                key={item.path}
                to={item.to}
                // Clicking the place you're already in takes its page back
                // to its top level, as it always has.
                onClick={() => window.dispatchEvent(new Event(`navClicked:${item.path}`))}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className={cn(
                  "flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[15px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 xl:px-3.5",
                  active
                    ? "bg-chosen text-chosen-foreground"
                    : "text-ink-800 hover:bg-selected hover:text-ink-900 dark:text-ink-200 dark:hover:text-ink-50",
                )}
              >
                <item.icon className="h-[18px] w-[18px] shrink-0 md:hidden" />
                <span className="hidden md:block">{item.label}</span>
                {count > 0 && (
                  <span data-testid={`nav-count-${item.path.slice(1)}`} className="hidden text-xs font-normal tabular-nums opacity-70 min-[860px]:block">
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-0.5">
          <NavClimb />
          {!online && <OfflineStatus side="bottom" className={cn(round, "text-red-600 dark:text-red-300")} />}
          <button
            type="button"
            onClick={onSearch}
            // Not just "Search": that is the name of each page's own search button.
            aria-label="Search everything"
            title={`Search everything, or jump to a page (${isMacLike() ? "⌘K" : "Ctrl K"})`}
            className={round}
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          <button type="button" onClick={unfoldMap} aria-label="Unfold the map" title="Unfold the map (u)" className={cn(round, !mountain && "hidden min-[1080px]:inline-flex")}>
            <MapIcon className="h-[18px] w-[18px]" />
          </button>
          {!mountain && tags.length > 0 && <TagsMenu tags={tags} activeTag={activeTag} tagsTo={tagsTo} onTaskPage={onTaskPage} />}
          <YouMenu />
          <Button aria-label={addLabel} data-testid={addLabel === "New note" ? "new-note-button" : undefined} onClick={onAdd} className="ml-1 h-10 gap-1.5 px-4 text-[15px] max-md:w-10 max-md:px-0">
            <Plus className="h-4 w-4" />
            <span className="hidden md:inline">{addLabel}</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
