import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { config, page, profile, renderApp, signedIn } from "./helpers";
import { apiError, mockServer } from "./server";

const stats = {
  total_sessions: 3,
  upcoming_sessions: 2,
  total_bookings: 5,
  upcoming_bookings: 4,
  recent_bookings: [],
};

describe("route protection", () => {
  it("sends anonymous visitors to sign-in and remembers where they were going", async () => {
    mockServer({ "GET /api/config/": [200, config] });
    const { router } = renderApp("/dashboard?tab=past");
    await screen.findByRole("heading", { name: /sign in/i });
    expect(router.state.location.search).toBe("?next=%2Fdashboard%3Ftab%3Dpast");
  });

  it("keeps users out of the creator studio but lets them upgrade", async () => {
    const creator = { ...profile, role: "creator" as const };
    mockServer({
      ...signedIn(),
      "POST /api/profile/become-creator/": [200, creator],
      "GET /api/creator/dashboard/": [200, stats],
      "GET /api/creator/sessions/": [200, page([])],
    });
    const { user } = renderApp("/creator");
    await user.click(await screen.findByRole("button", { name: "Become a creator" }));
    expect(await screen.findByRole("heading", { name: "Creator studio" })).toBeVisible();
    expect(await screen.findByText("Create your first session")).toBeVisible();
  });
});

describe("OAuth callback", () => {
  it("exchanges the code, signs in and goes to the remembered page", async () => {
    sessionStorage.setItem("after-login", "/dashboard");
    const server = mockServer({
      "POST /api/auth/oauth/": [200, { access: "t", user: profile, created: true }],
      "GET /api/bookings/": [200, page([])],
    });
    const { router } = renderApp("/auth/callback/google?code=abc&state=xyz");
    await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard"));
    expect(server.body("POST /api/auth/oauth/")).toEqual({
      provider: "google",
      code: "abc",
      state: "xyz",
    });
    // Tokens must never be written to storage.
    expect(JSON.stringify({ ...localStorage })).not.toContain('"t"');
  });

  it("explains a rejected sign-in", async () => {
    mockServer({ "POST /api/auth/oauth/": [400, apiError("validation_error", "Sign-in expired.")] });
    renderApp("/auth/callback/google?code=abc&state=xyz");
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in expired.");
  });

  it("explains a cancelled sign-in without calling the API", async () => {
    const server = mockServer({});
    renderApp("/auth/callback/google?error=access_denied");
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in was cancelled.");
    expect(server.requests).toHaveLength(0);
  });
});

it("disables Google sign-in until it is configured", async () => {
  mockServer({ "GET /api/config/": [200, { ...config, oauth_providers: [] }] });
  renderApp("/login");
  expect(await screen.findByRole("button", { name: /google/i })).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(/not set up on this server/);
});

it("signs out", async () => {
  mockServer({
    ...signedIn(),
    "GET /api/bookings/": [200, page([])],
    "GET /api/sessions/": [200, page([])],
    "POST /api/auth/logout/": [204],
  });
  const { user } = renderApp("/dashboard");
  await user.click(await screen.findByRole("button", { name: "Sign out" }));
  expect(await screen.findByRole("link", { name: "Sign in" })).toBeVisible();
  expect(localStorage.getItem("has-session")).toBeNull();
});
