// @ts-nocheck
/**
 * @file Settings: two quick switches, and a list of sections (SECTIONS).
 *
 * On a phone and a tablet the page is the list, a hill to a group;
 * choosing a section sets `activeSection` and the section takes the
 * page's place, and its back arrow clears it and puts the scroll back.
 * On a wide screen the same list is on the hills beside the page and
 * stays there, with the open section marked.
 *
 * Sub-pages:
 *   - "appearance"            → DefaultsSection (theme, default view,
 *                                navigation order)
 *   - "tasks"                 → PrioritiesSection + TagsSection
 *   - "calendars"             → IntegrationsPanel + Default Calendar
 *                                View + Calendar order
 *   - "notifications"         → NotificationsPanel (Advanced still
 *                                opens from inside it as a sub-sub-page)
 *   - "advancedNotifications" → AdvancedNotificationSettings; back
 *                                arrow returns to "notifications" (not
 *                                main) so the back-stack feels natural
 *   - "export"                → ExportSection (download a ZIP of it all,
 *                                or restore one)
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
import { SettingsLink, SettingsSection } from "@/components/settings/parts";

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
      { id: "export", icon: Download, label: "Export & restore", subtitle: "Download everything as a .zip, or bring one back" },
      { id: "recentlyDeleted", path: "/RecentlyDeleted", icon: Trash2, label: "Recently deleted", subtitle: "Bring back or clear what you've deleted" },
    ],
  },
  {
    label: "Account",
    links: [
      { id: "plus", icon: Sparkles, label: "Zephyrly Plus", subtitle: "Calendar sync, AI apps and more room, once", plusSubtitle: "You have Plus" },
      { id: "devices", icon: ShieldCheck, label: "Signed-in devices", subtitle: "Where your account is signed in" },
    ],
  },
];

/** The sections as hills beside the page, each group a nearer one. Wide screens only. */
function SectionHills({ active, isPlus, onOpen }) {
  const open = active === "advancedNotifications" ? "notifications" : active;
  return (
    <Picture className="overflow-y-auto overflow-x-hidden [scrollbar-width:none]">
      <nav aria-label="Settings sections" className="flex min-h-full flex-col justify-end pt-10">
        {SECTIONS.map(({ label, links }, i) => (
          <div key={label} className={cn("land relative pb-6 pt-0.5", `land-${i + 1}`, i > 0 && "dark", i === SECTIONS.length - 1 && "pb-4")}>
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
                  "mx-[calc(var(--gutter)-0.75rem)] flex w-[calc(100%-2*var(--gutter)+1.5rem)] items-center gap-3 rounded-2xl px-3 py-1 text-left transition-colors",
                  open === id ? "bg-chosen text-chosen-foreground" : "hover:bg-ink-900/[0.07] dark:hover:bg-white/10",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0 opacity-80" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium leading-5">{name}</span>
                  <span className={cn("block truncate text-xs leading-4", open === id ? "opacity-75" : "text-ink-500 dark:text-ink-300")}>{(isPlus && plusSubtitle) || subtitle}</span>
                </span>
              </button>
            ))}
          </div>
        ))}
      </nav>
    </Picture>
  );
}

