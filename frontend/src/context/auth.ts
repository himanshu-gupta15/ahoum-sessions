import { createContext } from "react";
import type { Profile } from "../api/types";

export interface AuthState {
  status: "loading" | "anonymous" | "authenticated";
  user: Profile | null;
  signIn: (accessToken: string, user: Profile) => void;
  signOut: () => Promise<void>;
  setUser: (user: Profile) => void;
}

export const AuthContext = createContext<AuthState | null>(null);
