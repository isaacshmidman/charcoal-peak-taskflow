// @ts-nocheck
/**
 * @file The phone's navigation: a bar along the bottom with a word under
 * every icon. The first three places in the person's order get a tab,
 * adding sits in the middle under the thumb, and More holds the rest:
 * search, the other places, tags, Recently deleted and Settings, as a
 * small landscape standing on the bar.
 *
 * The bar is 73px tall (8 + 44 + 20 + the hairline). Pages that fill the
 * screen exactly (the board, Notes, the calendar) subtract that number,
 * so change them together.
 */
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Ellipsis, Map as MapIcon, MountainSnow, Plus, Search, Settings, Trash2, Wind } from "lucide-react";
import { Birds, Journey, Ridge, Stars } from "@/components/sky/Scene";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MOUNTAIN, navRouteFor, TASK_VIEWS } from "@/lib/navigation";
import { placeOf } from "@/lib/climb/map";
import { taskPagePath, useTagFilter } from "@/hooks/useTagFilter";
import { trainingShown } from "@/lib/climb/shown";
import { TRAINING_PATH } from "@/lib/world/parts";
import { unfoldMap } from "@/lib/climb/unfold";
import { TabRidge } from "@/components/climb/MiniClimb";
import { cn } from "@/lib/utils";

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
function MountainTabs({ onAdd, addLabel, onSearch }) {
  const { pathname, search } = useLocation();
  const there = pathname === MOUNTAIN;
  return (
    <nav aria-label="Main" className="dark fixed inset-x-0 bottom-0 z-40 border-t border-[var(--edge-5)] bg-[var(--hill-5)] px-2 pb-5 pt-2 sm:hidden">
      {!there && <TabRidge />}
      <div data-testid="phone-tabs" className="grid grid-cols-5 items-center">
        <Link to={there ? MOUNTAIN : `${MOUNTAIN}?at=${encodeURIComponent(placeOf(pathname, search))}`} aria-current={there ? "page" : undefined} className={cn(tab, there ? tabOn : tabOff)}>
          <MountainSnow className="h-5 w-5" /><span>Mountain</span>
        </Link>
        <button type="button" onClick={unfoldMap} aria-label="Unfold the map" className={cn(tab, tabOff)}><MapIcon className="h-5 w-5" /><span>Map</span></button>
        <button type="button" onClick={onAdd} aria-label={addLabel} className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--phone-add)] text-[var(--phone-add-text)] touch-manipulation transition-transform active:scale-95"><Plus className="h-5 w-5" /></button>
        <button type="button" onClick={onSearch} aria-label="Search everything" className={cn(tab, tabOff)}><Search className="h-5 w-5" /><span>Search</span></button>
        <Link to="/Settings" onClick={() => window.dispatchEvent(new Event("settingsNavClicked"))} aria-current={pathname === "/Settings" ? "page" : undefined} className={cn(tab, pathname === "/Settings" ? tabOn : tabOff)}><Settings className="h-5 w-5" /><span>Settings</span></Link>
      </div>
    </nav>
  );
}

export default function PhoneTabs(props) {
  return props.mountain ? <MountainTabs {...props} /> : <PlaceTabs {...props} />;
}

function PlaceTabs({ items, counts, tagsTo = "/Active", showTags = true, onAdd, addLabel, onSearch }) {
  const { pathname, search } = useLocation();
  const tag = useTagFilter();
  const [moreOpen, setMoreOpen] = useState(false);

  // Going anywhere closes More.
  useEffect(() => { setMoreOpen(false); }, [pathname, search]);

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

  const renderTab = (item) => {
    const active = current === item.path;
    return (
      <Link
        key={item.path}
        to={item.to}
        onClick={() => window.dispatchEvent(new Event(`navClicked:${item.path}`))}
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
      <TabRidge />
      <div data-testid="phone-tabs" className="grid grid-cols-5 items-center">
        {left.map(renderTab)}
        {gap(2 - left.length)}
        <button
          type="button"
          onClick={onAdd}
          aria-label={addLabel}
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[var(--phone-add)] text-[var(--phone-add-text)] touch-manipulation transition-transform active:scale-95"
        >
          <Plus className="h-5 w-5" />
        </button>
        {right.map(renderTab)}
        {gap(1 - right.length)}
        <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild>
            <button type="button" aria-label="More" className={cn(tab, inMore || moreOpen ? tabOn : tabOff)}>
              <Ellipsis className="h-5 w-5" />
              <span>More</span>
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
                      // As with a tab: the place you're already in goes back to its top level.
                      onClick={() => window.dispatchEvent(new Event(`navClicked:${item.path}`))}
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
            {showTags && counts.tags.length > 0 && (
              <MoreHill on={3} seed={22} trees={7}>
                <p className="px-3 pb-0.5 text-[15px] font-medium text-ink-200">Tags</p>
                <div className="grid grid-cols-2 gap-x-2">
                  {counts.tags.slice(0, TAGS_SHOWN).map(({ tag: name, count }) => (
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
              {trainingShown() && (
                <Link to={TRAINING_PATH} className={moreRow}>
                  <Wind className="h-5 w-5 opacity-80" />
                  Training
                </Link>
              )}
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
            </MoreHill>
          </PopoverContent>
        </Popover>
      </div>
    </nav>
  );
}
