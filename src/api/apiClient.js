import { appConfig, getStoredAccessToken, removeAccessToken, saveAccessToken } from "@/lib/app-config";
import { createE2EApiClient } from "@/lib/mockBackend";
import { loadFromCache, saveSnapshot, saveToCache } from "@/lib/offlineCache";

/**
 * @typedef {{
 *   status?: number,
 *   code?: string,
 *   data?: any,
 *   originalError?: unknown,
 * }} ApiErrorOptions
 */

/**
 * @typedef {{
 *   list: (sort?: string, limit?: number, skip?: number, fields?: string[] | string) => Promise<any>,
 *   filter?: (query: Record<string, unknown>, sort?: string, limit?: number, skip?: number, fields?: string[] | string) => Promise<any>,
 *   get: (id: string) => Promise<any>,
 *   create: (data: any, options?: { createKey?: string }) => Promise<any>,
 *   update: (id: string, data: any) => Promise<any>,
 *   delete: (id: string) => Promise<any>,
 * }} EntityStore
 */

/**
 * @typedef {Record<string, EntityStore>} EntitiesModule
 */

/**
 * @typedef {{
 *   entities: EntitiesModule,
 *   auth: {
 *     me: () => Promise<any>,
 *     redirectToLogin: (nextUrl?: string) => void,
 *     loginWithEmailPassword: (email: string, password: string) => Promise<any>,
 *     loginWithProvider: (provider: string, fromUrl?: string) => void,
 *     logout: (redirectUrl?: string | false) => Promise<void>,
 *     setToken: (token: string, saveToStorage?: boolean) => void,
 *   },
  *   setToken: (token: string, saveToStorage?: boolean) => void,
 *   getPublicSettings: () => Promise<any>,
 *   scheduleDefaults: {
 *     get: () => Promise<Record<string, any>>,
 *     set: (defaults: Record<string, any>) => Promise<Record<string, any>>,
 *     getSimilarTasks: () => Promise<"ask" | "merge" | "keep">,
 *     setSimilarTasks: (choice: "ask" | "merge" | "keep") => Promise<"ask" | "merge" | "keep">,
 *   },
 *   homeLayout: {
 *     kept?: () => { layout: { id: string, size: string }[] | null } | null,
 *     get: () => Promise<{ id: string, size: string }[] | null>,
 *     set: (layout: { id: string, size: string }[] | null) => Promise<{ id: string, size: string }[] | null>,
 *   },
 *   worldLayout: {
 *     kept?: () => { layout: import("@/lib/world/world").Arrangement | null } | null,
 *     get: () => Promise<any>,
 *     set: (layout: any) => Promise<any>,
 *   },
 *   notifications: {
 *     getSettings: () => Promise<any>,
 *     updateSettings: (settings: any) => Promise<any>,
 *     subscribe: (subscription: any) => Promise<any>,
 *     unsubscribe: (endpoint: string) => Promise<any>,
 *     sendTest: () => Promise<any>,
 *   },
 *   integrations: {
 *     list: () => Promise<any[]>,
 *     connectApple: (creds: { email: string, password: string }) => Promise<any>,
 *     connectGoogle: (fromUrl?: string) => void,
 *     disconnect: (id: string) => Promise<any>,
 *     sync: (id: string) => Promise<any>,
 *     listCalendars: (id: string) => Promise<any[]>,
 *     setCalendars: (id: string, updates: Record<string, boolean>, itemKinds?: Record<string, "task" | "event">) => Promise<any[]>,
 *     setDefault: (id: string) => Promise<any>,
 *     setPrimaryCalendar: (id: string, externalCalendarId: string) => Promise<any>,
 *     setCalendarColor: (id: string, externalCalendarId: string, colorHex: string) => Promise<any>,
 *   },
 *   attachments: {
 *     list: (taskId: string) => Promise<any[]>,
 *     upload: (taskId: string, file: File, opts?: { onProgress?: (percent: number) => void }) => Promise<any>,
 *     delete: (id: string) => Promise<any>,
 *     urlFor: (id: string, opts?: { download?: boolean, thumb?: boolean }) => string,
 *     usage: () => Promise<{ used_bytes: number, max_bytes: number, biggest_tasks: any[] }>,
 *     search: (q: string) => Promise<any[]>,
 *   },
 *   billing: {
 *     status: () => Promise<any>,
 *     checkout: () => Promise<{ url: string }>,
 *     confirm: (sessionId: string) => Promise<any>,
 *   },
 *   server: {
 *     status: () => Promise<{ backup: any, timings: any }>,
 *   },
 *   sessions: {
 *     list: () => Promise<any[]>,
 *     signOut: (id: string) => Promise<any>,
 *     signOutOthers: () => Promise<{ signed_out: number }>,
 *   },
 *   ai: {
 *     grants: () => Promise<{ grants: any[], mcp_url: string }>,
 *     createToken: (input: { label: string, can_write: boolean, time_zone: string }) => Promise<{ grant: any, token: string, mcp_url: string }>,
 *     setCanWrite: (id: string, canWrite: boolean) => Promise<any>,
 *     revoke: (id: string) => Promise<any>,
 *     activity: () => Promise<any[]>,
 *     undo: (id: string) => Promise<any>,
 *     connectRequest: (id: string) => Promise<{ client_name: string, redirect_host: string, wants_changes: boolean, existing: { label: string, can_write: boolean, created_date: string } | null }>,
 *     decide: (id: string, input: { approve: boolean, can_write?: boolean, time_zone?: string }) => Promise<{ redirect_to: string }>,
 *   },
 *   cleanup: () => void,
 * }} ApiClient
 */

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {ApiErrorOptions} [options]
   */
  constructor(message, options = {}) {
    super(message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.data = options.data;
    this.originalError = options.originalError;
  }
}

