// @ts-nocheck
/**
 * @file Settings: two quick switches, and a list of sections (SECTIONS).
 *
 * On a phone and a tablet the list is on the page, under the switches;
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
 *   - "recentlyDeleted"       → RecentlyDeleted (renders its own
 *                                chrome; we just route to it)
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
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
import { Ridge } from "@/components/sky/Scene";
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
import RecentlyDeleted from "@/pages/RecentlyDeleted";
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
      { id: "recentlyDeleted", icon: Trash2, label: "Recently deleted", subtitle: "Bring back or clear what you've deleted" },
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

// ── Page ────────────────────────────────────────────────────────

export default function Settings() {
  /** @type {[null | "appearance" | "tasks" | "calendars" | "notifications" | "advancedNotifications" | "files" | "export" | "recentlyDeleted", any]} */
  const [activeSection, setActiveSection] = useState(null);
  const scrollPosRef = useRef(0);
  const pendingScrollRestoreRef = useRef(null);
  const { user, logout } = useAuth();
  const location = useLocation();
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

    if (activeSection === "recentlyDeleted") {
      return (
        <RecentlyDeleted onBack={returnToMain} />
      );
    }

    return (
      <div>
        <PageHeader title="Settings" sub={user?.email || "..."} />

        <div className={cn(column, "space-y-7 pt-5 lg:pt-3")}>
          {/* The two things changed most often, without opening a section. */}
          <div className="ds-list">
            <QuickThemeToggle />
            <QuickNotificationsToggle />
          </div>

          {!wide && SECTIONS.slice(0, -1).map(({ label, links }) => (
            <SettingsGroup key={label} label={label}>
              {links.map((link) => (
                <SettingsLink key={link.id} icon={link.icon} label={link.label} subtitle={link.subtitle} onClick={() => openSection(link.id)} />
              ))}
            </SettingsGroup>
          ))}

          {/* The server's own health: for the person who runs it, nobody else. */}
          {user?.role === "admin" ? (
            <SettingsSection label="Server">
              <ServerSection />
            </SettingsSection>
          ) : null}

          <SettingsGroup label="Account">
            {!wide && SECTIONS.at(-1).links.map((link) => (
              <SettingsLink key={link.id} icon={link.icon} label={link.label} subtitle={(isPlus && link.plusSubtitle) || link.subtitle} onClick={() => openSection(link.id)} />
            ))}
            {/* Log out is a row like the others, not a red button in the
                header: it is the last thing here, and it asks first. */}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  className="w-full flex items-center gap-3 bg-surface-card px-4 py-3 hover:bg-ink-50 dark:hover:bg-night-raised transition-colors text-left"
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
                  <AlertDialogAction onClick={() => logout()}>Log out</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </SettingsGroup>
        </div>

        <p className={cn(column, "mt-6 text-center text-xs text-ink-400 dark:text-ink-500 lg:px-1 lg:text-left")} data-testid="settings-legal-links">
          <Link to="/terms" className="underline underline-offset-2 hover:text-ink-600 dark:hover:text-ink-300">
            Terms
          </Link>
          {" · "}
          <Link to="/privacy" className="underline underline-offset-2 hover:text-ink-600 dark:hover:text-ink-300">
            Privacy
          </Link>
        </p>
      </div>
    );
  }
}
