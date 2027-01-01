import type { Page } from "@playwright/test";

type EntityRecord = Record<string, any>;
const STORAGE_KEY = "__taskflow_e2e_backend__";

export interface MockState {
  tasks?: EntityRecord[];
  priorities?: EntityRecord[];
  deletedTasks?: EntityRecord[];
  savedTags?: EntityRecord[];
  notes?: EntityRecord[];
  deletedNotes?: EntityRecord[];
  /** Task files: { id, task_id, filename, mime_type, size_bytes, is_image, task_deleted_at? } */
  attachments?: EntityRecord[];
  aiGrants?: EntityRecord[];
  aiActivity?: EntityRecord[];
  aiConnectRequests?: Record<string, EntityRecord>;
  /** How Home is arranged: [{ id, size }]. Left out = never arranged. */
  homeLayout?: EntityRecord[] | null;
  /** Reminders are off unless a test says otherwise. */
  notificationSettings?: Record<string, unknown>;
  /** How the mountain is arranged: { tags, spots }. Left out = never arranged. */
  worldLayout?: EntityRecord | null;
  /** How this person gets around. The links along the top when left out, which is what most of these tests press. */
  gettingAround?: "mountain" | "links";
  /** The account's plan, as GET /billing says it; Plus (founding) when left out. */
  billing?: EntityRecord;
  currentUser?: EntityRecord | null;
  /** What GET /server-status answers an admin; a healthy server when left out. */
  serverStatus?: EntityRecord;
}

export interface MockController {
  getState: () => Promise<{
    tasks: EntityRecord[];
    priorities: EntityRecord[];
    deletedTasks: EntityRecord[];
    savedTags: EntityRecord[];
    notes: EntityRecord[];
    deletedNotes: EntityRecord[];
    attachments: EntityRecord[];
    homeLayout: EntityRecord[] | null;
    worldLayout: EntityRecord | null;
    currentUser: EntityRecord | null;
  }>;
  getMeta: () => Promise<{
    lastLoginProvider: string | null;
    lastLoginFromUrl: string | null;
    lastRedirectToLogin: string | boolean | null;
    lastLogout: string | boolean | null;
    lastToken: string | null;
  }>;
  getCounters: () => Promise<{
    taskCreates: number;
    taskUpdates: number;
    taskDeletes: number;
    deletedTaskCreates: number;
    deletedTaskUpdates: number;
    deletedTaskDeletes: number;
    savedTagCreates: number;
  }>;
}

export async function installMockBackend(page: Page, initialState: MockState = {}): Promise<MockController> {
  await page.route("**/api/apps/*/analytics/**", async (route) => {
    await route.fulfill({
      status: 204,
      contentType: "application/json",
      body: "{}",
    });
  });

  await page.addInitScript(({ state, storageKey }) => {
    const defaultUser = {
      id: "mock-user",
      email: "demo@example.com",
      role: "user",
    };

    const stored = window.localStorage.getItem(storageKey);
    const backend = stored
      ? JSON.parse(stored)
      : {
          publicSettings: {
            id: "public-settings",
            name: "Taskflow E2E",
            app_id: "e2e-app",
            auth_providers: { email_password: true, google: true },
            support_email: "help@zephyrly.test",
            deleted_task_retention_days: 7,
          },
          state: {
            tasks: state.tasks ?? [],
            priorities: state.priorities ?? [],
            deletedTasks: state.deletedTasks ?? [],
            savedTags: state.savedTags ?? [],
            notes: state.notes ?? [],
            deletedNotes: state.deletedNotes ?? [],
            attachments: state.attachments ?? [],
            aiGrants: state.aiGrants ?? [],
            aiActivity: state.aiActivity ?? [],
            aiConnectRequests: state.aiConnectRequests ?? {},
            homeLayout: state.homeLayout ?? null,
            notificationSettings: state.notificationSettings,
            worldLayout: state.worldLayout ?? null,
            billing: state.billing,
            serverStatus: state.serverStatus,
            currentUser: state.currentUser === undefined ? defaultUser : state.currentUser,
          },
          counters: {
            taskCreates: 0,
            taskUpdates: 0,
            taskDeletes: 0,
            deletedTaskCreates: 0,
            deletedTaskUpdates: 0,
            deletedTaskDeletes: 0,
            savedTagCreates: 0,
          },
        };

    window.__TASKFLOW_E2E_BACKEND__ = backend;
    window.localStorage.setItem(storageKey, JSON.stringify(backend));
    if (!window.localStorage.getItem("gettingAround")) window.localStorage.setItem("gettingAround", state.gettingAround ?? "links");
  }, { state: initialState, storageKey: STORAGE_KEY });

  return {
    getState: () =>
      page.evaluate(() => ({
        ...window.__TASKFLOW_E2E_BACKEND__.state,
      })),
    getMeta: () =>
      page.evaluate(() => ({
        lastLoginProvider: window.__TASKFLOW_E2E_BACKEND__.lastLoginProvider ?? null,
        lastLoginFromUrl: window.__TASKFLOW_E2E_BACKEND__.lastLoginFromUrl ?? null,
        lastRedirectToLogin: window.__TASKFLOW_E2E_BACKEND__.lastRedirectToLogin ?? null,
        lastLogout: window.__TASKFLOW_E2E_BACKEND__.lastLogout ?? null,
        lastToken: window.__TASKFLOW_E2E_BACKEND__.lastToken ?? null,
      })),
    getCounters: () =>
      page.evaluate(() => ({
        ...window.__TASKFLOW_E2E_BACKEND__.counters,
      })),
  };
}