let currentToken = appConfig.token || getStoredAccessToken();
const PUBLIC_SETTINGS_CACHE_KEY = "publicSettings";
const INTEGRATIONS_CACHE_KEY = "integrations";
const INTEGRATION_CALENDARS_CACHE_KEY = "integrationCalendars";
const NOTIFICATION_SETTINGS_CACHE_KEY = "notificationSettings";
const SCHEDULE_DEFAULTS_CACHE_KEY = "scheduleDefaults";
const SCHEDULE_SIMILAR_CACHE_KEY = "scheduleSimilarTasks";
const HOME_LAYOUT_CACHE_KEY = "homeLayout";
const WORLD_LAYOUT_CACHE_KEY = "worldLayout";
const ENTITY_CACHE_KEYS = {
  Task: "tasks",
  Priority: "priorities",
  SavedTag: "savedTags",
  DeletedTask: "deletedTasks",
  // Registry-backed entities (src/lib/offlineEntityRegistry.js) — the
  // registry defines these cache keys' storage mapping at module load.
  Note: "notes",
  DeletedNote: "deletedNotes",
};

const isRecoverableReadError = (error) =>
  error instanceof ApiError && (error.status == null || error.status >= 500);

const readCachedEntityList = (entityName) => {
  const cacheKey = ENTITY_CACHE_KEYS[entityName];
  return cacheKey ? loadFromCache(cacheKey) : null;
};

/** List answers whose offline copy has been asked for already. */
const offlineCopyAsked = new WeakSet();

const writeCachedEntityList = (entityName, value) => {
  const cacheKey = ENTITY_CACHE_KEYS[entityName];
  if (!cacheKey) return;
  saveSnapshot(cacheKey, value);
};

const normalizeBaseUrl = (value) => (value || "").replace(/\/$/, "");

const resolveApiOrigin = () => {
  const configuredBaseUrl = normalizeBaseUrl(appConfig.apiBaseUrl);
  if (configuredBaseUrl) return configuredBaseUrl;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost";
};

const buildApiUrl = (path, query = undefined) => {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`/api${normalizedPath}`, resolveApiOrigin());

  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value == null || value === "") return;
      url.searchParams.set(key, String(value));
    });
  }

  return url.toString();
};

const parseResponseBody = async (response) => {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return response.json().catch(() => null);
  }

  const text = await response.text().catch(() => "");
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

/**
 * @param {string} path
 * @param {{
 *   method?: string,
 *   body?: any,
 *   headers?: Record<string, string>,
 *   query?: Record<string, string | number | boolean | undefined>,
 *   raw?: boolean,
 * }} [options]
 */
