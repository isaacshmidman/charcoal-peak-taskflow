// @ts-nocheck
/**
 * @file Settings: a search for any single setting (SettingsSearch), two
 * quick switches, and a list of sections (SECTIONS). On a wide screen the
 * search stands over the list, on whichever page of Settings you are.
 *
 * On a phone and a tablet the page is the list, a hill to a group;
 * choosing a section sets `activeSection` and the section takes the
 * page's place, and its back arrow clears it and puts the scroll back.
 * On a wide screen the same list is on the hills beside the page and
 * stays there, with the open section marked; a section then has no back
 * arrow, since the list is in sight.
 *
 * Each section has an address of its own, `?section=<id>`
 * (lib/settings-sections.js), so reload, Back and bookmarks work. Opening
 * one is a step in the history; a section reached from a link gets the list
 * put behind it first, so Back goes to the list of settings, then out.
 * Older links (#calendar-integrations, #notifications, #plus, ?plus=) still
 * open their section. `&part=<id>` lights one setting on the page.
 *
 * Recently deleted is a page of its own, all picture: its row goes there,
 * and coming back finds the list where it was left.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Calendar,
  CheckSquare,
  Download,
  FolderOpen,
  Gift,
  LogOut,
  Palette,
  Plug,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import PageHeader from "@/components/PageHeader";
import Picture from "@/components/sky/Picture";
import Company from "@/components/company/Company";
import { Journey, Ridge } from "@/components/sky/Scene";
import { useWide } from "@/hooks/useWide";
import { cn } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import IntegrationsPanel from "@/components/settings/IntegrationsPanel";
import NotificationsPanel from "@/components/settings/NotificationsPanel";
import AdvancedNotificationSettings from "@/components/settings/AdvancedNotificationSettings";
import StorageSection from "@/components/settings/StorageSection";
import FilesSection from "@/components/settings/FilesSection";
import ExportSection from "@/components/settings/ExportSection";
import ConnectedAppsSection from "@/components/settings/ConnectedAppsSection";
import SessionsSection from "@/components/settings/SessionsSection";
import ServerSection from "@/components/settings/ServerSection";
import PlusSection from "@/components/settings/PlusSection";
import { useBilling } from "@/hooks/useBilling";
import DefaultsSection from "@/components/settings/DefaultsSection";
import PrioritiesSection from "@/components/settings/PrioritiesSection";
import TagsSection from "@/components/settings/TagsSection";
import CalendarOrderSection from "@/components/settings/CalendarOrderSection";
import ThemeCards from "@/components/settings/ThemeCards";
import QuickThemeToggle from "@/components/settings/QuickThemeToggle";
import QuickNotificationsToggle from "@/components/settings/QuickNotificationsToggle";
import InstallRow from "@/components/settings/InstallRow";
import WhatsNewSection from "@/components/settings/WhatsNewSection";
import SettingsSearch, { useLitSetting } from "@/components/settings/SettingsSearch";
import { usePageSearch } from "@/hooks/usePageSearch";
import { unsentWords } from "@/lib/forget-device";
import { SettingsLink, SettingsSection } from "@/components/settings/parts";
import { SETTINGS_ITEMS, SETTINGS_SECTIONS, settingsPath } from "@/lib/settings-sections";

// ── Tiny inline UI primitives used only inside this file ─────────

/** How wide a settings page is: a comfortable line, at the paper's left on a wide screen. */
const column = "mx-auto max-w-xl lg:mx-0 lg:max-w-2xl";

/** Sub-page chrome: back-arrow + title, then children. */
function SubPage({ title, onBack, backLabel = "Back to Settings", children }) {
  return (
    <div>
      <PageHeader title={title} back={onBack} backLabel={backLabel} />
      <div className={cn(column, "space-y-9 pt-5 lg:pt-3")}>
        {children}
      </div>
    </div>
  );
}

/** A labelled group of rows that lead to other pages, on one surface. */
function SettingsGroup({ label, children }) {
  return (
    <SettingsSection label={label}>
      <div className="ds-list">{children}</div>
    </SettingsSection>
  );
}

