import { expectAccessible, signInAs } from "./a11y";
import { expect, test } from "./fixtures";

test("a lead starts a Holler from the start screen", async ({ page }) => {
  await signInAs(page, "lead");
  await page.getByRole("link", { name: "New holler" }).click();
  await expect(page.getByRole("heading", { name: "What do you want to ask?" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Survey/ })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: /^Weekly pulse/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Write a pulse" })).toBeAttached();
  await expect(page.getByRole("button", { name: "New pulse" })).toBeVisible();
  await expect(page.getByLabel("Question 1", { exact: true })).toHaveValue("How was your week?");
  await expect(page.getByText("Slack DM")).toBeVisible();
  await page.getByRole("button", { name: "Why people answer here" }).click();
  await expect(page.getByText(/answer it there with a tap/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expectAccessible(page);
});

test("a lead writes a survey, it saves as a draft, and Send names what is missing", async ({
  page,
}) => {
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?mode=survey");
  await expect(page.getByRole("heading", { level: 1, name: "Write a survey" })).toBeAttached();

  await page.getByRole("textbox", { name: "Title" }).fill("Q1 planning");
  await page.getByRole("button", { name: "Single choice" }).click();
  await page.getByLabel("Question 1", { exact: true }).fill("Which bet should we make first?");
  await page.getByLabel("Question 1, option 1").fill("Faster onboarding");
  await page.getByLabel("Question 1, option 2").fill("Billing clean-up");

  await expect(page).toHaveURL(/draft=hol_/);
  await expect(page.getByText("Draft saved")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Question 1", { exact: true })).toHaveValue(
    "Which bet should we make first?",
  );

  await expect(page.getByRole("region", { name: "Audience" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Anonymous" })).toBeVisible();
  await page.getByRole("button", { name: "More for this draft" }).click();
  await page.getByRole("menuitem", { name: "Tags" }).click();
  const tags = page.getByRole("dialog", { name: "Tags" });
  await tags.getByRole("combobox", { name: "Add a tag" }).fill("planning,q1");
  await tags.getByRole("combobox", { name: "Add a tag" }).press("Enter");
  await expect(tags.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([
    "planning",
    "q1",
  ]);
  await expectAccessible(page);
  await tags.getByRole("button", { name: "Done" }).click();

  await page
    .locator('[data-slot="send-bar"]')
    .getByRole("button", { name: "Send", exact: true })
    .click();
  const send = page.getByRole("dialog", { name: "Send “Q1 planning”" });
  await expect(send.getByRole("switch", { name: "Reminders" })).toBeChecked();
  await expectAccessible(page);
  await send.getByRole("button", { name: "Send", exact: true }).click();
  await expect(send).toBeHidden();
  await expect(page.getByText("Choose who to send it to.").first()).toBeVisible();
  await expectAccessible(page);
});

test("a draft on Home opens in the editor", async ({ page }) => {
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?mode=pulse");
  await page.getByRole("button", { name: "Free text" }).click();
  await page.getByLabel("Question 1", { exact: true }).fill("What is your one focus this week?");
  await expect(page).toHaveURL(/draft=hol_/);
  await expect(page.getByText("Draft saved")).toBeVisible();
  const id = new URL(page.url()).searchParams.get("draft");

  await page.goto(`/hollers/${id}`);
  await expect(page).toHaveURL(new RegExp(`/new\\?draft=${id}`));
  await expect(page.getByLabel("Question 1", { exact: true })).toHaveValue(
    "What is your one focus this week?",
  );
});

test("leaving the editor straight after typing keeps the draft", async ({ page }) => {
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?mode=survey");
  await page.getByRole("textbox", { name: "Title" }).fill("Left in a hurry");
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/hollers") && r.request().method() === "POST",
  );
  await page.getByRole("link", { name: "Your hollers" }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  const { id } = (await response.json()) as { id: string };
  const draft = await page.request.get(`/api/hollers/${id}`);
  expect(((await draft.json()) as { title: string }).title).toBe("Left in a hurry");
});

test("a first save that lands while the page is leaving never pulls the sender back", async ({
  page,
}) => {
  let releaseSave = () => {};
  const saveHeld = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  let releaseHome = () => {};
  const homeHeld = new Promise<void>((resolve) => {
    releaseHome = resolve;
  });
  await page.route("**/api/hollers", async (route) => {
    if (route.request().method() === "POST") await saveHeld;
    return route.fallback();
  });
  await signInAs(page, "lead", "/new?mode=survey");
  await page.route(/routes\/_app\/index\.tsx/, async (route) => {
    await homeHeld;
    return route.fallback();
  });
  await page.getByRole("textbox", { name: "Title" }).fill("Left before it saved");
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/hollers") && r.request().method() === "POST",
  );
  await page.getByRole("link", { name: "Your hollers" }).click();
  await expect(page).toHaveURL(/\/$/);
  releaseSave();
  const response = await saved;
  expect(response.status()).toBe(201);
  releaseHome();
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  const { id } = (await response.json()) as { id: string };
  const draft = await page.request.get(`/api/hollers/${id}`);
  expect(((await draft.json()) as { title: string }).title).toBe("Left before it saved");
});

test("Schedule asks for the day and time, and a draft is deleted from its menu", async ({
  page,
}) => {
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?mode=survey");
  await page.getByRole("textbox", { name: "Title" }).fill("To be deleted");
  await expect(page).toHaveURL(/draft=hol_/);

  await page.getByRole("button", { name: "More ways to send" }).click();
  await page.getByRole("menuitem", { name: "Schedule…" }).click();
  const schedule = page.getByRole("dialog", { name: "Schedule “To be deleted”" });
  await expect(schedule.getByRole("combobox", { name: "Time zone" })).toBeVisible();
  await expect(schedule.getByRole("button", { name: "Schedule" })).toBeVisible();
  await schedule.getByRole("button", { name: "Cancel" }).click();
  await expect(schedule).toBeHidden();

  await page.getByRole("button", { name: "More for this draft" }).click();
  await page.getByRole("menuitem", { name: "Delete draft" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete draft" }).click();
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await expect(page.getByText("To be deleted")).toHaveCount(0);
});

test("a list opened inside the send dialog leaves the page behind it where it was", async ({
  page,
}) => {
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?template=retro");
  await expect(page).toHaveURL(/draft=hol_/);
  await page.getByRole("button", { name: "More ways to send" }).click();
  await page.getByRole("menuitem", { name: "Schedule…" }).click();
  const dialog = page.getByRole("dialog", { name: "Schedule “Retro”" });
  await expect(dialog).toBeVisible();
  const before = await page.evaluate(() => window.scrollY);
  await dialog.getByRole("combobox", { name: "Closes" }).click();
  await expect(page.getByRole("option", { name: "After 1 week" })).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test("a dialog's pinned title and buttons never cover its fields", async ({ page }, info) => {
  test.skip(
    info.project.name !== "chromium",
    "On a phone the dialog is a sheet with no pinned header",
  );
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?mode=pulse");
  await page.getByRole("button", { name: "More for this draft" }).click();
  await page.getByRole("menuitem", { name: "Tags" }).click();
  const dialog = page.getByRole("dialog", { name: "Tags" });
  await expect(dialog.getByRole("combobox", { name: "Add a tag" })).toBeVisible();
  const box = async (slot: string) =>
    (await page.locator(`[data-slot="${slot}"]`).boundingBox()) ?? { y: 0, height: 0 };
  const header = await box("dialog-header");
  const field = await box("holler-editor-tags-field");
  const footer = await box("dialog-footer");
  expect(header.y + header.height).toBeLessThanOrEqual(field.y);
  expect(field.y + field.height).toBeLessThanOrEqual(footer.y);
});

test("the fields written in place on the page show no focus outline", async ({ page }) => {
  await signInAs(page, "lead");
  await expect(page.getByRole("heading", { name: "Your hollers" })).toBeVisible();
  await page.goto("/new?mode=survey");
  await page.getByRole("button", { name: "Single choice" }).click();
  await page.getByRole("button", { name: "More for question 1" }).click();
  await page.getByRole("menuitem", { name: "Add description" }).click();
  const fields = [
    page.getByLabel("Description for question 1"),
    page.getByRole("textbox", { name: "Question 1", exact: true }),
    page.getByRole("textbox", { name: "Title" }),
    page.getByRole("textbox", { name: "Intro" }),
  ];
  for (const field of fields) {
    await field.focus();
    await expect(field).toHaveCSS("outline-style", "none");
  }
});