/** Log out is a row like the others, not a red button in the header: it is the last thing here, and it asks first. */
function LogOutRow({ onLogOut }) {
  return (
    <AlertDialog>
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
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => onLogOut()}>Log out</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function LegalLinks({ className }) {
  return (
    <p className={cn("text-xs text-ink-500 dark:text-ink-400", className)} data-testid="settings-legal-links">
      <Link to="/terms" className="underline underline-offset-2 hover:text-ink-700 dark:hover:text-ink-200">Terms</Link>
      {" · "}
      <Link to="/privacy" className="underline underline-offset-2 hover:text-ink-700 dark:hover:text-ink-200">Privacy</Link>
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
  /** @type {[null | "appearance" | "tasks" | "calendars" | "notifications" | "advancedNotifications" | "files" | "export", any]} */
  const [activeSection, setActiveSection] = useState(null);
  const scrollPosRef = useRef(0);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const pendingScrollRestoreRef = useRef(location.state?.listAt ?? null);
  const { isPlus } = useBilling();
  const wide = useWide();

  // Deep links from elsewhere in the app:
  //   - Calendar page's "Connect Calendars in Settings" → state.scrollTo === "bottom"
  //   - Google OAuth callback redirect → hash #calendar-integrations
  //   - Notification subscribe-confirmation click → hash #notifications
  // Each maps to the right category sub-page so the user lands where
  // they expected, without scrolling.
  useEffect(() => {
    const scrollTarget = location.state?.scrollTo;
    const hash = (location.hash || "").replace(/^#/, "");
    let next = null;
    if (scrollTarget === "bottom" || scrollTarget === "integrations" || hash === "calendar-integrations" || hash === "integrations") {
      next = "calendars";
    } else if (scrollTarget === "notifications" || hash === "notifications") {
      next = "notifications";
    } else if (hash === "plus" || new URLSearchParams(location.search).has("plus")) {
      // Upgrade prompts, and coming back from Stripe.
      next = "plus";
    }
    if (next) setActiveSection(next);
  }, [location.state, location.hash, location.search]);

  // A section opens at its top; the list comes back where it was left.
  useLayoutEffect(() => {
    if (activeSection !== null) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      return;
    }
    if (pendingScrollRestoreRef.current === null) return;
    window.scrollTo({ top: pendingScrollRestoreRef.current, left: 0, behavior: "auto" });
    pendingScrollRestoreRef.current = null;
  }, [activeSection]);

  // Top-nav Settings icon → return to main from any depth.
  useEffect(() => {
    const handler = () => {
      setActiveSection((current) => {
        if (current === null) return current;
        pendingScrollRestoreRef.current = scrollPosRef.current;
        return null;
      });
    };
    window.addEventListener("settingsNavClicked", handler);
    return () => window.removeEventListener("settingsNavClicked", handler);
  }, []);

  // Helpers for card → sub-page navigation.
  const openSection = (id) => {
    const path = SECTIONS.flatMap((group) => group.links).find((link) => link.id === id)?.path;
    if (path) {
      // Left on this visit's own entry, for the way back.
      if (activeSection === null) navigate(".", { replace: true, state: { listAt: window.scrollY } });
      navigate(path);
      return;
    }
    if (activeSection === null) scrollPosRef.current = window.scrollY;
    setActiveSection(id);
  };
  const returnToMain = () => {
    pendingScrollRestoreRef.current = scrollPosRef.current;
    setActiveSection(null);
  };

  return (
    <>
      {renderSection()}
      {wide && <SectionHills active={activeSection} isPlus={isPlus} onOpen={openSection} />}
    </>
  );

  // ── The open section, or the page itself ───

  function renderSection() {

    if (activeSection === "appearance") {
      return (
        <SubPage title="Appearance" onBack={returnToMain}>
          <DefaultsSection />
        </SubPage>
      );
    }

    if (activeSection === "tasks") {
      return (
        <SubPage title="Tasks and Notes" onBack={returnToMain}>
          <PrioritiesSection />
          <TagsSection />
        </SubPage>
      );
    }

    if (activeSection === "calendars") {
      return (
        <SubPage title="Calendars" onBack={returnToMain}>
          <IntegrationsPanel />
          <CalendarOrderSection />
        </SubPage>
      );
    }

    if (activeSection === "notifications") {
      return (
        <SubPage title="Notifications" onBack={returnToMain}>
          <NotificationsPanel
            onOpenAdvanced={() => setActiveSection("advancedNotifications")}
          />
        </SubPage>
      );
    }

    if (activeSection === "advancedNotifications") {
      // Back-stack: Advanced → Notifications (not main).
      return (
        <SubPage title="Advanced notifications" onBack={() => setActiveSection("notifications")} backLabel="Back to Notifications">
          <AdvancedNotificationSettings />
        </SubPage>
      );
    }

    if (activeSection === "files") {
      return (
        <SubPage title="Files" onBack={returnToMain}>
          <FilesSection />
          <StorageSection />
        </SubPage>
      );
    }

    if (activeSection === "connected") {
      return (
        <SubPage title="Connected apps" onBack={returnToMain}>
          <ConnectedAppsSection />
        </SubPage>
      );
    }

    if (activeSection === "plus") {
      return (
        <SubPage title="Zephyrly Plus" onBack={returnToMain}>
          <PlusSection />
        </SubPage>
      );
    }

    if (activeSection === "devices") {
      return (
        <SubPage title="Signed-in devices" onBack={returnToMain}>
          <SessionsSection />
        </SubPage>
      );
    }

    if (activeSection === "export") {
      return (
        <SubPage title="Export & restore" onBack={returnToMain}>
          <ExportSection />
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
            <SettingsSection label="Theme"><ThemeCards /></SettingsSection>
            <div className="ds-list"><QuickNotificationsToggle /></div>
            {server}
            <SettingsGroup label="Account"><LogOutRow onLogOut={logout} /></SettingsGroup>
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
          <Hill on={0} seed={31}>
            <div className="ds-list">
              <QuickThemeToggle />
              <QuickNotificationsToggle />
            </div>
          </Hill>
          {SECTIONS.map(({ label, links }, i) => (
            <Hill key={label} label={label} on={i + 1 + (i > 1 ? 1 : 0)} seed={[8, 22, 5, 13][i]} trees={[0, 8, 0, 9][i]} last={i === SECTIONS.length - 1}>
              {links.map((link) => (
                <SettingsLink key={link.id} icon={link.icon} label={link.label} subtitle={(isPlus && link.plusSubtitle) || link.subtitle} onClick={() => openSection(link.id)} />
              ))}
              {i === SECTIONS.length - 1 && (
                <>
                  <LogOutRow onLogOut={logout} />
                  {server && <div className="pt-6">{server}</div>}
                  <LegalLinks className="px-4 pt-6" />
                </>
              )}
            </Hill>
          ))}
        </div>
      </div>
    );
  }
}
