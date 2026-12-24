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
import { Outlet, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { cn } from "@/lib/utils";
import { openDay } from "@/hooks/useSky";
import { useOfflineData } from "@/hooks/useOfflineData";
import { useAttachmentQueue } from "@/hooks/useAttachmentQueue";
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
import { onAskDog } from "@/lib/climb/fetch";
import { onUnfoldMap } from "@/lib/climb/unfold";
import { emitShortcut, SHORTCUT_EVENTS } from "@/lib/shortcuts";
import { isViewShown } from "@/lib/navigation";
import { travel, wayFrom } from "@/lib/travel";

const Fetch = lazy(() => import("@/components/company/Fetch"));
const TrailMap = lazy(() => import("@/components/map/TrailMap"));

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

/** Pages that open their own "new" form when asked (the others hand over to Today). */
const ADDS_HERE = new Set(["/Home", "/Today", "/Active", "/Groupings", "/Calendar", "/Notes", "/Climb", "/Expeditions", "/Mountain"]);

export default function Layout() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  // A place opens at its top. Going back leaves the browser to put it where it was.
  const how = useNavigationType();
  useLayoutEffect(() => {
    if (how !== "POP") window.scrollTo(0, 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  // And the land slides past on the way there (lib/travel.js).
  const cameFrom = useRef(null);
  useLayoutEffect(() => {
    travel(wayFrom(cameFrom.current, pathname));
    cameFrom.current = pathname;
  }, [pathname]);
  const { items, defaultNav, tagsTo, showTags, way } = useNavItems();
  const mountain = way === "mountain";
  const counts = useNavCounts();
  const online = useOnlineStatus();
  useOfflineData();
  useAttachmentQueue();
  // The first page of the day opens on the sunrise.
  useLayoutEffect(openDay, []);
  // How many times the dog has been sent for something to do; 0 when it is at home.
  const [asked, setAsked] = useState(0);
  useEffect(() => onAskDog(() => setAsked((n) => n + 1)), []);
  // The map lies over whatever page it was unfolded on.
  const [map, setMap] = useState(false);
  useEffect(() => onUnfoldMap(() => setMap(true)), []);
  const foldMap = useCallback(() => setMap(false), []);
  const { helpOpen, setHelpOpen, paletteOpen, setPaletteOpen } = useGlobalShortcuts();

  // New task, at the top of the screen or in the phone's tab bar. A page with a form of its own opens it; from
  // anywhere else (Settings, Completed) it goes to Today and opens there,
  // or to Home for someone who turned Today off and kept Home.
  const add = () => {
    if (ADDS_HERE.has(pathname)) emitShortcut(SHORTCUT_EVENTS.newTask);
    else navigate(!isViewShown("/Today") && isViewShown("/Home") ? "/Home" : "/Today", { state: { newTask: true } });
  };

  const whole = WHOLE.has(pathname);
  // The climb and the expeditions are a world of their own: the page draws the whole window.
  const climb = pathname === "/Climb" || pathname === "/Expeditions" || pathname === "/Mountain";
  // On the wall there is one task and nothing else, the navigation included.
  const part = climb ? new URLSearchParams(search).get("view") : "";
  const alone = part === "wall";
  const frame = climb ? "climb" : whole ? "whole" : LAND.has(pathname) ? "land" : pathname === "/Notes" ? "book" : "paper";
  const addLabel = pathname === "/Notes" ? "New note" : "New task";

  return (
    <ClimbProvider>
    <div className="min-h-screen" data-frame={frame} data-page={pathname.slice(1)}>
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
        online={online}
        paper={frame === "paper"}
        clear={climb}
        // At camp it is always night.
        night={part === "camp"}
      />}
      {!alone && <PhoneTabs mountain={mountain} items={items} counts={counts} tagsTo={tagsTo} showTags={showTags} onAdd={add} addLabel={addLabel} onSearch={() => setPaletteOpen(true)} />}
      {!online && (
        <OfflineStatus
          side="top"
          className="fixed bottom-[85px] left-3 z-40 h-10 w-10 justify-center rounded-full border border-border-hairline bg-surface-card shadow-pop sm:hidden"
        />
      )}

      <main
        className={cn(
          "relative min-w-0 pt-[var(--header-height)]",
          frame === "land" && "sky lg:ml-[var(--picture)]",
          frame !== "paper" ? "flex min-h-screen flex-col" : "min-h-screen bg-surface-page pb-28 sm:pb-12 lg:ml-[var(--picture)]",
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
      <ShortcutsHelp open={helpOpen} onOpenChange={setHelpOpen} />
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
    </ClimbProvider>
  );
}
