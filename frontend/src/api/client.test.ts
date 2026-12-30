import { describe, expect, it, vi } from "vitest";
import { apiError, mockServer } from "../test/server";
import { api, setAccessToken, setSessionLostHandler } from "./client";
import { errorMessage, fieldErrors } from "./errors";

const REFRESH = "POST /api/auth/token/refresh/";

describe("expired access tokens", () => {
  it("refreshes once for concurrent requests, then retries them", async () => {
    const server = mockServer({
      [REFRESH]: [200, { access: "new" }],
      "GET /api/bookings/": (config) =>
        config.headers.Authorization === "Bearer new" ? [200, "ok"] : [401],
    });
    setAccessToken("old");
    const replies = await Promise.all([api.get("/bookings/"), api.get("/bookings/")]);
    expect(replies.map((reply) => reply.data)).toEqual(["ok", "ok"]);
    expect(server.count(REFRESH)).toBe(1);
  });

  it("signs the user out when the refresh token is rejected", async () => {
    const lost = vi.fn();
    setSessionLostHandler(lost);
    mockServer({ [REFRESH]: [401], "GET /api/bookings/": [401] });
    setAccessToken("old");
    await expect(api.get("/bookings/")).rejects.toThrow();
    expect(lost).toHaveBeenCalledOnce();
  });

  it("keeps the user signed in when the refresh fails for another reason", async () => {
    const lost = vi.fn();
    setSessionLostHandler(lost);
    mockServer({ [REFRESH]: [502], "GET /api/bookings/": [401] });
    setAccessToken("old");
    await expect(api.get("/bookings/")).rejects.toThrow();
    expect(lost).not.toHaveBeenCalled();
  });

  it("does not loop when the retried request is refused too", async () => {
    const server = mockServer({ [REFRESH]: [200, { access: "new" }], "GET /api/x/": [401] });
    setAccessToken("old");
    await expect(api.get("/x/")).rejects.toThrow();
    expect(server.count("GET /api/x/")).toBe(2);
  });
});

describe("error messages", () => {
  const failWith = async (status: number, body?: unknown) => {
    mockServer({ "GET /api/x/": [status, body] });
    return api.get("/x/").catch((error: unknown) => error);
  };

  it("uses the API's message and field details", async () => {
    const error = await failWith(400, apiError("validation_error", "Too short.", { title: ["Too short."] }));
    expect(errorMessage(error)).toBe("Too short.");
    expect(fieldErrors(error)).toEqual({ title: "Too short." });
  });

  it("copes with non-JSON replies from the proxy", async () => {
    expect(errorMessage(await failWith(413, "<html>"))).toMatch(/5 MB/);
    expect(errorMessage(await failWith(500, "<html>"))).toMatch(/went wrong/);
  });
});
