import { api } from "./client";
import type { BookingScope } from "./bookings";
import type { CreatorBooking, CreatorSession, CreatorStats, Paginated } from "./types";

export const getStats = () => api.get<CreatorStats>("/creator/dashboard/").then((r) => r.data);

export const listMySessions = (page = 1) =>
  api
    .get<Paginated<CreatorSession>>("/creator/sessions/", { params: { page } })
    .then((r) => r.data);

export const getMySession = (id: string) =>
  api.get<CreatorSession>(`/creator/sessions/${id}/`).then((r) => r.data);

export const listReceivedBookings = (params: {
  scope?: BookingScope;
  session?: number;
  page?: number;
}) =>
  api.get<Paginated<CreatorBooking>>("/creator/bookings/", { params }).then((r) => r.data);
