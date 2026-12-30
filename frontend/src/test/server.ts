import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { api } from "../api/client";

type Reply = [status: number, body?: unknown];
type Handler = Reply | ((config: InternalAxiosRequestConfig) => Reply | Promise<Reply>);

/**
 * Replaces the network with canned replies, keyed by "METHOD /api/path/".
 * Everything above it (interceptors, services, hooks, pages) is the real code.
 */
export function mockServer(handlers: Record<string, Handler>) {
  const requests: { key: string; config: InternalAxiosRequestConfig }[] = [];
  const adapter: AxiosAdapter = async (config) => {
    const key = `${config.method?.toUpperCase()} ${config.baseURL ?? ""}${config.url}`;
    requests.push({ key, config });
    const handler = handlers[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    const [status, data] = typeof handler === "function" ? await handler(config) : handler;
    const response = { status, data, statusText: "", headers: {}, config };
    if (status >= 400) {
      throw new AxiosError("Request failed", "ERR", config, null, response);
    }
    return response;
  };
  api.defaults.adapter = adapter;
  axios.defaults.adapter = adapter;
  return {
    requests,
    count: (key: string) => requests.filter((request) => request.key === key).length,
    body: (key: string) => {
      const data = requests.findLast((request) => request.key === key)?.config.data;
      return typeof data === "string" ? JSON.parse(data) : data;
    },
  };
}

export const apiError = (code: string, message: string, details = {}) => ({
  error: { code, message, details },
});
