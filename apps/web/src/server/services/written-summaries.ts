import { type SummaryList, summaryLists, type WrittenSummary } from "@holler/core";
import { and, eq } from "@holler/core/db";
import { FakeSummarizer } from "../ai/fake";
import { gatewaySummarizer, type ModelRunner, type Summarizer } from "../ai/summarizer";
import { type Db, schema } from "../db";
import { devRoutesEnabled } from "../env";
import { activityOf, recordChange } from "./audit";
import { type ServiceContext, ServiceError } from "./context";
import { requireOwner } from "./members";
import { resultsFor } from "./responses";
import { reportHoller } from "./sharing";

const { writtenSummaries, questions, workspaces } = schema;

const madeAtOnce = 4;

export function summarizerFor(env: { AI: Ai; DEV_ROUTES: string }): Summarizer {
  if (devRoutesEnabled(env)) return new FakeSummarizer();
  return gatewaySummarizer(env.AI as unknown as ModelRunner);
}

interface Wanted {
  questionId: string;
  question: string;
  list: SummaryList;
  answers: string[];
}

export async function writtenSummariesFor(
  ctx: ServiceContext,
  summarizer: Summarizer,
  hollerId: string,
): Promise<WrittenSummary[]> {
  if (!(await summariesOn(ctx))) return [];
  const results = await resultsFor(ctx, hollerId);
  if (results.state === "gated") return [];
  const wanted: Wanted[] = results.questions.flatMap((question) =>
    summaryLists(question).map(({ list, answers }) => ({
      questionId: question.id,
      question: question.prompt,
      list,
      answers: answers.map((answer) => answer.text),
    })),
  );
  if (wanted.length === 0) return [];
  const stored = await ctx.db
    .select({
      questionId: writtenSummaries.questionId,
      list: writtenSummaries.list,
      answerCount: writtenSummaries.answerCount,
      text: writtenSummaries.text,
    })
    .from(writtenSummaries)
    .innerJoin(questions, eq(questions.id, writtenSummaries.questionId))
    .where(eq(questions.hollerId, hollerId));
  const summaries: WrittenSummary[] = [];
  for (let start = 0; start < wanted.length; start += madeAtOnce) {
    const group = wanted.slice(start, start + madeAtOnce);
    const made = await Promise.all(
      group.map((want) => {
        const kept = stored.find((s) => s.questionId === want.questionId && s.list === want.list);
        if (kept?.answerCount === want.answers.length) return Promise.resolve(kept);
        return makeSummary(ctx, summarizer, want);
      }),
    );
    for (const summary of made) if (summary) summaries.push(summary);
  }
  return summaries;
}

async function makeSummary(
  ctx: ServiceContext,
  summarizer: Summarizer,
  want: Wanted,
): Promise<WrittenSummary | null> {
  let text: string;
  try {
    text = await summarizer.summarize({
      question: want.question,
      list: want.list,
      answers: want.answers,
    });
  } catch (error) {
    console.warn("A written summary failed; the next view tries again.", error);
    return null;
  }
  const row = {
    questionId: want.questionId,
    list: want.list,
    answerCount: want.answers.length,
    text,
  };
  await ctx.db
    .insert(writtenSummaries)
    .values({ ...row, madeAt: ctx.now() })
    .onConflictDoUpdate({
      target: [writtenSummaries.questionId, writtenSummaries.list],
      set: { answerCount: row.answerCount, text, madeAt: ctx.now() },
    });
  return row;
}

export async function reportWrittenSummaries(
  db: Db,
  summarizer: Summarizer,
  token: string,
  now: Date,
): Promise<WrittenSummary[]> {
  const { holler, ctx } = await reportHoller(db, token, now);
  return writtenSummariesFor(ctx, summarizer, holler.id);
}

async function summariesOn(ctx: ServiceContext): Promise<boolean> {
  const workspace = await ctx.db.query.workspaces.findFirst({
    columns: { writtenSummaries: true },
    where: eq(workspaces.id, ctx.workspaceId),
  });
  return workspace?.writtenSummaries ?? false;
}

export async function setWrittenSummaries(
  ctx: ServiceContext,
  on: boolean,
): Promise<{ writtenSummaries: boolean }> {
  await requireOwner(ctx, "Only an owner can turn summaries on or off. Ask an owner to do it.");
  const workspace = await ctx.db.query.workspaces.findFirst({
    columns: { writtenSummaries: true },
    where: eq(workspaces.id, ctx.workspaceId),
  });
  if (!workspace) throw new ServiceError("not_found", "This workspace no longer exists.");
  if (workspace.writtenSummaries === on) return { writtenSummaries: on };
  await recordChange(
    ctx,
    activityOf(ctx, {
      action: on ? "summaries.turned_on" : "summaries.turned_off",
      subjectType: "workspace",
      subjectId: ctx.workspaceId,
    }),
    ctx.db
      .update(workspaces)
      .set({ writtenSummaries: on })
      .where(and(eq(workspaces.id, ctx.workspaceId), eq(workspaces.writtenSummaries, !on))),
  );
  return { writtenSummaries: on };
}
