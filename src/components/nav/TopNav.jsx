// @ts-nocheck
/**
 * @file The navigation: where everything is, along the top of the screen
 * from a tablet up. (A phone gets the tab bar, nav/PhoneTabs.jsx.)
 *
 * Left to right: the name, the places (in the person's order, each with
 * its count), then search, tags, the person's own menu (Settings first,
 * and what the bar doesn't already show) and the main button. It never moves from page to
 * page: the links begin at the same place whether the page is a sheet of
 * paper beside the picture or all picture.
 *
 * It lies on the sky, and past the picture's edge on the paper, and is
 * solid in both, so what scrolls passes beneath it.
 */
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Hash, Keyboard, LogOut, Gift, Map as MapIcon, Milestone, MountainSnow, Pin, Plus, Search, Settings, Trash2, UserRound } from "lucide-react";
import Logo from "@/components/Logo";
import NavTip from "@/components/nav/NavTip";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { usePref } from "@/lib/device-prefs";
import { toTop } from "@/lib/to-top";
import OfflineStatus from "@/components/nav/OfflineStatus";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/lib/AuthContext";
import { gettingAround, MOUNTAIN, navRouteFor, saveGettingAround, TASK_VIEWS } from "@/lib/navigation";
import { placeOf } from "@/lib/climb/map";
import { isMacLike } from "@/lib/shortcuts";
import { useUnreadNews } from "@/lib/whats-new";
import { settingsPath } from "@/lib/settings-sections";
import { taskPagePath, useTagFilter } from "@/hooks/useTagFilter";
import { unfoldMap } from "@/lib/climb/unfold";
import { NavClimb } from "@/components/climb/MiniClimb";
import { orderTags, pinnedTags, togglePin } from "@/lib/tag-order";
import { cn } from "@/lib/utils";

/** How many tags show before "Show all". */
const TAGS_SHOWN = 8;

const round =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-700 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-selected dark:text-ink-300 dark:hover:text-ink-100";
const menuRow = "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-ink-700 transition-colors hover:bg-selected hover:text-ink-900 dark:text-ink-200 dark:hover:text-ink-100";

/**
 * The tags, each with how many open tasks wear it: pinned ones first, then
 * the ones opened most (lib/tag-order.js).
 */
