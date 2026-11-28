import { signInAs } from "./a11y";
import { expect, test } from "./fixtures";

const TITLE = "Offsite: which dates work?";
const PROMPT = "Anything we should plan around?";

test("a summary follows the workspace setting without a reload", async ({ page }) => {
  await signInAs(page, "lead");
  const state = await (await page.request.get("/api/dev/state")).json();
  const offsite = state.hollers.find((h: { title: string }) => h.title === TITLE);
  const holler = await (await page.request.get(`/api/hollers/${offsite.id}`)).json();
  const [weeks, where, text] = holler.questions;
  for (const slackUserId of offsite.waiting) {
    const answered = await page.request.post("/api/dev/answer", {
      data: {
        hollerId: offsite.id,
        slackUserId,
        response: {
          answers: [
            { questionId: weeks.id, optionIds: [weeks.options[0].id] },
            { questionId: where.id, optionIds: [where.options[0].id] },
            { questionId: text.id, text: `Plan around ${slackUserId}'s week.` },
          ],
        },
      },
    });
    expect(answered.status()).toBe(201);
  }

  const summary = page
    .getByRole("region", { name: PROMPT })
    .getByRole("heading", { name: /^Summary/ });
  const toggle = page.getByRole("switch", { name: "AI summaries of written answers" });
  const openSettings = async () => {
    await page.getByRole("button", { name: /, account$/ }).click();
    await page.getByRole("menuitem", { name: "Settings" }).click();
  };

  await page.goto("/");
  await page.getByRole("link", { name: TITLE }).first().click();
  await expect(summary).toBeVisible();

  await openSettings();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.goBack();
  await expect(page.getByRole("region", { name: PROMPT })).toBeVisible();
  await expect(summary).toHaveCount(0);

  await openSettings();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.goBack();
  await expect(summary).toBeVisible();
});
