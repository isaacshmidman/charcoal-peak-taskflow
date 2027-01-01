// @ts-nocheck
/**
 * @file The frame every signed-in page sits in: the landscape behind it
 * (sky/Scenery.jsx), the navigation along the top (nav/TopNav.jsx) or on
 * a phone along the bottom (nav/PhoneTabs.jsx), and the page.
 *
 * On a wide screen a page to read or type on is a sheet of paper to the
 * right of the picture; Today is land beside its day; Home, the board, the
 * finished tasks, what was deleted and the calendar are all picture, and
 * Notes is a book lying open on it.
 * A page begins with its own header (PageHeader.jsx), which stays put
 * while the page scrolls.
 */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { openDay } from "@/hooks/useSky";
import { useOfflineData } from "@/hooks/useOfflineData";
import { useCampSeen } from "@/hooks/useCampSeen";
import { useAttachmentQueue } from "@/hooks/useAttachmentQueue";
import { useIgnoreStrayDrops } from "@/hooks/useIgnoreStrayDrops";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";
import DeleteToast from "@/components/tasks/DeleteToast";
import ErrorBoundary from "@/components/ErrorBoundary";
import { PagePlaceholder } from "@/components/ui/placeholders";
import ShortcutsHelp from "@/components/ShortcutsHelp";
import CommandPalette from "@/components/CommandPalette";
import TopNav from "@/components/nav/TopNav";
import PhoneTabs from "@/components/nav/PhoneTabs";
import Scenery from "@/components/sky/Scenery";
import OfflineStatus from "@/components/nav/OfflineStatus";
import { useNavCounts, useNavItems } from "@/components/nav/useNav";
import Air from "@/components/company/Air";
import { ClimbProvider } from "@/components/climb/ClimbContext";
import { partOf } from "@/lib/world/parts";
import { onAskDog } from "@/lib/climb/fetch";
import { onUnfoldMap } from "@/lib/climb/unfold";
import { emitShortcut, SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { lazyPage } from "@/lib/lazy-page";
import { searchEverything } from "@/lib/search-everything";
import { newLabel, newNote, newTask } from "@/lib/new-thing";
import { useLaunchRequest } from "@/lib/launch";
import { pageName } from "@/lib/page-name";
import { useBackCloses } from "@/hooks/useBackCloses";
import { useScrollMemory } from "@/hooks/useScrollMemory";
import { useTagFilter } from "@/hooks/useTagFilter";
import { noteTagOpened } from "@/lib/tag-order";
import { rememberTasksView, TASK_VIEWS } from "@/lib/navigation";
import { markNewsSeen } from "@/lib/whats-new";
import GoneLink from "@/components/GoneLink";
import GoStrip from "@/components/nav/GoStrip";
import { travel, wayFrom } from "@/lib/travel";

const Fetch = lazy(() => import("@/components/company/Fetch"));
const TrailMap = lazy(() => import("@/components/map/TrailMap"));
// Like a page: fetched again once, in place, if an update took its code away.
const TaskWindow = lazyPage(() => import("@/components/tasks/TaskWindow"));

/** Pages that are all picture. The rest are paper with the picture beside them. */
const WHOLE = new Set(["/Home", "/Groupings", "/Completed", "/Calendar", "/RecentlyDeleted"]);
/** Pages that stand on hills, with a picture of their own beside them. */
const LAND = new Set(["/Today"]);

/**
 * How wide what is on a page may grow. Pages you look across take the
 * whole width; the rest are a column a line of text can be read across.
 */
const PAGE_WIDTH = {
  "/Calendar": "max-w-[110rem]",
  "/Groupings": "max-w-none",
  "/Notes": "max-w-none",
  "/Home": "max-w-none",
  "/Today": "max-w-none",
  "/Completed": "max-w-none",
  "/RecentlyDeleted": "max-w-none",
};

export default function Layout() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  // A place opens at its top; going back comes to where it was left.
  useScrollMemory();
  useCampSeen(pathname, search);
  // What's new has been looked at, however it was come to.
  useEffect(() => {
    if (pathname === "/Settings" && new URLSearchParams(search).get("section") === "whats-new") markNewsSeen();
  }, [pathname, search]);
  // And the land slides past on the way there (lib/travel.js).
  const cameFrom = useRef(null);
  useLayoutEffect(() => {
    travel(wayFrom(cameFrom.current, pathname));
    cameFrom.current = pathname;
  }, [pathname]);
  const { items, defaultNav, tagsTo, showTags, way } = useNavItems();
  // "Tasks" leads back to the list or the board, whichever this was. After
  // useNavItems, so the links hear of it on the first page too.
  useEffect(() => rememberTasksView(pathname), [pathname]);
  const mountain = way === "mountain";
  const counts = useNavCounts();
  const online = useOnlineStatus();
  useOfflineData();
  useAttachmentQueue();
  useIgnoreStrayDrops();
  useLaunchRequest();
  // The first page of the day opens on the sunrise.
  useLayoutEffect(openDay, []);
  // How many times the dog has been sent for something to do; 0 when it is at home.
  const [asked, setAsked] = useState(0);
  useEffect(() => onAskDog(() => setAsked((n) => n + 1)), []);
  // The map lies over whatever page it was unfolded on.
  const [map, setMap] = useState(false);
  useEffect(() => onUnfoldMap(() => setMap(true)), []);
  const foldMap = useCallback(() => setMap(false), []);
  useBackCloses(map, foldMap);
  const { helpOpen, setHelpOpen, paletteOpen, setPaletteOpen, goStrip } = useGlobalShortcuts();

  // "New task" (or note), at the top of the screen or in the phone's tab bar.
  const add = () => {
    if (pathname === "/Notes") emitShortcut(SHORTCUT_EVENTS.newTask);
    else newTask(pathname);
  };
  const addNote = () => newNote(navigate, pathname);
  // "Search" on the lost-in-the-fog page arrives here asking for the search.
  const { state } = useLocation();
  useEffect(() => {
    if (!state?.search) return;
    searchEverything("");
    navigate(`${pathname}${search}`, { replace: true, state: null });
  }, [state, pathname, search, navigate]);

  // The tab says where you are. While the climb's clock runs it sets its
  // own title (components/world/parts/Climbing.jsx), which is left alone.
  const name = pageName(pathname, search);
  useEffect(() => {
    if (/^(\d+:\d\d|Time) · /.test(document.title) && pathname === "/Mountain") return;
    document.title = name ? `${name} · Zephyrly` : "Zephyrly";
  }, [name, pathname]);
  // And a change of page is said, without moving the caret.
  const [arrived, setArrived] = useState("");
  const firstName = useRef(name);
  useEffect(() => {
    if (name === firstName.current) return;
    firstName.current = null;
    setArrived(name);
  }, [name]);
  const main = useRef(null);
  // The tags opened most come first in the menus.
  const tag = useTagFilter();
  useEffect(() => { if (tag && TASK_VIEWS.some((view) => view.path === pathname)) noteTagOpened(tag); }, [tag, pathname]);

  const whole = WHOLE.has(pathname);
  // The mountain is a world of its own: the page draws the whole window.
  const climb = pathname === "/Mountain";
  // While one thing is being climbed there is nothing else, the navigation included.
  const part = climb ? partOf(new URLSearchParams(search)).part : "";
  const alone = part === "climb";
  const frame = climb ? "climb" : whole ? "whole" : LAND.has(pathname) ? "land" : pathname === "/Notes" ? "book" : "paper";
  const addLabel = newLabel(pathname);

  return (
    <ClimbProvider>
    <div className="min-h-screen" data-frame={frame} data-page={pathname.slice(1)}>
      <a
        href="#page"
        className="sr-only z-[60] rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        onClick={(e) => { e.preventDefault(); main.current?.focus(); }}
      >
        Skip to the page
      </a>
      <p className="sr-only" aria-live="polite" data-testid="page-announcer">{arrived}</p>
      {!climb && <Scenery whole={whole || frame === "book"} bare={pathname === "/Home"} book={frame === "book"} />}
      {!alone && <TopNav
        mountain={mountain}
        items={items}
        counts={counts}
        defaultNav={defaultNav}
        tagsTo={tagsTo}
        showTags={showTags}
        onSearch={() => setPaletteOpen(true)}
        onAdd={add}
        addLabel={addLabel}
        onHelp={() => setHelpOpen(true)}
        online={online}
        paper={frame === "paper"}
        clear={climb}
        // At camp it is always night.
        night={part === "camp"}
      />}
      {!alone && <PhoneTabs mountain={mountain} items={items} counts={counts} tagsTo={tagsTo} showTags={showTags} onAdd={add} addLabel={addLabel} onAddNote={addNote} onSearch={() => setPaletteOpen(true)} />}
      {!online && (
        <OfflineStatus
          side="top"
          className="fixed bottom-[85px] left-3 z-40 h-10 w-10 justify-center rounded-full border border-border-hairline bg-surface-card shadow-pop [.toast-up_&]:bottom-[9.75rem] sm:hidden"
        />
      )}

      <main
        id="page"
        ref={main}
        tabIndex={-1}
        className={cn(
          "relative min-w-0 pt-[var(--header-height)] outline-none",
          frame === "land" && "sky lg:ml-[var(--picture)]",
          frame !== "paper" ? "flex min-h-screen flex-col" : "min-h-screen bg-surface-page pb-36 sm:pb-12 lg:ml-[var(--picture)]",
        )}
      >
        <div className={cn("mx-auto w-full px-[var(--gutter)]", frame !== "paper" && "flex flex-1 flex-col", PAGE_WIDTH[pathname] || "max-w-4xl lg:mx-0 lg:max-w-[64rem]")}>
          {/* A page that breaks shows a way out, with the navigation still
              there; a page whose code is still arriving shows its outline. */}
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<PagePlaceholder frame={frame} />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* The climb has weather of its own. */}
      {!climb && <Air beside={frame === "paper"} />}

      <AnimatePresence>
        {asked > 0 && !alone && <Suspense key="fetch" fallback={null}><Fetch asked={asked} onDone={() => setAsked(0)} /></Suspense>}
      </AnimatePresence>
      {map && <Suspense fallback={null}><TrailMap onClose={foldMap} /></Suspense>}
      <DeleteToast />
      <ErrorBoundary quiet resetKey={pathname}><GoneLink /></ErrorBoundary>
      <ErrorBoundary quiet resetKey={pathname}>
        <Suspense fallback={null}><TaskWindow /></Suspense>
      </ErrorBoundary>
      {goStrip && <GoStrip />}
      <ShortcutsHelp open={helpOpen} onOpenChange={setHelpOpen} />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
    </ClimbProvider>
  );
}
