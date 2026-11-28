import { writtenSummaryThreshold } from "@holler/core";
import { eq } from "@holler/core/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FakeSummarizer } from "../ai/fake";
import { type Db, schema } from "../db";
import { testDb } from "../test-db";
import { emptyDatabase } from "../test-delivery";
import { makeLive, workspaceFixture } from "./fixtures";
import { createDraft } from "./hollers";
import { recordResponse } from "./responses";
import {
  reportWrittenSummaries,
  setWrittenSummaries,
  writtenSummariesFor,
} from "./written-summaries";

let db: Db;
let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, raw, dispose } = await testDb()));
afterAll(() => dispose());
beforeEach(() => emptyDatabase(raw));

const NOW = new Date("2026-11-28T10:00:00Z");
const people = Array.from({ length: 14 }, (_, i) => `URECIPIENT${i + 10}`);
const words = ["pears", "apples", "kiwis", "figs", "plums", "limes", "dates", "melons"];

async function setup({ anonymous = false } = {}) {
  const fixture = await workspaceFixture(db, NOW);
  const holler = await createDraft(fixture.ctx, {
    mode: "survey",
    title: "Offsite",
    anonymous,
    questions: [
      {
        type: "single",
        prompt: "Where?",
        options: [{ label: "Lisbon" }, { label: "Tallinn" }],
        followUp: { prompt: "Why?" },
      },
      { type: "text", prompt: "Anything else?" },
    ],
  });
  await makeLive(db, holler.id, people, NOW);
  const [where, text] = holler.questions;
  let answered = 0;
  const answer = async (slackUserId: string) => {
    const said = `${words[answered % words.length]} please`;
    answered += 1;
    await recordResponse(
      { ...fixture.ctx, actor: { via: "slack", recipientSlackUserId: slackUserId } },
      {
        hollerId: holler.id,
        slackUserId,
        via: "slack_modal",
        response: {
          answers: [
            {
              questionId: where?.id ?? "",
              optionIds: [where?.options[0]?.id ?? ""],
              note: `because of ${said}`,
            },
            { questionId: text?.id ?? "", text: said },
          ],
        },
      },
    );
  };
  const answerAll = async (count: number) => {
    for (const slackUserId of people.slice(answered, count)) await answer(slackUserId);
  };
  return { ...fixture, holler, answerAll };
}

const stored = () => db.select().from(schema.writtenSummaries);

describe("writtenSummariesFor", () => {
  it("makes nothing until a list holds the threshold", async () => {
    const { ctx, holler, answerAll } = await setup();
    await answerAll(writtenSummaryThreshold - 1);
    const summarizer = new FakeSummarizer();
    expect(await writtenSummariesFor(ctx, summarizer, holler.id)).toEqual([]);
    expect(summarizer.requests).toEqual([]);
  });

  it("summarises each list that reached the threshold, and sends no person", async () => {
    const { ctx, holler, answerAll } = await setup();
    await answerAll(writtenSummaryThreshold);
    const summarizer = new FakeSummarizer();
    const summaries = await writtenSummariesFor(ctx, summarizer, holler.id);
    expect(summaries.map((s) => s.list).sort()).toEqual(["answers", "notes"]);
    expect(summaries.every((s) => s.answerCount === writtenSummaryThreshold)).toBe(true);
    expect(summarizer.requests).toHaveLength(2);
    const sent = JSON.stringify(summarizer.requests);
    for (const id of [...people, "ULEAD"]) expect(sent).not.toContain(id);
    expect(sent).not.toContain("Person ");
    expect(await stored()).toHaveLength(2);
  });

  it("keeps a summary until the count changes, then makes it again", async () => {
    const { ctx, holler, answerAll } = await setup();
    await answerAll(writtenSummaryThreshold);
    const summarizer = new FakeSummarizer();
    await writtenSummariesFor(ctx, summarizer, holler.id);
    await writtenSummariesFor(ctx, summarizer, holler.id);
    expect(summarizer.requests).toHaveLength(2);
    await answerAll(writtenSummaryThreshold + 1);
    const again = await writtenSummariesFor(ctx, summarizer, holler.id);
    expect(summarizer.requests).toHaveLength(4);
    expect(again.every((s) => s.answerCount === writtenSummaryThreshold + 1)).toBe(true);
    expect((await stored()).map((s) => s.answerCount)).toEqual([
      writtenSummaryThreshold + 1,
      writtenSummaryThreshold + 1,
    ]);
  });

  it("sends an anonymous Holler's answers in alphabetical order and no person", async () => {
    const { ctx, holler, answerAll } = await setup({ anonymous: true });
    await answerAll(writtenSummaryThreshold);
    const summarizer = new FakeSummarizer();
    await writtenSummariesFor(ctx, summarizer, holler.id);
    const answers = summarizer.requests.find((r) => r.list === "answers")?.answers ?? [];
    expect(answers).toEqual([...answers].sort());
    const sent = JSON.stringify(summarizer.requests);
    for (const id of [...people, "ULEAD"]) expect(sent).not.toContain(id);
  });

  it("shows nothing when the model fails, stores nothing, and tries again next view", async () => {
    const { ctx, holler, answerAll } = await setup();
    await answerAll(writtenSummaryThreshold);
    const summarizer = new FakeSummarizer();
    summarizer.failing = true;
    expect(await writtenSummariesFor(ctx, summarizer, holler.id)).toEqual([]);
    expect(await stored()).toEqual([]);
    summarizer.failing = false;
    expect(await writtenSummariesFor(ctx, summarizer, holler.id)).toHaveLength(2);
  });

  it("answers the report link with the same summaries", async () => {
    const { ctx, holler, answerAll } = await setup();
    await answerAll(writtenSummaryThreshold);
    const token = "t".repeat(43);
    await db
      .update(schema.hollers)
      .set({ reportToken: token })
      .where(eq(schema.hollers.id, holler.id));
    const summarizer = new FakeSummarizer();
    const fromReport = await reportWrittenSummaries(db, summarizer, token, NOW);
    expect(fromReport.map((s) => s.list).sort()).toEqual(["answers", "notes"]);
    expect(await writtenSummariesFor(ctx, summarizer, holler.id)).toEqual(fromReport);
  });
});

describe("setWrittenSummaries", () => {
  const actions = (workspaceId: string) =>
    db
      .select({ action: schema.activity.action })
      .from(schema.activity)
      .where(eq(schema.activity.subjectId, workspaceId));

  it("turns summaries off, so nothing is sent or shown, and records it once", async () => {
    const { ctx, holler, answerAll } = await setup();
    await answerAll(writtenSummaryThreshold);
    await setWrittenSummaries(ctx, false);
    await setWrittenSummaries(ctx, false);
    const summarizer = new FakeSummarizer();
    expect(await writtenSummariesFor(ctx, summarizer, holler.id)).toEqual([]);
    expect(summarizer.requests).toEqual([]);
    await setWrittenSummaries(ctx, true);
    expect(await writtenSummariesFor(ctx, summarizer, holler.id)).toHaveLength(2);
    expect((await actions(ctx.workspaceId)).map((a) => a.action)).toEqual([
      "summaries.turned_off",
      "summaries.turned_on",
    ]);
  });

  it("refuses a sender", async () => {
    const { ctx } = await setup();
    await db
      .update(schema.members)
      .set({ role: "sender" })
      .where(eq(schema.members.workspaceId, ctx.workspaceId));
    await expect(setWrittenSummaries(ctx, false)).rejects.toMatchObject({ code: "forbidden" });
  });
});
