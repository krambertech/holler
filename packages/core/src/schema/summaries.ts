import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { questions } from "./hollers";

export const writtenSummaries = sqliteTable(
  "written_summaries",
  {
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    list: text("list", { enum: ["answers", "notes", "other"] }).notNull(),
    answerCount: integer("answer_count").notNull(),
    text: text("text").notNull(),
    madeAt: integer("made_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.questionId, t.list] })],
);