/** Every section of Settings, in its groups. */
const SECTIONS = [
  {
    label: "How it looks and works",
    links: [
      { id: "appearance", icon: Palette, label: "Appearance", subtitle: "Theme, how each page opens, order of places" },
      { id: "tasks", icon: CheckSquare, label: "Tasks and Notes", subtitle: "Shared priorities and tags" },
      { id: "notifications", icon: Bell, label: "Notifications", subtitle: "Reminders for tasks with due dates" },
    ],
  },
  {
    label: "Connections",
    links: [
      { id: "calendars", icon: Calendar, label: "Calendars", subtitle: "Connected calendars and their order" },
      { id: "connected", icon: Plug, label: "Connected apps", subtitle: "AI apps that can read or change your tasks" },
    ],
  },
  {
    label: "Your data",
    links: [
      { id: "files", icon: FolderOpen, label: "Files", subtitle: "Search attachments and check storage" },
      { id: "export", icon: Download, label: "Export & restore", subtitle: "A copy of everything" },
      { id: "recentlyDeleted", path: "/RecentlyDeleted", icon: Trash2, label: "Recently deleted", subtitle: "Bring back or clear what you've deleted" },
    ],
  },
  {
    label: "Account",
    links: [
      { id: "plus", icon: Sparkles, label: "Zephyrly Plus", subtitle: "Calendar sync, AI apps and more room, once", plusSubtitle: "You have Plus" },
      { id: "devices", icon: ShieldCheck, label: "Signed-in devices", subtitle: "Where your account is signed in" },
      { id: "whats-new", icon: Gift, label: "What's new", subtitle: "What has changed lately" },
    ],
  },
];

/** The addresses that open a section. "advancedNotifications" is a page inside Notifications. */
const SECTION_IDS = new Set([...SETTINGS_SECTIONS.map((section) => section.id), "advancedNotifications"]);

