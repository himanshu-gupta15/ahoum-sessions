import { expect, test, type Page } from "@playwright/test";

/** The demo flow from the README, in a real browser against the full Docker stack. */

const run = Date.now().toString(36);
const title = `Dawn breathwork ${run}`;

// 1x1 PNG, enough to prove that uploads reach storage and come back through nginx.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function signIn(page: Page, name: string, role?: "teach") {
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  if (role) await page.getByLabel("I want to teach").check();
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(`${name.toLowerCase()}-${run}@example.com`);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(`Welcome, ${name}`)).toBeVisible();
}

test("creator publishes, user books, creator sees the booking", async ({ browser }) => {
  const creator = await (await browser.newContext()).newPage();
  const user = await (await browser.newContext()).newPage();
  const problems: string[] = [];
  for (const page of [creator, user]) {
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
  }

  await test.step("creator signs up with Google and publishes a session", async () => {
    await signIn(creator, "Kabir", "teach");
    await creator.goto("/creator/sessions/new"); // A full load: the session must survive it.
    await creator.getByLabel("Title").fill(title);
    await creator.getByLabel("Description").fill("Three quiet rounds of breathing before breakfast.");
    await creator.getByLabel("Category").selectOption("breathwork");
    await creator.getByLabel("Price (₹)").fill("250");
    const start = new Date(Date.now() + 26 * 3_600_000);
    start.setMinutes(start.getMinutes() - start.getTimezoneOffset());
    await creator.getByLabel("Starts at").fill(start.toISOString().slice(0, 16));
    await creator.getByLabel("Seats").fill("1");
    await creator.getByLabel(/Meeting link/).fill("https://meet.example.com/dawn");
    await creator
      .locator("input[type=file]")
      .setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: PNG });
    await creator.getByRole("button", { name: "Create session" }).click();
    await expect(creator.getByRole("link", { name: title, exact: true })).toBeVisible();
    await expect(creator.getByText("0 of 1 booked")).toBeVisible();
  });

  await test.step("user signs up, finds the session and books it", async () => {
    await signIn(user, "Asha");
    await user.getByRole("searchbox").fill(title);
    await user.getByRole("button", { name: "Search" }).click();
    await expect(user.getByRole("article")).toHaveCount(1);
    const cover = user.getByRole("article").locator("img").first();
    await expect(cover).toHaveAttribute("src", /^\/media\/covers\/.+\.webp$/);
    await expect
      .poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);

    await user.getByRole("article").getByRole("link", { name: title }).click();
    await user.getByRole("button", { name: "Book now" }).click();
    await user.getByRole("button", { name: "Confirm booking" }).click();
    await user.getByRole("link", { name: "View booking" }).click();
    const details = user.getByRole("dialog", { name: "Booking details" });
    await expect(details.getByText("Confirmed")).toBeVisible();
    await expect(details.getByRole("link", { name: "Join session" })).toHaveAttribute(
      "href",
      "https://meet.example.com/dawn",
    );
    await details.getByRole("button", { name: "Close" }).click();
    await expect(user.getByRole("listitem").filter({ hasText: title })).toBeVisible();
  });

  await test.step("the session is sold out, and users cannot enter the studio", async () => {
    await user.goto(`/?search=${encodeURIComponent(title)}`);
    await expect(user.getByRole("article").getByText("Fully booked")).toBeVisible();
    await user.goto("/creator");
    await expect(user.getByRole("button", { name: "Become a creator" })).toBeVisible();
  });

  await test.step("creator sees the booking, then deletes the session", async () => {
    await creator.reload();
    await expect(creator.getByText("1 of 1 booked")).toBeVisible();
    await creator.getByRole("button", { name: "Bookings", exact: true }).click();
    await expect(creator.getByRole("row").filter({ hasText: "Asha" })).toContainText(title);
    await creator.getByRole("button", { name: "Sessions", exact: true }).click();
    await creator.getByRole("button", { name: `Delete ${title}` }).click();
    await expect(creator.getByRole("dialog")).toContainText("1 booking will be cancelled");
    await creator.getByRole("button", { name: "Delete session" }).click();
    await expect(creator.getByText("Create your first session")).toBeVisible();
  });

  await test.step("the cancelled booking moves to the user's past bookings", async () => {
    await user.goto("/dashboard?tab=past");
    await expect(user.getByRole("listitem").filter({ hasText: title })).toContainText("Cancelled");
    await user.getByRole("button", { name: "Sign out" }).click();
    await expect(user.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
    await user.goto("/dashboard");
    await expect(user).toHaveURL(/\/login\?next=%2Fdashboard/);
  });

  expect(problems).toEqual([]);
});