async function apiRequest(path, { method = "GET", body, headers = {}, query, raw = false } = {}) {
  const url = buildApiUrl(path, query);
  // What this address answered last time, if the server said how to ask
  // "has it changed?" (see `unchanged` below).
  const kept = method === "GET" && !raw ? unchanged.get(url) : undefined;
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(appConfig.appId ? { "X-App-Id": String(appConfig.appId) } : {}),
      ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
      ...(typeof window !== "undefined" ? { "X-Origin-URL": window.location.href } : {}),
      ...(kept ? { "If-None-Match": kept.etag } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).catch((error) => {
    throw new ApiError(error.message || "Network request failed", { originalError: error });
  });

  if (raw) return response;

  if (kept && response.status === 304) {
    unchanged.remember(url, kept);
    return kept.data;
  }

  const data = await parseResponseBody(response);
  if (!response.ok) {
    throw new ApiError(data?.message || data?.detail || response.statusText || "Request failed", {
      status: response.status,
      code: data?.code,
      data,
    });
  }

  if (method === "GET") {
    const etag = response.headers?.get?.("etag");
    if (etag && data != null) unchanged.remember(url, { etag, data });
    else unchanged.forget(url);
  }

  return data;
}

/**
 * The last answer to each GET, with the fingerprint (ETag) the server
 * gave it. The next time the same address is asked, the fingerprint goes
 * along; if nothing has changed the server answers 304 with no body, and
 * the answer handed back is the very same object as last time.
 *
 * That matters most for the task list, which every page asks for when it
 * opens and whenever the window is focused: unchanged, it is no longer
 * downloaded, parsed, compared and written to the offline copy again —
 * and because it is the same object, nothing that reads it re-renders.
 *
 * Only the most recent few addresses are remembered. The fingerprint is
 * of the content itself, so an answer can never be handed to the wrong
 * person: a different person's list has a different fingerprint. It is
 * emptied on sign-in and sign-out all the same.
 */
const unchanged = (() => {
  const LIMIT = 40;
  /** @type {Map<string, { etag: string, data: any }>} */
  const answers = new Map();
  return {
    get: (url) => answers.get(url),
    remember(url, answer) {
      answers.delete(url);
      answers.set(url, answer);
      if (answers.size > LIMIT) answers.delete(answers.keys().next().value);
    },
    forget: (url) => answers.delete(url),
    clear: () => answers.clear(),
  };
})();

function createEntityStore(entityName) {
  const basePath = `/apps/${appConfig.appId}/entities/${entityName}`;

  return {
    async list(sort, limit, skip, fields) {
      try {
        const result = await apiRequest(basePath, {
          query: {
            sort,
            limit,
            skip,
            fields: Array.isArray(fields) ? fields.join(",") : fields,
          },
        });
        // An unchanged answer is the same object as last time (see
        // `unchanged`), and its offline copy has already been asked for.
        if (!offlineCopyAsked.has(result)) {
          writeCachedEntityList(entityName, result);
          if (result && typeof result === "object") offlineCopyAsked.add(result);
        }
        return result;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = readCachedEntityList(entityName);
          if (cached) return cached;
        }
        throw error;
      }
    },
    async filter(query, sort, limit, skip, fields) {
      try {
        const result = await apiRequest(basePath, {
          query: {
            q: JSON.stringify(query),
            sort,
            limit,
            skip,
            fields: Array.isArray(fields) ? fields.join(",") : fields,
          },
        });
        return result;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = readCachedEntityList(entityName);
          if (cached) {
            return cached;
          }
        }
        throw error;
      }
    },
    async get(id) {
      try {
        return await apiRequest(`${basePath}/${id}`);
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = readCachedEntityList(entityName);
          const match = Array.isArray(cached) ? cached.find((item) => String(item.id) === String(id)) : null;
          if (match) return match;
        }
        throw error;
      }
    },
    /**
     * `createKey` names this create. Asked twice under one name — the
     * first answer lost on the way back, then a retry — the server hands
     * back the record the first ask made instead of making a second.
     * @param {Record<string, any>} data
     * @param {{ createKey?: string }} [options]
     */
    async create(data, { createKey } = {}) {
      return apiRequest(basePath, {
        method: "POST",
        body: data,
        headers: createKey ? { "Idempotency-Key": createKey } : {},
      });
    },
    async update(id, data) {
      return apiRequest(`${basePath}/${id}`, { method: "PUT", body: data });
    },
    async delete(id) {
      return apiRequest(`${basePath}/${id}`, { method: "DELETE" });
    },
  };
}

