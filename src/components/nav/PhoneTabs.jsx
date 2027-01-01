// @ts-nocheck
/**
 * @file The phone's navigation: a bar along the bottom with a word under
 * every icon. The first three places in the person's order get a tab,
 * adding sits in the middle under the thumb, and More holds the rest:
 * search, the other places, tags, Recently deleted and Settings, as a
 * small landscape standing on the bar. While you are in one of the other
 * places, More wears that place's sign and name. The place you're already on goes to
 * the top of its page; pressed again there, it opens that page's search.
 *
 * The bar is 73px tall (8 + 44 + 20 + the hairline). Pages that fill the
 * screen exactly (the board, Notes, the calendar) subtract that number,
 * so change them together.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Ellipsis, Gift, LayoutGrid, ListPlus, Map as MapIcon, MountainSnow, NotebookPen, Plus, Search, Settings, Trash2 } from "lucide-react";
import { useBackCloses } from "@/hooks/useBackCloses";
import { settingsPath } from "@/lib/settings-sections";
import { useUnreadNews } from "@/lib/whats-new";
import { openNewTask } from "@/lib/task-window";
import { toTop } from "@/lib/to-top";
import { Birds, Journey, Ridge, Stars } from "@/components/sky/Scene";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isViewShown, MOUNTAIN, navRouteFor, TASK_VIEWS } from "@/lib/navigation";
import { placeOf } from "@/lib/climb/map";
import { taskPagePath, useTagFilter } from "@/hooks/useTagFilter";
import { unfoldMap } from "@/lib/climb/unfold";
import { TabRidge } from "@/components/climb/MiniClimb";
import { cn } from "@/lib/utils";
import { orderTags } from "@/lib/tag-order";
import { emitShortcut, SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { useWordsUnder } from "@/components/nav/useWordsUnder";

/** How many places get a tab of their own. */
const TABS = 3;
/** How many tags More lists. */
const TAGS_SHOWN = 6;

const tab = "flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] touch-manipulation transition-colors";
const tabOn = "font-semibold text-sun-300";
const tabOff = "font-medium text-ink-300";
const moreRow = "flex h-11 min-w-0 items-center gap-3 rounded-full px-3 text-[17px] font-medium text-ink-900 dark:text-ink-50";
const moreOn = "bg-chosen text-chosen-foreground dark:text-chosen-foreground";
const moreCount = "text-sm font-normal tabular-nums opacity-70";

/** How long a finger rests on + before it offers the choice. */
const HOLD_MS = 450;

/**
 * + in the middle of the bar. Held, it offers a task or a note just above the
 * thumb: slide up to one and let go, or lift and press it.
 */