/** Older links into Settings, and the section each meant. */
function olderLink({ hash, search, state }) {
  const target = state?.scrollTo;
  const name = (hash || "").replace(/^#/, "");
  if (target === "bottom" || target === "integrations" || name === "calendar-integrations" || name === "integrations") return "calendars";
  if (target === "notifications" || name === "notifications") return "notifications";
  // Upgrade prompts, and coming back from Stripe.
  if (name === "plus" || new URLSearchParams(search).has("plus")) return "plus";
  return null;
}

/** The sections as hills beside the page, each group a nearer one. Wide screens only. */
function SectionHills({ active, isPlus, onOpen, search, searching }) {
  const open = active === "advancedNotifications" ? "notifications" : active;
  return (
    <Picture className="!flex flex-col">
      {/* Over the list and always in sight; what it finds takes the list's place. */}
      <div className={cn("shrink-0 px-[var(--gutter)] pb-2 pt-3", searching && "min-h-0 shrink overflow-y-auto")}>{search}</div>
      {!searching && <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:none]">
      <nav aria-label="Settings sections" className="flex min-h-full flex-col justify-end pt-5">
        {SECTIONS.map(({ label, links }, i) => (
          <div key={label} className={cn("land relative pb-6 pt-0.5", `land-${i + 1}`, i > 0 && "dark", i === SECTIONS.length - 1 && "pb-2")}>
            <Ridge on={i + 1} seed={[8, 22, 5, 13][i]} height={26} width={560} trees={[0, 6, 0, 9][i]} treeHeight={22} />
            {i === 0 && <Company doing="sign" on={1} seed={8} height={26} width={560} spot={0.62} size={0.76} />}
            <h2 className="px-[var(--gutter)] pb-0.5 text-xs font-medium text-ink-500 dark:text-ink-300">{label}</h2>
            {links.map(({ id, icon: Icon, label: name, subtitle, plusSubtitle }) => (
              <button
                key={id}
                type="button"
                onClick={() => onOpen(id)}
                aria-current={open === id ? "page" : undefined}
                className={cn(
                  "mx-[calc(var(--gutter)-0.75rem)] flex w-[calc(100%-2*var(--gutter)+1.5rem)] items-center gap-3 rounded-2xl px-3 py-0.5 text-left transition-colors",
                  open === id ? "bg-chosen text-chosen-foreground" : "hover:bg-ink-900/[0.07] dark:hover:bg-white/10",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0 opacity-80" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium leading-5">{name}</span>
                  <span className={cn("block truncate text-[13px] leading-[1.35]", open === id ? "opacity-75" : "text-ink-500 dark:text-ink-300")}>{(isPlus && plusSubtitle) || subtitle}</span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </nav>
      </div>}
    </Picture>
  );
}

/** Log out is a row like the others, not a red button in the header: it is the last thing here, and it asks first. */
function LogOutRow({ onLogOut }) {
  // Changes not yet sent, in words: logging out would lose them.
  const [unsent, setUnsent] = useState("");
  return (
    <AlertDialog onOpenChange={(open) => { if (open) unsentWords().then(setUnsent); }}>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-3 bg-surface-card px-4 py-3 text-left transition-colors hover:bg-ink-50 dark:hover:bg-night-raised"
        >
          <LogOut className="w-5 h-5 shrink-0 text-ink-500 dark:text-ink-400" />
          <span className="flex-1 text-sm font-medium text-ink-900 dark:text-ink-100">Log out</span>
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Log out of Zephyrly?</AlertDialogTitle>
          <AlertDialogDescription className={unsent ? "text-red-700 dark:text-red-300" : undefined}>
            {unsent
              ? `${unsent} made here ${unsent.startsWith("1 ") ? "hasn't" : "haven't"} been sent yet. Logging out now would lose ${unsent.startsWith("1 ") ? "it" : "them"}.`
              : "Your tasks and notes stay in your account."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => onLogOut()}>{unsent ? "Log out anyway" : "Log out"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function LegalLinks({ className }) {
  const { appPublicSettings } = useAuth();
  const email = appPublicSettings?.support_email;
  const link = "underline underline-offset-2 hover:text-ink-700 dark:hover:text-ink-200";
  return (
    <p className={cn("text-xs text-ink-500 dark:text-ink-400", className)} data-testid="settings-legal-links">
      <Link to="/terms" className={link}>Terms</Link>
      {" · "}
      <Link to="/privacy" className={link}>Privacy</Link>
      {email && (
        <>
          {" · "}
          <a href={`mailto:${email}`} className={link}>Help</a>
        </>
      )}
    </p>
  );
}

/** A group of sections as a hill, on a phone and a tablet. */
function Hill({ label, on, seed, trees = 0, last = false, children }) {
  return (
    <section aria-label={label} className={cn("land relative", `land-${on}`, on >= 2 && "dark", last ? "flex-1 pb-32" : "pb-12")}>
      <Ridge on={on} seed={seed} height={34} width={560} trees={trees} treeHeight={22} />
      <div className="mx-auto max-w-xl px-1.5">
        {label && <h2 className="px-4 pb-1 pt-1 text-lg font-semibold tracking-[-0.02em]">{label}</h2>}
        {children}
      </div>
    </section>
  );
}

// ── Page ────────────────────────────────────────────────────────

export default function Settings() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { isPlus } = useBilling();
  const wide = useWide();

  const params = new URLSearchParams(location.search);
  const asked = params.get("section");
  const activeSection = asked && SECTION_IDS.has(asked) ? asked : olderLink(location);
  /** How many history entries lie between this one and the list of settings. */
  const depth = location.state?.depth || 0;

  // A section reached from a link: put the list behind it, for Back.
  useEffect(() => {
    if (!asked || !SECTION_IDS.has(asked) || depth) return;
    navigate("/Settings", { replace: true });
    navigate(`${location.pathname}${location.search}${location.hash}`, { state: { depth: 1 } });
  }, [asked, depth, location.pathname, location.search, location.hash, navigate]);

  // A section opens at its top, or at the part asked for; the list comes back where it was left.
  const part = params.get("part");
  // `litAt` is the big search asking again for what is already showing.
  useLitSetting(part, SETTINGS_ITEMS.find((item) => item.part === part)?.fallback, `${activeSection} ${location.state?.litAt || ""}`);
  const [words, setWords] = usePageSearch();
  useLayoutEffect(() => {
    if (activeSection === null) {
      window.scrollTo({ top: location.state?.listAt || 0, left: 0, behavior: "auto" });
      return undefined;
    }
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeSection, part]);

  // Where the list was, kept while a section covers it (Back returns there).
  const scrollPosRef = useRef(location.state?.listAt || 0);

  const openSection = (id) => {
    const path = SECTIONS.flatMap((group) => group.links).find((link) => link.id === id)?.path;
    if (activeSection === null) {
      scrollPosRef.current = window.scrollY;
      // Left on this visit's own entry, for the way back.
      navigate("/Settings", { replace: true, state: { listAt: scrollPosRef.current } });
      navigate(path || settingsPath(id), path ? undefined : { state: { depth: 1 } });
      return;
    }
    // From one section to another, Back still leads to the list.
    if (path) navigate(path);
    else navigate(settingsPath(id), { replace: true, state: location.state });
  };
  // A setting found by the search: its page, with it lit. On a wide screen the
  // words and what they found stay beside it; elsewhere Back returns to them.
  const openFound = ({ section, part: id }) => {
    if (section === "recentlyDeleted") { navigate("/RecentlyDeleted"); return; }
    const kept = wide && words ? { q: words } : {};
    const onList = activeSection === null;
    if (!section) {
      // One of the rows of the list's own page.
      navigate(`/Settings?${new URLSearchParams({ part: id, ...kept })}`, { replace: onList, state: onList ? location.state : undefined });
      return;
    }
    const path = settingsPath(section, { ...(id ? { part: id } : {}), ...kept });
    // From one section to another, Back still leads to the list.
    if (!onList) { navigate(path, { replace: true, state: location.state }); return; }
    scrollPosRef.current = window.scrollY;
    navigate(`/Settings${location.search}`, { replace: true, state: { listAt: scrollPosRef.current } });
    navigate(path, { state: { depth: 1 } });
  };
  const search = <SettingsSearch words={words} onWords={setWords} onChoose={openFound} />;
  const searching = Boolean(words.trim());
  const returnToMain = () => {
    if (depth) navigate(-depth);
    else navigate("/Settings", { replace: true, state: { listAt: scrollPosRef.current } });
  };
  const openAdvanced = () => navigate(settingsPath("advancedNotifications"), { state: { depth: depth + 1, fromNotifications: true } });
  const leaveAdvanced = () => {
    if (location.state?.fromNotifications) navigate(-1);
    else navigate(settingsPath("notifications"), { replace: true, state: location.state });
  };

  return (
    <>
      {renderSection()}
      {wide && <SectionHills active={activeSection} isPlus={isPlus} onOpen={openSection} search={search} searching={searching} />}
    </>
  );

  // ── The open section, or the page itself ───

  function renderSection() {
    // The arrow is for where the list of sections isn't in sight.
    const back = wide ? undefined : returnToMain;

    if (activeSection === "appearance") {
      return (
        <SubPage title="Appearance" onBack={back}>
          <DefaultsSection />
        </SubPage>
      );
    }

    if (activeSection === "tasks") {
      return (
        <SubPage title="Tasks and Notes" onBack={back}>
          <PrioritiesSection />
          <TagsSection />
        </SubPage>
      );
    }

    if (activeSection === "calendars") {
      return (
        <SubPage title="Calendars" onBack={back}>
          <IntegrationsPanel />
          <CalendarOrderSection />
        </SubPage>
      );
    }

    if (activeSection === "notifications") {
      return (
        <SubPage title="Notifications" onBack={back}>
          <NotificationsPanel onOpenAdvanced={openAdvanced} />
        </SubPage>
      );
    }

    if (activeSection === "advancedNotifications") {
      // Back-stack: Advanced → Notifications (not main).
      return (
        <SubPage title="Advanced notifications" onBack={leaveAdvanced} backLabel="Back to Notifications">
          <AdvancedNotificationSettings />
        </SubPage>
      );
    }

    if (activeSection === "files") {
      return (
        <SubPage title="Files" onBack={back}>
          <FilesSection />
          <StorageSection />
        </SubPage>
      );
    }

    if (activeSection === "connected") {
      return (
        <SubPage title="Connected apps" onBack={back}>
          <ConnectedAppsSection />
        </SubPage>
      );
    }

    if (activeSection === "plus") {
      return (
        <SubPage title="Zephyrly Plus" onBack={back}>
          <PlusSection />
        </SubPage>
      );
    }

    if (activeSection === "devices") {
      return (
        <SubPage title="Signed-in devices" onBack={back}>
          <SessionsSection />
        </SubPage>
      );
    }

    if (activeSection === "export") {
      return (
        <SubPage title="Export & restore" onBack={back}>
          <ExportSection />
        </SubPage>
      );
    }

    if (activeSection === "whats-new") {
      return (
        <SubPage title="What's new" onBack={back}>
          <WhatsNewSection />
        </SubPage>
      );
    }

    // The server's own health: for the person who runs it, nobody else.
    const server = user?.role === "admin" ? <SettingsSection label="Server"><ServerSection /></SettingsSection> : null;

    if (wide) {
      return (
        <div>
          <PageHeader title="Settings" sub={user?.email || "..."} />
          <div className={cn(column, "space-y-8 pt-3")}>
            {/* The two things changed most often, without opening a section. */}
            <SettingsSection label="Theme on this device"><ThemeCards /></SettingsSection>
            <div className="ds-list"><QuickNotificationsToggle /></div>
            <InstallRow className="ds-list" />
            {server}
            <SettingsGroup label="Account"><div id="set-logout"><LogOutRow onLogOut={logout} /></div></SettingsGroup>
          </div>
          <LegalLinks className={cn(column, "mt-6 px-1")} />
        </div>
      );
    }

    // On a phone and a tablet the page itself is the hills.
    return (
      <div>
        <PageHeader title="Settings" sub={user?.email || "..."} band={null} />
        <div className="relative -mx-[var(--gutter)] -mb-28 flex min-h-[calc(100dvh-10rem)] flex-col overflow-x-clip pt-28" style={{ background: "linear-gradient(var(--sky-top), var(--sky-mid) 6rem, var(--sky-low) 9rem)" }}>
          <Journey size={40} unit="px" top={26} bottom={64} glow={0.6} />
          <div className="relative z-10 mx-auto w-full max-w-xl px-[var(--gutter)] pb-8">{search}</div>
          {/* While searching, the land is only the ground under what was found. */}
          {searching && <Hill on={0} seed={31} last />}
          {!searching && <>
          <Hill on={0} seed={31}>
            <div className="ds-list">
              <QuickThemeToggle />
              <QuickNotificationsToggle />
              <InstallRow />
            </div>
          </Hill>
          {SECTIONS.map(({ label, links }, i) => (
            <Hill key={label} label={label} on={i + 1 + (i > 1 ? 1 : 0)} seed={[8, 22, 5, 13][i]} trees={[0, 8, 0, 9][i]} last={i === SECTIONS.length - 1}>
              {links.map((link) => (
                <SettingsLink key={link.id} icon={link.icon} label={link.label} subtitle={(isPlus && link.plusSubtitle) || link.subtitle} onClick={() => openSection(link.id)} />
              ))}
              {i === SECTIONS.length - 1 && (
                <>
                  <div id="set-logout"><LogOutRow onLogOut={logout} /></div>
                  {server && <div className="pt-6">{server}</div>}
                  <LegalLinks className="px-4 pt-6" />
                </>
              )}
            </Hill>
          ))}
          </>}
        </div>
      </div>
    );
  }
}
