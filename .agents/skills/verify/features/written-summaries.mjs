export const title = "Written summaries";
export const persona = "lead";

const TITLE = "Offsite: which dates work?";
const PROMPT = "Anything we should plan around?";

export default async function drive({ page, step, api, post, expect }) {
  const state = await api("/api/dev/state");
  const offsite = state.hollers.find((h) => h.title === TITLE && h.status === "live");
  const question = page.getByRole("region", { name: PROMPT });
  const summary = question.getByRole("heading", { name: /^Summary/ });

  await step("Answers for the four people waiting bring the written answers to 11", async () => {
    const holler = await api(`/api/hollers/${offsite.id}`);
    const [weeks, where, text] = holler.questions;
    const said = [
      "The flights from Berlin are cheaper in March.",
      "I cannot travel the week of the 17th.",
      "Somewhere with a quiet room for calls.",
      "Vegetarian food matters to me.",
    ];
    for (const [i, slackUserId] of offsite.waiting.entries()) {
      await post("/api/dev/answer", {
        hollerId: offsite.id,
        slackUserId,
        response: {
          answers: [
            { questionId: weeks.id, optionIds: [weeks.options[0].id] },
            { questionId: where.id, optionIds: [where.options[0].id] },
            { questionId: text.id, text: said[i % said.length] },
          ],
        },
      });
    }
    const results = await api(`/api/hollers/${offsite.id}/results`);
    const written = results.questions.find((q) => q.prompt === PROMPT).texts.length;
    expect(written).toBe(11);
    return { written };
  });

  await step("The page shows a summary above the written answers", async () => {
    await page
      .getByRole("region", { name: /^Live \d+$/ })
      .getByRole("link", { name: TITLE })
      .click();
    await expect(summary).toBeVisible();
    await question.scrollIntoViewIfNeeded();
    await expect(summary).toHaveAccessibleName(/written by AI/);
    await expect(question.getByText("A stand-in summary of 11 answers.")).toBeVisible();
    const stored = await api(`/api/hollers/${offsite.id}/summaries`);
    expect(stored.summaries).toEqual([
      expect.objectContaining({ list: "answers", answerCount: 11 }),
    ]);
    return { summaries: stored.summaries };
  });

  await step("Turning summaries off in Settings hides them", async () => {
    await page.goto("/settings");
    const toggle = page.getByRole("switch", { name: "AI summaries of written answers" });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    const stored = await api(`/api/hollers/${offsite.id}/summaries`);
    expect(stored.summaries).toEqual([]);
    const after = await api("/api/dev/state");
    expect(after.activity).toContainEqual(
      expect.objectContaining({ action: "summaries.turned_off", via: "web" }),
    );
    await page.goto(`/hollers/${offsite.id}`);
    await expect(question.getByRole("listitem").first()).toBeVisible();
    await question.scrollIntoViewIfNeeded();
    await expect(summary).toHaveCount(0);
    return { summaries: stored.summaries };
  });

  await step("Turned back on, the report link shows the summary without a session", async () => {
    await page.goto("/settings");
    const toggle = page.getByRole("switch", { name: "AI summaries of written answers" });
    await toggle.click();
    await expect(toggle).toBeChecked();
    const { reportUrl } = await post(`/api/hollers/${offsite.id}/report-link`, {});
    const path = new URL(reportUrl).pathname;
    const origin = new URL(page.url()).origin;
    const outside = await page.context().browser().newContext();
    const stranger = await outside.newPage();
    try {
      await stranger.goto(`${origin}${path}`);
      const there = stranger.getByRole("region", { name: PROMPT });
      await expect(there.getByRole("heading", { name: /^Summary/ })).toBeVisible();
      await there.scrollIntoViewIfNeeded();
      await expect(there.getByText("A stand-in summary of 11 answers.")).toBeVisible();
      const body = await (await stranger.request.get(`${origin}/api${path}/summaries`)).json();
      expect(body.summaries).toHaveLength(1);
      return { report: body.summaries };
    } finally {
      await outside.close();
    }
  });
}
