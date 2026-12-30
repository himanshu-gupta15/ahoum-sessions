import { api } from "./client";
import type { AppConfig, Profile, Provider, Role } from "./types";

export const getConfig = () => api.get<AppConfig>("/config/").then((r) => r.data);

export const startOAuth = (provider: Provider, role: Role) =>
  api
    .get<{ authorization_url: string }>(`/auth/oauth/${provider}/start/`, { params: { role } })
    .then((r) => r.data.authorization_url);

export const completeOAuth = (provider: string, code: string, state: string) =>
  api
    .post<{ access: string; user: Profile; created: boolean }>("/auth/oauth/", {
      provider,
      code,
      state,
    })
    .then((r) => r.data);

export const getMe = () => api.get<Profile>("/auth/me/").then((r) => r.data);
export const logout = () => api.post("/auth/logout/");
