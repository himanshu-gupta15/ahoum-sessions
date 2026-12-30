import { api } from "./client";
import type { CreatorSession, Paginated, Session, SessionDetail, SessionStatus } from "./types";

export interface SessionQuery {
  search?: string;
  category?: string;
  available?: boolean;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export interface SessionInput {
  title: string;
  description: string;
  category: string;
  price: number;
  starts_at: string;
  duration_minutes: number;
  capacity: number;
  status: SessionStatus;
  meeting_url: string;
}

export const listSessions = (query: SessionQuery) =>
  api
    .get<Paginated<Session>>("/sessions/", {
      // Drop empty values so that URLs and filters stay clean.
      params: Object.fromEntries(Object.entries(query).filter(([, value]) => value)),
    })
    .then((r) => r.data);

export const getSession = (id: string) =>
  api.get<SessionDetail>(`/sessions/${id}/`).then((r) => r.data);

/** `cover`: a File replaces the image, null removes it, undefined leaves it alone. */
export async function saveSession(input: SessionInput, cover?: File | null, id?: string) {
  let body: FormData | object = cover === null ? { ...input, cover_image: null } : input;
  if (cover) {
    const form = new FormData();
    Object.entries(input).forEach(([key, value]) => form.append(key, String(value)));
    form.append("cover_image", cover);
    body = form;
  }
  const { data } = id
    ? await api.patch<CreatorSession>(`/sessions/${id}/`, body)
    : await api.post<CreatorSession>("/sessions/", body);
  return data;
}

export const setSessionStatus = (id: number, status: SessionStatus) =>
  api.patch<CreatorSession>(`/sessions/${id}/`, { status }).then((r) => r.data);

export const deleteSession = (id: number) => api.delete(`/sessions/${id}/`);
