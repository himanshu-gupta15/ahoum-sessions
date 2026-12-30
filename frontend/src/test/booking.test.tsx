import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Booking } from "../api/types";
import { config, page, renderApp, session, signedIn } from "./helpers";
import { apiError, mockServer } from "./server";

const booking: Booking = {
  id: 31,
  session: { ...session, is_deleted: false },
  status: "confirmed",
  amount: "0.00",
  can_cancel: true,
  meeting_url: "https://meet.example.com/x",
  checkout: null,
  payment_status: null,
  expires_at: null,
  cancelled_at: null,
  cancel_reason: "",
  created_at: "2026-01-01T00:00:00Z",
};
const base = { "GET /api/config/": [200, config] as [number, unknown] };

describe("catalog", () => {
  it("lists sessions and filters through the API", async () => {
    const server = mockServer({ ...base, "GET /api/sessions/": [200, page([session])] });
    const { user, router } = renderApp("/");
    expect(await screen.findByRole("article")).toHaveTextContent("Evening breathwork");
    await user.click(screen.getByRole("button", { name: "Yoga" }));
    await waitFor(() => expect(server.requests.at(-1)?.config.params).toEqual({ category: "yoga", page: 1 }));
    expect(router.state.location.search).toBe("?category=yoga");
  });

  it("shows an empty state and an error state with retry", async () => {
    let healthy = false;
    mockServer({ ...base, "GET /api/sessions/": () => (healthy ? [200, page([])] : [500]) });
    const { user } = renderApp("/?search=zzz");
    expect(await screen.findByRole("alert")).toHaveTextContent(/went wrong/);
    healthy = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No sessions match these filters")).toBeVisible();
  });
});

describe("booking", () => {
  it("asks anonymous visitors to sign in first", async () => {
    mockServer({ ...base, "GET /api/sessions/7/": [200, session] });
    const { user, router } = renderApp("/sessions/7");
    await user.click(await screen.findByRole("button", { name: "Book now" }));
    expect(router.state.location.pathname + router.state.location.search).toBe(
      "/login?next=/sessions/7",
    );
  });

  it("books after confirmation", async () => {
    const server = mockServer({
      ...base,
      ...signedIn(),
      "GET /api/sessions/7/": [200, session],
      "POST /api/bookings/": [201, booking],
    });
    const { user } = renderApp("/sessions/7");
    await user.click(await screen.findByRole("button", { name: "Book now" }));
    expect(server.count("POST /api/bookings/")).toBe(0);
    await user.click(screen.getByRole("button", { name: "Confirm booking" }));
    expect(await screen.findByRole("heading", { name: "You're booked" })).toBeVisible();
    expect(server.body("POST /api/bookings/")).toEqual({ session: 7 });
  });

  it("shows the reason when the seat is gone", async () => {
    mockServer({
      ...base,
      ...signedIn(),
      "GET /api/sessions/7/": [200, session],
      "POST /api/bookings/": [409, apiError("sold_out", "This session is fully booked.")],
    });
    const { user } = renderApp("/sessions/7");
    await user.click(await screen.findByRole("button", { name: "Book now" }));
    await user.click(screen.getByRole("button", { name: "Confirm booking" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This session is fully booked.");
  });

  it("offers no booking button when unavailable or already booked", async () => {
    mockServer({
      ...base,
      "GET /api/sessions/7/": [200, { ...session, availability: "sold_out", seats_left: 0 }],
      "GET /api/sessions/8/": [200, { ...session, id: 8, my_booking_id: 31 }],
    });
    const { router } = renderApp("/sessions/7");
    expect(await screen.findByText(/every seat is taken/i)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Book now" })).toBeNull();
    await router.navigate("/sessions/8");
    expect(await screen.findByRole("link", { name: "View your booking" })).toBeVisible();
  });

  it("cancels only after confirmation", async () => {
    const server = mockServer({
      ...base,
      ...signedIn(),
      "GET /api/bookings/": [200, page([booking])],
      "PATCH /api/bookings/31/cancel/": [200, { ...booking, status: "cancelled" }],
    });
    const { user } = renderApp("/dashboard");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(server.count("PATCH /api/bookings/31/cancel/")).toBe(0);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel booking" }),
    );
    await waitFor(() => expect(server.count("PATCH /api/bookings/31/cancel/")).toBe(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