const entities = /** @type {EntitiesModule} */ (new Proxy(
  {},
  {
    get(_target, entityName) {
      if (typeof entityName !== "string" || entityName === "then" || entityName.startsWith("_")) {
        return undefined;
      }
      return createEntityStore(entityName);
    },
  }
));

/** @type {ApiClient} */
const liveApiClient = {
  entities,
  auth: {
    async me() {
      return apiRequest(`/apps/${appConfig.appId}/entities/User/me`);
    },
    redirectToLogin(nextUrl) {
      if (typeof window === "undefined") return;
      const loginUrl = new URL("/login", window.location.origin);
      loginUrl.searchParams.set("next", nextUrl || window.location.href);
      window.location.href = loginUrl.toString();
    },
    async loginWithEmailPassword(email, password) {
      const response = await apiRequest(`/apps/${appConfig.appId}/auth/login`, {
        method: "POST",
        body: {
          email,
          password,
        },
      });

      if (response?.access_token) {
        liveApiClient.auth.setToken(response.access_token);
      }

      return response;
    },
    async loginWithProvider(provider, fromUrl = "/") {
      if (typeof window === "undefined") return;

      const authPath =
        provider === "sso"
          ? `/apps/${appConfig.appId}/auth/sso/login`
          : `/apps/auth${provider && provider !== "google" ? `/${provider}` : ""}/login`;

      const loginUrl = buildApiUrl(authPath, {
        app_id: appConfig.appId,
        from_url: new URL(fromUrl, window.location.origin).toString(),
      });

      // Fetch the OAuth redirect URL as JSON instead of navigating to /api.
      // This completely bypasses service worker navigation interception —
      // older cached service workers intercept navigation requests to /api
      // and serve index.html instead of letting the 302 reach Google.
      // By using fetch() + Accept: application/json, the SW's fetch handler
      // passes the request through to the network, and we navigate directly
      // to the Google URL returned in the JSON response.
      try {
        const response = await fetch(loginUrl, {
          headers: { Accept: "application/json" },
          credentials: "include",
        });
        if (response.ok) {
          const data = await response.json();
          if (data.redirect_url) {
            window.location.replace(data.redirect_url);
            return;
          }
        }
      } catch {
        // Network error or SW interference — fall through to direct navigation
      }

      // Fallback: direct navigation (works once the fixed SW is active)
      window.location.replace(loginUrl);
    },
    async logout(redirectUrl) {
      currentToken = null;
      unchanged.clear();
      removeAccessToken();

      if (typeof window === "undefined") return;
      const loginUrl = new URL("/login", window.location.origin).toString();
      const nextUrl = redirectUrl === false ? false : redirectUrl || loginUrl;

      try {
        await fetch(buildApiUrl("/apps/auth/logout", nextUrl === false ? undefined : { from_url: nextUrl }), {
          method: "GET",
          credentials: "include",
        });
      } catch {}

      if (nextUrl !== false) {
        window.location.href = nextUrl;
      }
    },
    setToken(token, saveToStorage = true) {
      if ((token || null) !== currentToken) unchanged.clear();
      currentToken = token || null;
      if (!token) {
        if (saveToStorage) {
          removeAccessToken();
        }
        return;
      }
      if (saveToStorage) {
        saveAccessToken(token);
      }
    },
  },
  setToken(token, saveToStorage = true) {
    liveApiClient.auth.setToken(token, saveToStorage);
  },
  integrations: {
    async list() {
      try {
        const data = await apiRequest(`/apps/${appConfig.appId}/integrations`);
        const integrations = Array.isArray(data?.integrations) ? data.integrations : [];
        saveToCache(INTEGRATIONS_CACHE_KEY, integrations);
        return integrations;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = loadFromCache(INTEGRATIONS_CACHE_KEY);
          if (Array.isArray(cached)) return cached;
        }
        throw error;
      }
    },
    async connectApple({ email, password }) {
      return apiRequest(`/apps/${appConfig.appId}/integrations/apple/connect`, {
        method: "POST",
        body: { email, password },
      });
    },
    connectGoogle(fromUrl) {
      if (typeof window === "undefined") return;
      const fromAbs = new URL(fromUrl || "/Settings", window.location.origin).toString();
      const url = buildApiUrl(`/apps/${appConfig.appId}/integrations/google/connect`, {
        from_url: fromAbs,
      });
      window.location.href = url;
    },
    async disconnect(id) {
      return apiRequest(`/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    },
    async sync(id) {
      return apiRequest(
        `/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}/sync`,
        { method: "POST" }
      );
    },
    async listCalendars(id) {
      const cacheId = String(id);
      try {
        const data = await apiRequest(
          `/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}/calendars`
        );
        const calendars = Array.isArray(data?.calendars) ? data.calendars : [];
        const cachedByIntegration = loadFromCache(INTEGRATION_CALENDARS_CACHE_KEY) || {};
        saveToCache(INTEGRATION_CALENDARS_CACHE_KEY, {
          ...cachedByIntegration,
          [cacheId]: calendars,
        });
        return calendars;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cachedByIntegration = loadFromCache(INTEGRATION_CALENDARS_CACHE_KEY) || {};
          const cached = cachedByIntegration[cacheId];
          if (Array.isArray(cached)) return cached;
        }
        throw error;
      }
    },
    async setCalendars(id, updates, itemKinds) {
      const data = await apiRequest(
        `/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}/calendars`,
        { method: "PUT", body: { updates, item_kinds: itemKinds || {} } }
      );
      const calendars = Array.isArray(data?.calendars) ? data.calendars : [];
      const cachedByIntegration = loadFromCache(INTEGRATION_CALENDARS_CACHE_KEY) || {};
      saveToCache(INTEGRATION_CALENDARS_CACHE_KEY, {
        ...cachedByIntegration,
        [String(id)]: calendars,
      });
      return calendars;
    },
    async setDefault(id) {
      return apiRequest(
        `/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}/set-default`,
        { method: "POST" }
      );
    },
    async setPrimaryCalendar(id, externalCalendarId) {
      const data = await apiRequest(
        `/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}/primary-calendar`,
        { method: "POST", body: { external_calendar_id: externalCalendarId } }
      );
      if (Array.isArray(data?.calendars)) {
        const cachedByIntegration = loadFromCache(INTEGRATION_CALENDARS_CACHE_KEY) || {};
        saveToCache(INTEGRATION_CALENDARS_CACHE_KEY, {
          ...cachedByIntegration,
          [String(id)]: data.calendars,
        });
      }
      return data;
    },
    async setCalendarColor(id, externalCalendarId, colorHex) {
      const data = await apiRequest(
        `/apps/${appConfig.appId}/integrations/${encodeURIComponent(id)}/calendar-color`,
        { method: "POST", body: { external_calendar_id: externalCalendarId, color_hex: colorHex } }
      );
      if (Array.isArray(data?.calendars)) {
        const cachedByIntegration = loadFromCache(INTEGRATION_CALENDARS_CACHE_KEY) || {};
        saveToCache(INTEGRATION_CALENDARS_CACHE_KEY, {
          ...cachedByIntegration,
          [String(id)]: data.calendars,
        });
      }
      return data;
    },
  },
  // Settings pinned so every new schedule starts with them.
  scheduleDefaults: {
    async get() {
      try {
        const result = await apiRequest(`/apps/${appConfig.appId}/schedule-defaults`);
        saveToCache(SCHEDULE_DEFAULTS_CACHE_KEY, result.defaults || {});
        return result.defaults || {};
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = loadFromCache(SCHEDULE_DEFAULTS_CACHE_KEY);
          if (cached) return cached;
        }
        throw error;
      }
    },
    async set(defaults) {
      const result = await apiRequest(`/apps/${appConfig.appId}/schedule-defaults`, {
        method: "PUT",
        body: { defaults },
      });
      saveToCache(SCHEDULE_DEFAULTS_CACHE_KEY, result.defaults || {});
      return result.defaults || {};
    },
    // What to do with a slot like a task already on the day it's added to.
    async getSimilarTasks() {
      try {
        const result = await apiRequest(`/apps/${appConfig.appId}/schedule-defaults`);
        saveToCache(SCHEDULE_SIMILAR_CACHE_KEY, result.similar_tasks || "ask");
        return result.similar_tasks || "ask";
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = loadFromCache(SCHEDULE_SIMILAR_CACHE_KEY);
          if (cached) return cached;
        }
        throw error;
      }
    },
    async setSimilarTasks(choice) {
      const result = await apiRequest(`/apps/${appConfig.appId}/schedule-defaults`, {
        method: "PUT",
        body: { similar_tasks: choice },
      });
      saveToCache(SCHEDULE_SIMILAR_CACHE_KEY, result.similar_tasks || "ask");
      return result.similar_tasks || "ask";
    },
  },
  // How the Home page is arranged (backend/home-layout.js). Null means
  // never arranged. The copy kept on this device is wrapped, so "none" can
  // be told from "nothing kept yet".
  homeLayout: {
    /** The arrangement this device last saw: `{ layout }`, or null when it has never seen one. */
    kept() {
      const cached = loadFromCache(HOME_LAYOUT_CACHE_KEY);
      return cached && typeof cached === "object" ? { layout: Array.isArray(cached.layout) ? cached.layout : null } : null;
    },
    async get() {
      try {
        const result = await apiRequest(`/apps/${appConfig.appId}/home-layout`);
        const layout = Array.isArray(result.layout) ? result.layout : null;
        saveToCache(HOME_LAYOUT_CACHE_KEY, { layout });
        return layout;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = loadFromCache(HOME_LAYOUT_CACHE_KEY);
          if (cached) return cached.layout ?? null;
        }
        throw error;
      }
    },
    async set(layout) {
      const result = await apiRequest(`/apps/${appConfig.appId}/home-layout`, {
        method: "PUT",
        body: { layout },
      });
      const saved = Array.isArray(result.layout) ? result.layout : null;
      saveToCache(HOME_LAYOUT_CACHE_KEY, { layout: saved });
      return saved;
    },
  },
  // What is where on the mountain (backend/world-layout.js), kept the same way.
  worldLayout: {
    kept() {
      const cached = loadFromCache(WORLD_LAYOUT_CACHE_KEY);
      return cached && typeof cached === "object" ? { layout: cached.layout ?? null } : null;
    },
    async get() {
      try {
        const result = await apiRequest(`/apps/${appConfig.appId}/world-layout`);
        saveToCache(WORLD_LAYOUT_CACHE_KEY, { layout: result.layout ?? null });
        return result.layout ?? null;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = loadFromCache(WORLD_LAYOUT_CACHE_KEY);
          if (cached) return cached.layout ?? null;
        }
        throw error;
      }
    },
    async set(layout) {
      const result = await apiRequest(`/apps/${appConfig.appId}/world-layout`, { method: "PUT", body: { layout } });
      saveToCache(WORLD_LAYOUT_CACHE_KEY, { layout: result.layout ?? null });
      return result.layout ?? null;
    },
  },
  notifications: {
    async getSettings() {
      try {
        const result = await apiRequest(`/apps/${appConfig.appId}/notifications/settings`);
        saveToCache(NOTIFICATION_SETTINGS_CACHE_KEY, result);
        return result;
      } catch (error) {
        if (isRecoverableReadError(error)) {
          const cached = loadFromCache(NOTIFICATION_SETTINGS_CACHE_KEY);
          if (cached) return cached;
        }
        throw error;
      }
    },
    async updateSettings(settings) {
      const result = await apiRequest(`/apps/${appConfig.appId}/notifications/settings`, {
        method: "PUT",
        body: { settings },
      });
      saveToCache(NOTIFICATION_SETTINGS_CACHE_KEY, result);
      return result;
    },
    async subscribe(subscription) {
      return apiRequest(`/apps/${appConfig.appId}/notifications/subscribe`, {
        method: "POST",
        body: { subscription },
      });
    },
    async unsubscribe(endpoint) {
      return apiRequest(`/apps/${appConfig.appId}/notifications/unsubscribe`, {
        method: "POST",
        body: { endpoint },
      });
    },
    async sendTest() {
      return apiRequest(`/apps/${appConfig.appId}/notifications/test`, {
        method: "POST",
      });
    },
  },
  attachments: {
    async list(taskId) {
      const result = await apiRequest(`/apps/${appConfig.appId}/tasks/${taskId}/attachments`);
      return result?.attachments || [];
    },
    /**
     * Upload a single file, with progress (uploadWithProgress). Returns
     * the created attachment metadata row.
     *
     * @param {string} taskId
     * @param {File} file
     * @param {{ onProgress?: (percent: number) => void }} [opts]
     * @returns {Promise<any>}
     */
    upload(taskId, file, { onProgress } = {}) {
      return uploadWithProgress(`/apps/${appConfig.appId}/tasks/${taskId}/attachments`, file, { onProgress });
    },
    async delete(id) {
      return apiRequest(`/apps/${appConfig.appId}/attachments/${id}`, {
        method: "DELETE",
      });
    },
    /**
     * Build the same-origin URL for downloading or previewing an
     * attachment. Used as the src= for <img> tags (browser sends the
     * session cookie automatically) and as the href= for download links.
     *
     * Pass `{ thumb: true }` to ask for the server-generated thumbnail
     * (small WebP). The backend falls back to the original if no thumb
     * exists, so it's safe to set thumb=true even for pre-Pri-2 rows.
     *
     * @param {string} id
     * @param {{ download?: boolean, thumb?: boolean }} [opts]
     */
    urlFor(id, { download = false, thumb = false } = {}) {
      const query = {};
      if (download) query.download = "1";
      if (thumb) query.thumb = "1";
      return buildApiUrl(
        `/apps/${appConfig.appId}/attachments/${id}`,
        Object.keys(query).length ? query : undefined
      );
    },
    async usage() {
      return apiRequest(`/apps/${appConfig.appId}/attachments/usage`);
    },
    /**
     * Search the user's attachments by filename.
     * @param {string} q
     * @returns {Promise<any[]>}
     */
    async search(q) {
      const result = await apiRequest(`/apps/${appConfig.appId}/attachments`, {
        query: { q: q || "", limit: 50 },
      });
      return result?.attachments || [];
    },
  },
  /**
   * AI apps connected to this account (backend/routes/ai.js). Online only:
   * access to the account is never granted or changed from a queue.
   */
  // Zephyrly Plus: the plan, and buying it on Stripe's Checkout page. The
  // plan is only ever changed by the server (backend/plans.js).
  billing: {
    async status() {
      return apiRequest(`/apps/${appConfig.appId}/billing`);
    },
    async checkout() {
      return apiRequest(`/apps/${appConfig.appId}/billing/checkout`, { method: "POST" });
    },
    async confirm(sessionId) {
      return apiRequest(`/apps/${appConfig.appId}/billing/confirm`, { method: "POST", body: { session_id: sessionId } });
    },
  },
  // Where the account is signed in. Online only, like AI access: signing
  // someone out is never left in a queue.
  // The backups and the server's speed, for its admin (ServerSection).
  server: {
    async status() {
      return apiRequest(`/apps/${appConfig.appId}/server-status`);
    },
  },
  sessions: {
    async list() {
      return (await apiRequest(`/apps/${appConfig.appId}/sessions`)).sessions || [];
    },
    async signOut(id) {
      return apiRequest(`/apps/${appConfig.appId}/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    async signOutOthers() {
      return apiRequest(`/apps/${appConfig.appId}/sessions/sign-out-others`, { method: "POST" });
    },
  },
  ai: {
    /** @returns {Promise<{ grants: any[], mcp_url: string }>} */
    async grants() {
      return apiRequest(`/apps/${appConfig.appId}/ai/grants`);
    },
    /**
     * @param {{ label: string, can_write: boolean, time_zone: string }} input
     * @returns {Promise<{ grant: any, token: string, mcp_url: string }>}
     */
    async createToken(input) {
      return apiRequest(`/apps/${appConfig.appId}/ai/tokens`, { method: "POST", body: input });
    },
    /**
     * @param {string} id
     * @param {boolean} canWrite
     */
    async setCanWrite(id, canWrite) {
      return apiRequest(`/apps/${appConfig.appId}/ai/grants/${encodeURIComponent(id)}`, { method: "PUT", body: { can_write: canWrite } });
    },
    /** @param {string} id */
    async revoke(id) {
      return apiRequest(`/apps/${appConfig.appId}/ai/grants/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    /** @returns {Promise<any[]>} */
    async activity() {
      const result = await apiRequest(`/apps/${appConfig.appId}/ai/activity`);
      return result?.activity || [];
    },
    /** @param {string} id */
    async undo(id) {
      return apiRequest(`/apps/${appConfig.appId}/ai/activity/${encodeURIComponent(id)}/undo`, { method: "POST" });
    },
    /**
     * An AI app's sign-in waiting on the consent page.
     * @param {string} id
     */
    async connectRequest(id) {
      return apiRequest(`/apps/${appConfig.appId}/ai/connect/${encodeURIComponent(id)}`);
    },
    /**
     * @param {string} id
     * @param {{ approve: boolean, can_write?: boolean, time_zone?: string }} input
     * @returns {Promise<{ redirect_to: string }>}
     */
    async decide(id, input) {
      return apiRequest(`/apps/${appConfig.appId}/ai/connect/${encodeURIComponent(id)}`, { method: "POST", body: input });
    },
  },
  async getPublicSettings() {
    try {
      const result = await apiRequest(`/apps/public/prod/public-settings/by-id/${appConfig.appId}`);
      saveToCache(PUBLIC_SETTINGS_CACHE_KEY, result);
      return result;
    } catch (error) {
      if (isRecoverableReadError(error)) {
        const cached = loadFromCache(PUBLIC_SETTINGS_CACHE_KEY);
        if (cached) return cached;
      }
      throw error;
    }
  },
  cleanup() {},
};

/**
 * POST one file as multipart/form-data, reporting progress.
 *
 * Uses XMLHttpRequest rather than fetch so we get upload-progress
 * events (fetch has none). `onProgress(percent)` is called with an
 * integer 0–100 as bytes go out; it's a no-op-safe optional arg.
 *
 * @param {string} path  API path, e.g. /apps/:appId/restore
 * @param {File} file
 * @param {{ onProgress?: (percent: number) => void }} [opts]
 * @returns {Promise<any>}
 */
function uploadWithProgress(path, file, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const url = buildApiUrl(path);
    const formData = new FormData();
    formData.append("file", file, file.name);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.withCredentials = true;
    xhr.responseType = "text";
    xhr.setRequestHeader("Accept", "application/json");
    // Intentionally NOT setting Content-Type — the browser sets it
    // to "multipart/form-data; boundary=..." automatically from the
    // FormData body, with the correct boundary.
    if (appConfig.appId) xhr.setRequestHeader("X-App-Id", String(appConfig.appId));
    if (currentToken) xhr.setRequestHeader("Authorization", `Bearer ${currentToken}`);

    if (xhr.upload && typeof onProgress === "function") {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) {
          onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
        }
      };
    }

    const parse = (text) => {
      if (!text) return null;
      try { return JSON.parse(text); } catch { return text; }
    };

    xhr.onload = () => {
      const payload = parse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        // Signal "done" so a determinate bar can snap to 100%.
        if (typeof onProgress === "function") onProgress(100);
        resolve(payload);
        return;
      }
      const err = new Error(
        (payload && (payload.message || payload.error)) ||
          `Upload failed (${xhr.status})`
      );
      // @ts-ignore — non-standard properties for callers
      err.code = payload?.code;
      // @ts-ignore
      err.status = xhr.status;
      reject(err);
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(formData);
  });
}

/** @type {ApiClient} */
/**
 * Same-origin URL of the "Export your data" ZIP. Used as a plain link
 * href, like attachment downloads: the browser sends the session cookie
 * and saves the file itself, streaming it rather than holding up to a
 * gigabyte in page memory.
 *
 * @returns {string}
 */
export function exportDownloadUrl() {
  return buildApiUrl(`/apps/${appConfig.appId}/export`);
}

/**
 * Upload an export (.zip, or its data.json) to add back whatever's
 * missing; resolves to the server's summary ({ added, notes }). See
 * backend/restore.js.
 *
 * @param {File} file
 * @param {{ onProgress?: (percent: number) => void }} [opts]
 */
export function restoreFromExport(file, { onProgress } = {}) {
  return uploadWithProgress(`/apps/${appConfig.appId}/restore`, file, { onProgress });
}

export const apiClient = createE2EApiClient() || liveApiClient;
