import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiClient } from "@/api/apiClient";
import { appConfig, getStoredAccessToken, getStoredLocalSession, removeAccessToken, removeLocalSession, saveLocalSession } from "@/lib/app-config";
import { queryClientInstance, syncOfflineQueryCache } from "@/lib/query-client";
import { isRecoverableConnectionError } from "@/lib/network";
import { logger } from "@/lib/logger";
import { forgetThisDevice, stopReminders } from "@/lib/forget-device";
// Both must be listening from the first moment: this device's choices go on
// the page, and the browser offers installing only once.
import "@/lib/device-prefs";
import "@/lib/install";
import "@/lib/print-map";

/**
 * @typedef {{
 *   id: string,
 *   email: string,
 *   full_name?: string,
 *   avatar_url?: string,
 *   role?: string,
 *   auth_provider?: string,
 * } | null} AuthUser
 */
/**
 * @typedef {{ type: string, message?: string } | null} AuthError
 */
/**
 * @typedef {{
 *   auth_providers?: {
 *     google?: boolean,
 *     email_password?: boolean,
 *   },
 *   support_email?: string,
 *   deleted_task_retention_days?: number,
 * }} PublicSettings
 */
/**
 * @typedef {{
 *   user: AuthUser,
 *   isAuthenticated: boolean,
 *   isLoadingAuth: boolean,
 *   isLoadingPublicSettings: boolean,
 *   authError: AuthError,
 *   appPublicSettings: PublicSettings | null,
 *   logout: (shouldRedirect?: boolean) => Promise<void>,
 *   completeLogin: (token?: string | null) => Promise<AuthUser>,
 *   loginWithEmailPassword: (email: string, password: string) => Promise<unknown>,
 *   navigateToLogin: (nextUrl?: string) => void,
 *   checkAppState: () => Promise<void>,
 * }} AuthContextValue
 */
/**
 * @typedef {{
 *   status?: number,
 *   message?: string,
 *   data?: { extra_data?: { reason?: string } },
 * }} ApiError
 */

/** Set when a session ends by itself, so the sign-in page can say so. For this tab only. */
const SIGNED_OUT_KEY = "signedOut";

export function wasSignedOut() {
  try { return window.sessionStorage.getItem(SIGNED_OUT_KEY) === "1"; } catch { return false; }
}

/** @param {boolean} ended */
function noteSignedOut(ended) {
  try {
    if (ended) window.sessionStorage.setItem(SIGNED_OUT_KEY, "1");
    else window.sessionStorage.removeItem(SIGNED_OUT_KEY);
  } catch { /* the page just greets them as usual */ }
}

/** Set when the person logged out themselves, for the sign-in page. For this tab only. */
const LOGGED_OUT_KEY = "loggedOut";
/** Logged out with no connection: the server's session is still to be ended. */
const LOGOUT_PENDING_KEY = "logoutPending";

export function wasLoggedOut() {
  try { return window.sessionStorage.getItem(LOGGED_OUT_KEY) === "1"; } catch { return false; }
}

function forgetLoggingOut() {
  try {
    window.sessionStorage.removeItem(LOGGED_OUT_KEY);
    window.localStorage.removeItem(LOGOUT_PENDING_KEY);
  } catch { /* nothing was kept */ }
}

async function finishLoggingOut() {
  try {
    if (!navigator.onLine || !window.localStorage.getItem(LOGOUT_PENDING_KEY)) return;
    window.localStorage.removeItem(LOGOUT_PENDING_KEY);
  } catch { return; }
  await apiClient.auth.logout(false);
}

const AuthContext = createContext(/** @type {AuthContextValue | undefined} */ (undefined));

