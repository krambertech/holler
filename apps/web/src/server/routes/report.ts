import { Hono } from "hono";
import type { AppEnv } from "../app";
import { getReport } from "../services/sharing";
import { reportWrittenSummaries, summarizerFor } from "../services/written-summaries";

export const reportRoutes = new Hono<AppEnv>()
  .get("/:token", async (c) => {
    const report = await getReport(c.get("db"), c.req.param("token"), c.get("now")());
    c.header("cache-control", "no-store");
    c.header("x-robots-tag", "noindex");
    return c.json(report);
  })
  .get("/:token/summaries", async (c) => {
    const summaries = await reportWrittenSummaries(
      c.get("db"),
      summarizerFor(c.env),
      c.req.param("token"),
      c.get("now")(),
    );
    c.header("cache-control", "no-store");
    c.header("x-robots-tag", "noindex");
    return c.json({ summaries });
  });
