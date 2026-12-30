import { fireEvent, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { profile, renderApp, signedIn } from "./helpers";
import { apiError, mockServer } from "./server";

const creator = { ...profile, role: "creator" as const };

it("validates a new session before sending it, then shows API errors on the field", async () => {
  const server = mockServer({
    ...signedIn(creator),
    "POST /api/sessions/": [
      400,
      apiError("validation_error", "Choose a time in the future.", {
        starts_at: ["Choose a time in the future."],
      }),
    ],
  });
  const { user } = renderApp("/creator/sessions/new");
  await user.click(await screen.findByRole("button", { name: "Create session" }));
  expect(await screen.findByText("Use at least 4 characters.")).toBeVisible();
  expect(screen.getByText("Choose a category.")).toBeVisible();
  expect(screen.getByLabelText("Title")).toHaveAttribute("aria-invalid", "true");
  expect(server.count("POST /api/sessions/")).toBe(0);

  await user.type(screen.getByLabelText("Title"), "Sunrise yoga");
  await user.type(screen.getByLabelText("Description"), "Gentle stretches to begin the day.");
  await user.selectOptions(screen.getByLabelText("Category"), "yoga");
  await user.clear(screen.getByLabelText("Price (₹)"));
  await user.type(screen.getByLabelText("Price (₹)"), "250");
  fireEvent.change(screen.getByLabelText("Starts at"), { target: { value: "2020-01-01T10:00" } });
  await user.click(screen.getByRole("button", { name: "Create session" }));

  expect(await screen.findByText("Choose a time in the future.")).toBeVisible();
  expect(server.body("POST /api/sessions/")).toMatchObject({
    title: "Sunrise yoga",
    price: 250,
    starts_at: new Date("2020-01-01T10:00").toISOString(),
  });
});

it("updates the profile everywhere after saving", async () => {
  const server = mockServer({
    ...signedIn(),
    "PATCH /api/profile/": [200, { ...profile, name: "Asha R" }],
  });
  const { user } = renderApp("/dashboard?tab=profile");
  const name = await screen.findByLabelText("Name");
  await user.clear(name);
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText("Enter your name.")).toBeVisible();
  await user.type(name, "Asha R");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("link", { name: /Asha R, profile/ })).toBeVisible();
  expect(server.body("PATCH /api/profile/")).toEqual({ name: "Asha R", bio: "" });
});
