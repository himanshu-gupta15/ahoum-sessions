import { api } from "./client";
import type { Booking, Paginated } from "./types";

export type BookingScope = "active" | "past";

export const createBooking = (session: number) =>
  api.post<Booking>("/bookings/", { session }).then((r) => r.data);

export const listBookings = (scope: BookingScope, page = 1) =>
  api.get<Paginated<Booking>>("/bookings/", { params: { scope, page } }).then((r) => r.data);

export const getBooking = (id: string | number) =>
  api.get<Booking>(`/bookings/${id}/`).then((r) => r.data);

export const cancelBooking = (id: number) =>
  api.patch<Booking>(`/bookings/${id}/cancel/`).then((r) => r.data);

export const verifyPayment = (
  id: number,
  result: { razorpay_payment_id: string; razorpay_signature: string },
) => api.post<Booking>(`/bookings/${id}/verify-payment/`, result).then((r) => r.data);