function TagsMenu({ tags, activeTag, tagsTo, onTaskPage }) {
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [words, setWords] = useState("");
  const [pins, setPins] = useState(pinnedTags);
  useEffect(() => { setOpen(false); }, [pathname, search]);
  useEffect(() => { if (!open) setWords(""); else setPins(pinnedTags()); }, [open]);
  const ordered = orderTags(tags);
  const many = tags.length > TAGS_SHOWN;
  const wanted = words.trim().toLowerCase();
  const shown = wanted ? ordered.filter(({ tag }) => tag.toLowerCase().includes(wanted)) : all ? ordered : ordered.slice(0, TAGS_SHOWN);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <NavTip label="Tags">
        <PopoverTrigger asChild>
          <button type="button" aria-label="Tags" className={cn(round, activeTag && "bg-chosen text-chosen-foreground hover:bg-chosen hover:text-chosen-foreground dark:text-chosen-foreground dark:hover:text-chosen-foreground")}>
            <Hash className="h-[18px] w-[18px]" />
          </button>
        </PopoverTrigger>
      </NavTip>
      <PopoverContent align="end" className="max-h-[70dvh] w-60 overflow-y-auto p-1.5">
        {tags.length === 0 && <p className="px-2.5 py-2 text-sm leading-5 text-ink-600 dark:text-ink-300">Type # in a task's title to make your first tag</p>}
        {many && (
          <input
            type="search"
            value={words}
            onChange={(e) => setWords(e.target.value)}
            aria-label="Find a tag"
            placeholder="Find a tag"
            className="mb-1 h-9 w-full rounded-lg border border-border-hairline bg-transparent px-2.5 text-base text-ink-900 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-100 md:text-sm"
          />
        )}
        {wanted && shown.length === 0 && <p className="px-2.5 py-2 text-sm text-ink-500 dark:text-ink-400">No tag like that</p>}
        <nav aria-label="Tags" className="flex flex-col gap-0.5">
          {shown.map(({ tag: name, count }) => {
            const pinned = pins.includes(name);
            return (
              <div key={name} className="group/tag relative flex items-center">
                <Link
                  to={taskPagePath(onTaskPage ? pathname : tagsTo, name)}
                  aria-label={`Tag ${name}`}
                  aria-current={activeTag === name ? "page" : undefined}
                  className={cn(menuRow, "min-w-0 flex-1 pr-10", activeTag === name && "bg-selected font-semibold text-ink-900 dark:text-ink-50")}
                >
                  <Hash className="h-[15px] w-[15px] shrink-0 text-ink-400 dark:text-ink-500" />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  {count > 0 && <span className="text-xs tabular-nums text-ink-400 dark:text-ink-500">{count}</span>}
                </Link>
                {/* Its room is always kept, so nothing moves as it shows. */}
                <button
                  type="button"
                  onClick={() => setPins(togglePin(name))}
                  aria-pressed={pinned}
                  aria-label={`Keep ${name} on top`}
                  title={pinned ? "Unpin" : "Keep on top"}
                  className={cn(
                    "absolute right-1 flex h-8 w-8 items-center justify-center rounded-md outline-none transition-opacity hover:text-ink-900 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50 dark:hover:text-ink-100",
                    pinned ? "text-ink-900 dark:text-ink-100" : "text-ink-400 opacity-0 group-focus-within/tag:opacity-100 group-hover/tag:opacity-100 dark:text-ink-500 [@media(hover:none)]:opacity-100",
                  )}
                >
                  <Pin className={cn("h-3.5 w-3.5", pinned && "fill-current")} />
                </button>
              </div>
            );
          })}
        </nav>
        {many && !wanted && (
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

/**
 * The person's own menu: Settings, what they've deleted, and the way out.
 * After an update with news it carries a dot, and "What's new" stands in it.
 */
function YouMenu({ mountain, onHelp }) {
  const { pathname, search } = useLocation();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const toLinks = gettingAround() === "mountain" && mountain;
  const news = useUnreadNews();
  useEffect(() => { setOpen(false); }, [pathname, search]);
  const letter = (user?.full_name || user?.email || "").trim().charAt(0).toUpperCase();
  const here = pathname === "/Settings" || pathname === "/RecentlyDeleted";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <NavTip label="Settings and more" className="mx-1">
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={news ? "You, there's news" : "You"}
            className={cn(
              "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chosen text-sm font-semibold text-chosen-foreground outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-sun-400 focus-visible:ring-offset-2",
              here && "ring-[3px] ring-sun-400",
            )}
          >
            {letter || <UserRound className="h-4 w-4" />}
            {news && <span aria-hidden="true" data-testid="news-dot" className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--sky-top)] bg-sun-500" />}
          </button>
        </PopoverTrigger>
      </NavTip>
      <PopoverContent align="end" className="w-64 p-1.5">
        {user?.email && <p className="truncate px-2.5 pb-1.5 pt-1 text-xs text-ink-500 dark:text-ink-400">{user.email}</p>}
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
        {news && (
          <Link to={settingsPath("whats-new")} onClick={() => setOpen(false)} className={menuRow}>
            <Gift className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
            What's new
            <span aria-hidden="true" className="ml-auto h-2 w-2 rounded-full bg-sun-500" />
          </Link>
        )}
        {/* Where the bar has no room for its button. */}
        {!mountain && (
          <button type="button" onClick={() => { setOpen(false); unfoldMap(); }} className={cn(menuRow, "w-full text-left min-[1080px]:hidden")}>
            <MapIcon className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
            Unfold the map
          </button>
        )}
        <button type="button" onClick={() => { setOpen(false); onHelp(); }} className={cn(menuRow, "w-full text-left")}>
          <Keyboard className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
          Keyboard shortcuts
        </button>
        <button type="button" onClick={() => { setOpen(false); saveGettingAround(toLinks ? "links" : "mountain"); }} className={cn(menuRow, "w-full text-left")}>
          <Milestone className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
          {toLinks ? "Get around by links" : "Get around by the mountain"}
        </button>
        <button type="button" onClick={() => { setOpen(false); setLeaving(true); }} className={cn(menuRow, "w-full text-left")}>
          <LogOut className="h-[17px] w-[17px] text-ink-500 dark:text-ink-400" />
          Log out
        </button>
      </PopoverContent>
      {/* Asked in the same words as in Settings. */}
      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent aria-describedby={undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>Log out of Zephyrly?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => logout()}>Log out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Popover>
  );
}

/** For someone who gets around by the mountain: back out to it, beside the place you are in. */
function ToMountain({ singleKeys }) {
  const { pathname, search } = useLocation();
  if (pathname === MOUNTAIN) return null;
  return (
    <NavTip label="The mountain" keys={singleKeys ? "g o" : undefined}>
    <Link
      to={`${MOUNTAIN}?at=${encodeURIComponent(placeOf(pathname, search))}`}
      className="flex h-10 shrink-0 items-center gap-2 rounded-full px-3 text-[15px] font-medium text-ink-800 outline-none transition-colors hover:bg-selected hover:text-ink-900 focus-visible:ring-2 focus-visible:ring-ring/50 dark:text-ink-200 dark:hover:text-ink-50 xl:px-3.5"
    >
      <MountainSnow className="h-[18px] w-[18px] shrink-0" />
      The mountain
    </Link>
    </NavTip>
  );
}

export default function TopNav({ mountain = false, items, counts, defaultNav, tagsTo = "/Active", showTags = true, onSearch, onAdd, addLabel, onHelp, online, paper, clear, night }) {
  const { pathname } = useLocation();
  const singleKeys = usePref("singleKeys") === "on";
  const mod = isMacLike() ? "⌘K" : "Ctrl K";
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
          {mountain && <ToMountain singleKeys={singleKeys} />}
          {!mountain && items.map((item, index) => {
            const active = !activeTag && navRouteFor(pathname) === item.path;
            const count = counts.byPath[item.path] || 0;
            return (
              <NavTip key={item.path} label={item.label} keys={singleKeys ? String(index + 1) : undefined}>
              <Link
                to={item.to}
                // Pressing the place you're already in goes to the top of
                // its page, and the page goes back to its top level.
                onClick={(e) => {
                  if (active) toTop(e);
                }}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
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
              </NavTip>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-0.5">
          <NavClimb />
          {!online && <OfflineStatus side="bottom" className={cn(round, "text-red-600 dark:text-red-300")} />}
          <NavTip label="Search everything" keys={mod}>
            <button
              type="button"
              onClick={onSearch}
              // Not just "Search": that is the name of each page's own search button.
              aria-label="Search everything"
              className={round}
            >
              <Search className="h-[18px] w-[18px]" />
            </button>
          </NavTip>
          <NavTip label="Unfold the map" keys={singleKeys ? "u" : undefined} className={cn(!mountain && "hidden min-[1080px]:inline-flex")}>
            <button type="button" onClick={unfoldMap} aria-label="Unfold the map" className={round}>
              <MapIcon className="h-[18px] w-[18px]" />
            </button>
          </NavTip>
          {!mountain && showTags && <TagsMenu tags={tags} activeTag={activeTag} tagsTo={tagsTo} onTaskPage={onTaskPage} />}
          <YouMenu mountain={mountain} onHelp={onHelp} />
          <NavTip label={addLabel} keys={singleKeys ? "n" : undefined} end className="ml-1">
            <Button aria-label={addLabel} data-testid={addLabel === "New note" ? "new-note-button" : undefined} onClick={onAdd} className="h-10 gap-1.5 px-4 text-[15px] max-md:w-10 max-md:px-0">
              <Plus className="h-4 w-4" />
              <span className="hidden md:inline">{addLabel}</span>
            </Button>
          </NavTip>
        </div>
      </div>
    </header>
  );
}
