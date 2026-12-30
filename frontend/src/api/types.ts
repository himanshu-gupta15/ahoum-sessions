export type Role = "user" | "creator";
export type Provider = "google";

export interface AppConfig {
  oauth_providers: Provider[];
  payments_enabled: boolean;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Profile {
  id: number;
  email: string;
  name: string;
  bio: string;
  role: Role;
  avatar_url: string | null;
  providers: Provider[];
  created_at: string;
}

export interface Creator {
  id: number;
  name: string;
  bio: string;
  avatar_url: string | null;
}

export type Category = "meditation" | "yoga" | "breathwork" | "sound" | "astrology" | "coaching";
export type SessionStatus = "draft" | "open" | "closed";
export type Availability =
  | "available"
  | "sold_out"
  | "closed"
  | "draft"
  | "in_progress"
  | "ended";

interface SessionSummary {
  id: number;
  title: string;
  category: Category;
  category_label: string;
  cover_image: string | null;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  creator: Creator;
}

export interface Session extends SessionSummary {
  description: string;
  price: string;
  capacity: number;
  seats_left: number;
  status: SessionStatus;
  availability: Availability;
}

export interface SessionDetail extends Session {
  my_booking_id: number | null;
}

export interface CreatorSession extends Session {
  booked_count: number;
  meeting_url: string;
}

export type BookingStatus = "pending" | "confirmed" | "completed" | "cancelled" | "expired";

export interface Checkout {
  key_id: string;
  order_id: string;
  amount: number;
  currency: string;
}

export interface Booking {
  id: number;
  session: SessionSummary & { is_deleted: boolean };
  status: BookingStatus;
  amount: string;
  can_cancel: boolean;
  meeting_url: string;
  checkout: Checkout | null;
  payment_status: "created" | "paid" | "refund_pending" | "refunded" | null;
  expires_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string;
  created_at: string;
}

export interface CreatorBooking {
  id: number;
  attendee: { id: number; name: string; email: string; avatar_url: string | null };
  session: { id: number; title: string; starts_at: string };
  status: BookingStatus;
  amount: string;
  created_at: string;
  cancel_reason: string;
}

export interface CreatorStats {
  total_sessions: number;
  upcoming_sessions: number;
  total_bookings: number;
  upcoming_bookings: number;
  recent_bookings: CreatorBooking[];
}
