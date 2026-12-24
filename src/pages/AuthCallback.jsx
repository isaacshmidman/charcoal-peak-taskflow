import { useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { Ground, OpenSky } from "@/components/sky/Outdoors";
import { appConfig, getStoredAccessToken } from "@/lib/app-config";
import { useAuth } from "@/lib/AuthContext";
import { safeInAppPath, startPath } from "@/lib/navigation";
import { recordLastSignIn } from "@/pages/Login";

function buildFallbackRoute() {
  return startPath();
}

function resolveNextPath(rawValue) {
  // Only this site's pages, never "//elsewhere" (see safeInAppPath).
  return safeInAppPath(rawValue) || buildFallbackRoute();
}

export default function AuthCallback() {
  const location = useLocation();
  const navigate = useNavigate();
  const { completeLogin } = useAuth();

  const token = appConfig.token || getStoredAccessToken();

  const nextPath = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return resolveNextPath(params.get("next"));
  }, [location.search]);

  useEffect(() => {
    let cancelled = false;

    const finishLogin = async () => {
      try {
        const user = await completeLogin(token);
        if (!cancelled && user) {
          // Google is currently the only OAuth provider that lands here.
          // If/when more are added, the callback URL should carry a
          // `provider=` param and we'd record that instead.
          recordLastSignIn("google");
          navigate(nextPath, { replace: true });
          return;
        }
      } catch {}

      if (!cancelled) {
        navigate(`/login?next=${encodeURIComponent(nextPath)}`, { replace: true });
      }
    };

    finishLogin();

    return () => {
      cancelled = true;
    };
  }, [completeLogin, navigate, nextPath, token]);

  return (
    <Ground picture={<OpenSky />}>
      <div role="status">
        <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-[-0.03em]">
          Finishing sign-in
          <LoaderCircle className="h-5 w-5 animate-spin opacity-70" aria-hidden="true" />
        </h1>
        <p className="mt-2 text-base text-ink-300">
          We&apos;re connecting your Google session and bringing you back into Zephyrly.
        </p>
      </div>
    </Ground>
  );
}