function AddButton({ onAdd, addLabel, onAddNote }) {
  const [choosing, setChoosing] = useState(false);
  // The choice under the finger that is still down.
  const [over, setOver] = useState("");
  const timer = useRef(0);
  const held = useRef(false);
  const button = useRef(null);
  useBackCloses(choosing, () => setChoosing(false));
  const letGo = () => clearTimeout(timer.current);
  useEffect(() => letGo, []);
  const press = () => {
    held.current = false;
    setOver("");
    letGo();
    if (!isViewShown("/Notes")) return;
    timer.current = window.setTimeout(() => { held.current = true; setChoosing(true); }, HOLD_MS);
  };
  const choose = (make) => { setChoosing(false); setOver(""); make(); };
  // Nearest the thumb is what + does most.
  const choices = [
    { id: "note", label: "New note", Icon: NotebookPen, make: onAddNote },
    { id: "task", label: "New task", Icon: ListPlus, make: () => openNewTask() },
  ];
  /** A finger stays with what it first touched, so where it is now is looked up. */
  const choiceAt = (e) => document.elementFromPoint?.(e.clientX, e.clientY)?.closest("[data-add-choice]")?.getAttribute("data-add-choice") || "";
  return (
    <Popover open={choosing} onOpenChange={setChoosing}>
      <PopoverAnchor asChild>
        <button
          ref={button}
          type="button"
          onPointerDown={press}
          onPointerMove={(e) => { if (held.current) setOver(choiceAt(e)); }}
          onPointerUp={(e) => {
            letGo();
            if (!held.current) return;
            const chosen = choices.find((each) => each.id === choiceAt(e));
            if (chosen) choose(chosen.make);
          }}
          onPointerLeave={() => { if (!held.current) letGo(); }}
          onPointerCancel={letGo}
          onContextMenu={(e) => e.preventDefault()}
          // The lift of the finger that held it isn't a press.
          onClick={() => { if (held.current) held.current = false; else onAdd(); }}
          aria-label={addLabel}
          className="mx-auto flex h-11 w-11 select-none items-center justify-center rounded-full bg-[var(--phone-add)] text-[var(--phone-add-text)] touch-none transition-transform [-webkit-touch-callout:none] active:scale-95"
        >
          <Plus className="h-5 w-5" />
        </button>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        sideOffset={8}
        className="w-52 p-1.5"
        onOpenAutoFocus={(e) => e.preventDefault()}
        // The finger lifting from + isn't a press somewhere else.
        onInteractOutside={(e) => { if (button.current?.contains(e.target)) e.preventDefault(); }}
      >
        {choices.map(({ id, label, Icon, make }) => (
          <button
            key={id}
            type="button"
            data-add-choice={id}
            onClick={() => choose(make)}
            className={cn(moreRow, "h-12 w-full select-none text-left", over === id && moreOn)}
          >
            <Icon className="h-5 w-5 opacity-80" />
            {label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/**
 * The climber on the bar. He fades while the page scrolls, and at rest he
 * steps out of sight wherever he would stand on words.
 */
function Climber() {
  const { pathname, search } = useLocation();
  // An open note has its writing tools where he would stand.
  const covering = pathname === "/Notes" && new URLSearchParams(search).has("note");
  const [scrolling, setScrolling] = useState(false);
  const stand = useRef(null);
  const onWords = useWordsUnder(stand, '[data-testid="tab-climb"]', `${pathname}${search}`);
  useEffect(() => {
    let timer = 0;
    const moved = () => {
      setScrolling(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setScrolling(false), 500);
    };
    window.addEventListener("scroll", moved, { passive: true, capture: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", moved, { capture: true });
    };
  }, []);
  if (covering) return null;
  return (
    <div
      ref={stand}
      className={cn(
        "transition-opacity duration-200 [&_a]:transition-opacity",
        scrolling && "opacity-20",
        onWords && "[&_a:not(:focus-visible)]:!pointer-events-none [&_a:not(:focus-visible)]:opacity-0",
      )}
    >
      <TabRidge />
    </div>
  );
}

/** One hill of More. */
function MoreHill({ on, seed, trees = 0, className, children }) {
  return (
    <div className={cn("land relative px-3 pb-8 pt-0.5", `land-${on}`, on >= 2 && "dark", className)}>
      <Ridge on={on} seed={seed} width={420} height={26} trees={trees} treeHeight={20} />
      {children}
    </div>
  );
}

/** The bar for someone who gets around by the mountain: it, the paper map, adding, search and Settings. */
function MountainTabs({ onAdd, addLabel, onAddNote, onSearch }) {
  const { pathname, search } = useLocation();
  const there = pathname === MOUNTAIN;
  return (
    <nav aria-label="Main" className="dark fixed inset-x-0 bottom-0 z-40 border-t border-[var(--edge-5)] bg-[var(--hill-5)] px-2 pb-5 pt-2 sm:hidden">
      {!there && <Climber />}
      <div data-testid="phone-tabs" className="grid grid-cols-5 items-center">
        <Link to={there ? MOUNTAIN : `${MOUNTAIN}?at=${encodeURIComponent(placeOf(pathname, search))}`} aria-current={there ? "page" : undefined} className={cn(tab, there ? tabOn : tabOff)}>
          <MountainSnow className="h-5 w-5" /><span>Mountain</span>
        </Link>
        <button type="button" onClick={unfoldMap} aria-label="Unfold the map" className={cn(tab, tabOff)}><MapIcon className="h-5 w-5" /><span>Map</span></button>
        <AddButton onAdd={onAdd} addLabel={addLabel} onAddNote={onAddNote} />
        <button type="button" onClick={onSearch} aria-label="Search everything" className={cn(tab, tabOff)}><Search className="h-5 w-5" /><span>Search</span></button>
        <Link to="/Settings" onClick={() => window.dispatchEvent(new Event("settingsNavClicked"))} aria-current={pathname === "/Settings" ? "page" : undefined} className={cn(tab, pathname === "/Settings" ? tabOn : tabOff)}><Settings className="h-5 w-5" /><span>Settings</span></Link>
      </div>
    </nav>
  );
}

export default function PhoneTabs(props) {
  return props.mountain ? <MountainTabs {...props} /> : <PlaceTabs {...props} />;
}

function PlaceTabs({ items, counts, tagsTo = "/Active", showTags = true, onAdd, addLabel, onAddNote, onSearch }) {
  const { pathname, search } = useLocation();
  const tag = useTagFilter();
  const [moreOpen, setMoreOpen] = useState(false);
  const news = useUnreadNews();

  // Going anywhere closes More, and so does Back.
  useEffect(() => { setMoreOpen(false); }, [pathname, search]);
  useBackCloses(moreOpen, () => setMoreOpen(false));
  // Pressing the place you're already in goes to the top of its page, and
  // at the top already, to its search. `wait` lets a sheet over it close.
  const pressPlace = (item, on, wait = 0) => (e) => {
    // From an open note, Notes is the way back to the list.
    if (!on || (item.path === "/Notes" && new URLSearchParams(search).has("note"))) return;
    const atTop = window.scrollY < 4;
    toTop(e);
    if (!atTop) return;
    const find = () => emitShortcut(SHORTCUT_EVENTS.search);
    if (wait) setTimeout(find, wait);
    else find();
  };

  const current = navRouteFor(pathname);
  const tabs = items.slice(0, TABS);
  // With places turned off there can be fewer than three tabs; empty
  // cells keep + in the middle and More at the end.
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);
  const gap = (n) => Array.from({ length: n }, (_, i) => <span key={`gap-${i}`} aria-hidden />);
  const others = items.slice(TABS);
  const onTaskPage = TASK_VIEWS.some((view) => view.path === pathname);
  const inMore = !tabs.some((item) => item.path === current);
  // In a place that lives under More, the button says which.
  const here = others.find((item) => item.path === current);
  const MoreIcon = here?.icon || Ellipsis;

  const renderTab = (item) => {
    const active = current === item.path;
    return (
      <Link
        key={item.path}
        to={item.to}
        onClick={pressPlace(item, active && !tag)}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cn(tab, active ? tabOn : tabOff)}
      >
        <item.icon className="h-5 w-5" />
        <span className="max-w-full truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Main"
      // The ground: the darkest, nearest hill, whatever the theme.
      className="dark fixed inset-x-0 bottom-0 z-40 border-t border-[var(--edge-5)] bg-[var(--hill-5)] px-2 pb-5 pt-2 sm:hidden"
    >
      <Climber />
      <div data-testid="phone-tabs" className="grid grid-cols-5 items-center">
        {left.map(renderTab)}
        {gap(2 - left.length)}
        <AddButton onAdd={onAdd} addLabel={addLabel} onAddNote={onAddNote} />
        {right.map(renderTab)}
        {gap(1 - right.length)}
        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`${here ? `${here.label}, and more` : "More"}${news ? ", there's news" : ""}`} className={cn(tab, "relative", inMore || moreOpen ? tabOn : tabOff)}>
              <MoreIcon className="h-5 w-5" />
              <span className="max-w-full truncate">{here?.label || "More"}</span>
              {news && <span aria-hidden="true" data-testid="news-dot" className="absolute right-[calc(50%-1rem)] top-1 h-2 w-2 rounded-full bg-sun-400" />}
            </button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="end"
            sideOffset={12}
            collisionPadding={8}
            className="flex max-h-[min(78dvh,var(--radix-popover-content-available-height))] w-[calc(100vw-1rem)] max-w-[26rem] flex-col overflow-y-auto overflow-x-hidden rounded-[1.75rem] border-0 p-0"
          >
            <div className="on-sky relative shrink-0 px-4 pb-14 pt-3" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 60%, var(--sky-low))" }}>
              <Stars />
              <Journey size={30} top={62} bottom={74} from={60} to={88} glow={0.7} />
              <Birds style={{ left: "30%", bottom: "14%" }} />
              <button
                type="button"
                // Once this has closed and given the focus back.
                onClick={() => { setMoreOpen(false); setTimeout(onSearch, 50); }}
                className="relative flex h-11 w-full items-center gap-3 border-b-2 border-ink-900 px-1 text-left text-[17px] text-ink-800 dark:border-ink-200 dark:text-ink-200"
              >
                <Search className="h-[18px] w-[18px]" />
                Search everything
              </button>
            </div>
            {others.length > 0 && (
              <MoreHill on={1} seed={8}>
                {others.map((item) => {
                  const on = current === item.path && !tag;
                  return (
                    <Link
                      key={item.path}
                      to={item.to}
                      // As with a tab: the place you're already in goes to its top.
                      onClick={(e) => { if (on) setMoreOpen(false); pressPlace(item, on, 50)(e); }}
                      aria-label={item.label}
                      className={cn(moreRow, on && moreOn)}
                    >
                      <item.icon className="h-5 w-5 opacity-80" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {counts.byPath[item.path] > 0 && <span className={moreCount}>{counts.byPath[item.path]}</span>}
                    </Link>
                  );
                })}
              </MoreHill>
            )}
            {showTags && (
              <MoreHill on={3} seed={22} trees={7}>
                <p className="px-3 pb-0.5 text-[15px] font-medium text-ink-200">Tags</p>
                {counts.tags.length === 0 && <p className="px-3 py-1 text-[15px] leading-5 text-ink-200">Type # in a task's title to make your first tag</p>}
                <div className="grid grid-cols-2 gap-x-2">
                  {orderTags(counts.tags).slice(0, TAGS_SHOWN).map(({ tag: name, count }) => (
                    <Link
                      key={name}
                      to={taskPagePath(tagsTo, name)}
                      aria-label={`Tag ${name}`}
                      className={cn(moreRow, onTaskPage && tag === name && moreOn)}
                    >
                      <span className="min-w-0 flex-1 truncate">{name}</span>
                      {count > 0 && <span className={moreCount}>{count}</span>}
                    </Link>
                  ))}
                </div>
              </MoreHill>
            )}
            <MoreHill on={5} seed={13} className="pb-3">
              <button type="button" onClick={() => { setMoreOpen(false); unfoldMap(); }} className={cn(moreRow, "w-full text-left")}>
                <MapIcon className="h-5 w-5 opacity-80" />
                Unfold the map
              </button>
              <Link to="/RecentlyDeleted" className={cn(moreRow, pathname === "/RecentlyDeleted" && moreOn)}>
                <Trash2 className="h-5 w-5 opacity-80" />
                Recently deleted
              </Link>
              <Link
                to="/Settings"
                onClick={() => window.dispatchEvent(new Event("settingsNavClicked"))}
                className={cn(moreRow, pathname === "/Settings" && moreOn)}
              >
                <Settings className="h-5 w-5 opacity-80" />
                Settings
              </Link>
              {news && (
                <Link to={settingsPath("whats-new")} className={moreRow}>
                  <Gift className="h-5 w-5 opacity-80" />
                  What's new
                  <span aria-hidden="true" className="ml-auto h-2 w-2 rounded-full bg-sun-500" />
                </Link>
              )}
              <Link to={settingsPath("appearance", { part: "places" })} className={moreRow}>
                <LayoutGrid className="h-5 w-5 opacity-80" />
                Change what's on this bar
              </Link>
            </MoreHill>
          </PopoverContent>
        </Popover>
      </div>
    </nav>
  );
}
