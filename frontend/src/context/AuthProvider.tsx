import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { getMe, logout } from "../api/auth";
import { refreshAccessToken, setAccessToken, setSessionLostHandler } from "../api/client";
import type { Profile } from "../api/types";
import { AuthContext } from "./auth";

// Not a credential: only says whether trying to restore a session is worthwhile,
// so that anonymous visitors do not trigger a failing request on every visit.
const HINT = "has-session";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [restoring, setRestoring] = useState(() => localStorage.getItem(HINT) !== null);

  const clear = useCallback(() => {
    localStorage.removeItem(HINT);
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setSessionLostHandler(() => {
      clear();
      toast.info("Your session has expired. Please sign in again.");
    });
  }, [clear]);

  useEffect(() => {
    if (localStorage.getItem(HINT) === null) return;
    refreshAccessToken()
      .then(getMe)
      .then(setUser)
      .catch((error) => {
        // Keep the hint when merely offline, so that a reload can try again.
        if (error?.response?.status === 401) localStorage.removeItem(HINT);
      })
      .finally(() => setRestoring(false));
  }, []);

  const signIn = useCallback((accessToken: string, profile: Profile) => {
    localStorage.setItem(HINT, "1");
    setAccessToken(accessToken);
    setUser(profile);
  }, []);

  const signOut = useCallback(async () => {
    await logout();
    clear();
  }, [clear]);

  const value = useMemo(
    () => ({
      status: user
        ? ("authenticated" as const)
        : restoring
          ? ("loading" as const)
          : ("anonymous" as const),
      user,
      signIn,
      signOut,
      setUser,
    }),
    [user, restoring, signIn, signOut],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}
