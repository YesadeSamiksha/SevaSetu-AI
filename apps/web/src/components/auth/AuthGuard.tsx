"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  fetchCurrentUser,
  getDashboardPathForRole,
  type AuthUser,
  type BackendUserRole,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { clearAuthToken, getAuthToken } from "@/lib/auth-storage";

interface AuthGuardProps {
  requiredRole: BackendUserRole;
  children: (user: AuthUser) => ReactNode;
}

export function AuthGuard({ requiredRole, children }: AuthGuardProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const hasRedirectedRef = useRef(false);
  const verifiedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const redirectOnce = (path: string) => {
      if (hasRedirectedRef.current) return;
      hasRedirectedRef.current = true;
      router.replace(path);
    };

    const verifySession = async () => {
      const token = getAuthToken();
      if (!token) {
        redirectOnce("/login");
        return;
      }

      if (verifiedTokenRef.current === token && user) {
        return;
      }

      try {
        const me = await fetchCurrentUser(token);
        if (cancelled) return;
        verifiedTokenRef.current = token;
        setConnectionError(null);

        if (me.role !== requiredRole) {
          redirectOnce(getDashboardPathForRole(me.role));
          return;
        }
        setUser(me);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clearAuthToken();
          redirectOnce("/login");
          return;
        }
        setConnectionError(
          err instanceof ApiError
            ? err.message
            : "Unable to verify session with the backend."
        );
      }
    };

    void verifySession();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requiredRole]);

  if (connectionError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="bg-surface border border-border rounded-md px-6 py-5 max-w-md text-center flex flex-col gap-3">
          <p className="font-label text-label-md text-error">
            Session Verification Failed
          </p>
          <p className="font-body text-body-sm text-secondary-text">
            {connectionError}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="self-center px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-hover cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="bg-surface border border-border rounded-md px-6 py-4 text-center">
          <p className="font-label text-label-md text-dark-text">
            Verifying your session…
          </p>
          <p className="font-body text-body-sm text-secondary-text mt-1">
            Checking authentication with Seva Setu AI.
          </p>
        </div>
      </div>
    );
  }

  return <>{children(user)}</>;
}