/** @param {{ children: import("react").ReactNode }} props */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(/** @type {AuthUser} */ (null));
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(true);
  const [authError, setAuthError] = useState(/** @type {AuthError} */ (null));
  const [appPublicSettings, setAppPublicSettings] = useState(/** @type {PublicSettings | null} */ (null));

  const syncStoredToken = useCallback(() => {
    const token = getStoredAccessToken() || appConfig.token;
    if (token) {
      apiClient.setToken(token, false);
    }
    return token;
  }, []);

  const checkUserAuth = useCallback(/** @param {{ manageLoading?: boolean }} [options] */ async ({ manageLoading = true } = {}) => {
    if (manageLoading) setIsLoadingAuth(true);

    try {
      const currentUser = await apiClient.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
      setAuthError(null);
      noteSignedOut(false);
      forgetLoggingOut();
      saveLocalSession(currentUser);
      syncOfflineQueryCache();
      return { currentUser, errorType: null };
    } catch (error) {
      const authCheckError = /** @type {ApiError} */ (error);
      logger.error("User auth check failed:", error);
      setUser(null);
      setIsAuthenticated(false);

      if (authCheckError.status === 401 || authCheckError.status === 403) {
        if (navigator.onLine) {
          if (getStoredLocalSession()) noteSignedOut(true);
          apiClient.setToken(null, false);
          removeAccessToken();
          removeLocalSession();
          syncOfflineQueryCache();
        }
        setAuthError({
          type: "auth_required",
          message: "Authentication required",
        });
        return { currentUser: null, errorType: "auth_required" };
      } else {
        const errorType = isRecoverableConnectionError(error) ? "offline" : "unknown";
        setAuthError({
          type: errorType,
          message: authCheckError.message || "Failed to authenticate",
        });
        return { currentUser: null, errorType };
      }
    } finally {
      if (manageLoading) setIsLoadingAuth(false);
    }
  }, []);

  const checkAppState = useCallback(async () => {
    setIsLoadingPublicSettings(true);
    setIsLoadingAuth(true);
    setAuthError(null);

    try {
      // Before anyone asks who we are, or the old session would answer.
      await finishLoggingOut();
      syncStoredToken();
      // Both are asked at once, but the sign-in check is always heard out
      // before the settings are. With no connection both fail, and each
      // failure sets what the app shows: if the settings failed first, the
      // "work offline from this device's copy" below was then overwritten
      // by the sign-in check's "offline" error, and the app opened on
      // "Couldn't load Zephyrly" instead of on the copy it had.
      const settingsRequest = apiClient.getPublicSettings();
      settingsRequest.catch(() => {});
      const { currentUser, errorType } = await checkUserAuth({ manageLoading: false });
      const publicSettings = await settingsRequest;
      setAppPublicSettings(publicSettings);
      if (!currentUser && errorType === "offline") {
        const cachedSession = getStoredLocalSession();
        if (cachedSession) {
          syncOfflineQueryCache();
          setUser(cachedSession);
          setIsAuthenticated(true);
          setAuthError(null);
        }
      }
    } catch (appError) {
      const appStateError = /** @type {ApiError} */ (appError);
      logger.error("App state check failed:", appError);

      if (appStateError.status === 403 && appStateError.data?.extra_data?.reason) {
        const reason = appStateError.data.extra_data.reason;

        if (reason === "auth_required") {
          setAuthError({ type: "auth_required", message: "Authentication required" });
        } else {
          setAuthError({ type: reason, message: appStateError.message });
        }
      } else if (isRecoverableConnectionError(appError)) {
        const cachedSession = getStoredLocalSession();
        if (cachedSession) {
          syncOfflineQueryCache();
          setUser(cachedSession);
          setIsAuthenticated(true);
          setAuthError(null);
        } else {
          setUser(null);
          setIsAuthenticated(false);
        }
      } else {
        setAuthError({
          type: "unknown",
          message: appStateError.message || "Failed to load app",
        });
      }
    } finally {
      setIsLoadingPublicSettings(false);
      setIsLoadingAuth(false);
    }
  }, [checkUserAuth, syncStoredToken]);

  const completeLogin = useCallback(/** @param {string | null | undefined} token */ async (token) => {
    if (token) {
      apiClient.setToken(token);
    } else {
      syncStoredToken();
    }

    const result = await checkUserAuth({ manageLoading: false });
    return result.currentUser;
  }, [checkUserAuth, syncStoredToken]);

  const loginWithEmailPassword = useCallback(/** @param {string} email @param {string} password */ async (email, password) => {
    // Not through isLoadingAuth: that puts the whole app behind the loading
    // screen, and the sign-in page would come back with its boxes empty.
    const normalizedEmail = email.trim().toLowerCase();
    forgetLoggingOut();

    try {
      const response = await apiClient.auth.loginWithEmailPassword(normalizedEmail, password);
      const currentUser = await completeLogin(response?.access_token);
      if (!currentUser) {
        throw new Error("Sign-in failed");
      }
      saveLocalSession(currentUser);
      setUser(currentUser);
      setIsAuthenticated(true);
      return response;
    } catch (error) {
      const loginError = /** @type {ApiError} */ (error);
      if (isRecoverableConnectionError(error)) {
        const cachedSession = /** @type {AuthUser} */ (getStoredLocalSession());
        const offlineUser =
          cachedSession?.email?.toLowerCase() === normalizedEmail
            ? cachedSession
            : {
                id: cachedSession?.id || `offline-${normalizedEmail || Date.now()}`,
                email: normalizedEmail,
                role: cachedSession?.role || "member",
                auth_provider: "offline-local",
              };

        saveLocalSession(offlineUser);
        syncOfflineQueryCache();
        setUser(offlineUser);
        setIsAuthenticated(true);
        setAuthError(null);
        return { access_token: null, user: offlineUser, offline: true };
      }

      setUser(null);
      setIsAuthenticated(false);
      // The sign-in page says what went wrong. Any other kind of error here
      // would put "Couldn't load Zephyrly" in the page's place.
      setAuthError({ type: "auth_required", message: loginError.message || "Sign-in failed" });
      throw error;
    }
  }, [completeLogin]);

  useEffect(() => {
    checkAppState();
  }, [checkAppState]);

  // Signed out while the app is open: the first thing refused asks who we
  // are, and if nobody, the app goes to sign in and comes back here after.
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let asking = false;
    return queryClientInstance.getQueryCache().subscribe(async (event) => {
      if (asking || event.type !== "updated" || /** @type {any} */ (event.action).error?.status !== 401) return;
      asking = true;
      try {
        await apiClient.auth.me();
      } catch (error) {
        if (/** @type {ApiError} */ (error).status === 401) await checkUserAuth({ manageLoading: false });
      }
      asking = false;
    });
  }, [isAuthenticated, checkUserAuth]);

  /** @param {boolean} [shouldRedirect] */
  const logout = async (shouldRedirect = true) => {
    const email = user?.email;
    const online = navigator.onLine;
    await stopReminders();
    await apiClient.auth.logout(false);
    noteSignedOut(false);
    removeLocalSession();
    // Leaving for the sign-in page anyway: drawing the app once more, signed
    // out, would only have it fetch and keep things again.
    if (!shouldRedirect) {
      setUser(null);
      setIsAuthenticated(false);
      setAuthError(null);
    }
    // The lists in memory first, then everything kept.
    queryClientInstance.clear();
    await forgetThisDevice(email);
    try {
      window.sessionStorage.setItem(LOGGED_OUT_KEY, "1");
      if (!online) window.localStorage.setItem(LOGOUT_PENDING_KEY, "1");
    } catch { /* the sign-in page just greets them as usual */ }

    // In place of this entry, so Back never lands on the sign-in page.
    if (shouldRedirect) window.location.replace(new URL("/login", window.location.origin).toString());
  };

  const navigateToLogin = useCallback(/** @param {string} [nextUrl] */ (nextUrl = window.location.href) => {
    const loginUrl = new URL("/login", window.location.origin);
    loginUrl.searchParams.set("next", nextUrl);
    // In place of the page that sent them, so Back after signing in leaves.
    window.location.replace(loginUrl.toString());
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        isLoadingPublicSettings,
        authError,
        appPublicSettings,
        logout,
        completeLogin,
        loginWithEmailPassword,
        navigateToLogin,
        checkAppState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

/** @returns {AuthContextValue} */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
