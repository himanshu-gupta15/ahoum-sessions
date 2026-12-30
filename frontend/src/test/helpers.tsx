import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { Profile, SessionDetail } from "../api/types";
import { AuthProvider } from "../context/AuthProvider";
import { routes } from "../routes";

export const profile: Profile = {
  id: 1,
  email: "asha@example.com",
  name: "Asha Rao",
  bio: "",
  role: "user",
  avatar_url: null,
  providers: ["google"],
  created_at: "2026-01-01T00:00:00Z",
};

export const session: SessionDetail = {
  id: 7,
  title: "Evening breathwork",
  description: "A calm hour of guided breathing.",
  category: "breathwork",
  category_label: "Breathwork",
  cover_image: null,
  price: "0.00",
  starts_at: "2099-05-01T12:00:00Z",
  ends_at: "2099-05-01T13:00:00Z",
  duration_minutes: 60,
  capacity: 10,
  seats_left: 8,
  status: "open",
  availability: "available",
  creator: { id: 2, name: "Kabir", bio: "", avatar_url: null },
  my_booking_id: null,
};

export const config = { oauth_providers: ["google"], payments_enabled: false };
export const page = <T,>(results: T[]) => ({
  count: results.length,
  next: null,
  previous: null,
  results,
});

/** Replies that restore a signed-in session on start-up. */
export const signedIn = (user: Profile = profile): Record<string, [number, unknown]> => {
  localStorage.setItem("has-session", "1");
  return {
    "POST /api/auth/token/refresh/": [200, { access: "token-1" }],
    "GET /api/auth/me/": [200, user],
  };
};

/** Render the whole app at a URL. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return { router, user: userEvent.setup() };
}
