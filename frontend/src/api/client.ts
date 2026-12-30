import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

/**
 * The access token lives only in memory, so injected scripts cannot read it from
 * storage. The refresh token is an HttpOnly cookie that JavaScript never sees.
 */
let accessToken: string | null = null;
let onSessionLost: () => void = () => {};

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const setSessionLostHandler = (handler: () => void) => {
  onSessionLost = handler;
};

export const api = axios.create({
  baseURL: "/api",
  timeout: 20_000,
  // Required by the cookie-authenticated endpoints as a CSRF guard.
  headers: { "X-Requested-With": "XMLHttpRequest" },
});

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing: Promise<string> | null = null;

/** Rotate the refresh cookie. Concurrent callers share a single request. */
export function refreshAccessToken(): Promise<string> {
  const request = async () => {
    const { data } = await axios.post<{ access: string }>("/api/auth/token/refresh/", null, {
      headers: { "X-Requested-With": "XMLHttpRequest" },
      timeout: 20_000,
    });
    setAccessToken(data.access);
    return data.access;
  };
  // Refresh tokens are single-use, so tabs must also take turns.
  refreshing ??= (
    navigator.locks
      ? (navigator.locks.request("token-refresh", request) as Promise<string>)
      : request()
  ).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

type RetriableConfig = InternalAxiosRequestConfig & { retried?: boolean };

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as RetriableConfig | undefined;
  if (error.response?.status !== 401 || !config || config.retried || !accessToken) throw error;
  config.retried = true;
  try {
    await refreshAccessToken();
  } catch (refreshError) {
    // Being offline is not being signed out.
    if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
      setAccessToken(null);
      onSessionLost();
    }
    throw error;
  }
  return api(config);
});
