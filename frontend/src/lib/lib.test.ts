import { describe, expect, it } from "vitest";
import { formatDuration, formatPrice, toLocalInput } from "./format";
import { rememberDestination, safePath, takeDestination } from "./redirect";

describe("safePath", () => {
  it.each(["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "", null])(
    "rejects %s",
    (path) => expect(safePath(path)).toBe("/"),
  );
  it("keeps internal paths, and hands them out once", () => {
    rememberDestination("/sessions/7?x=1");
    expect(takeDestination()).toBe("/sessions/7?x=1");
    expect(takeDestination()).toBe("/");
  });
});

describe("formatting", () => {
  it("formats prices", () => {
    expect(formatPrice("0.00")).toBe("Free");
    expect(formatPrice("1499.00")).toBe("₹1,499");
  });
  it("formats durations", () => {
    expect([30, 60, 90].map(formatDuration)).toEqual(["30 min", "1 hr", "1 hr 30 min"]);
  });
  it("round-trips local date inputs", () => {
    const iso = "2099-05-01T12:30:00.000Z";
    expect(new Date(toLocalInput(iso)).toISOString()).toBe(iso);
  });
});
