import {
  activityQuerySchema,
  deleteWorkspaceInputSchema,
  memberRoleInputSchema,
  writtenSummariesInputSchema,
} from "@holler/core";
import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import type { AppEnv } from "../app";
import { listActivity } from "../services/activity";
import { listMembers, setMemberRole } from "../services/members";
import { deleteWorkspace } from "../services/workspace-deletion";
import { workspaceSettings } from "../services/workspaces";
import { setWrittenSummaries } from "../services/written-summaries";
import { requireMember } from "./context";

/** Settings: the workspace and its members. Billing and API keys bring their own routes. */
export const settingsRoutes = new Hono<AppEnv>()
  .get("/workspace", async (c) => c.json(await workspaceSettings(requireMember(c))))
  .delete("/workspace", sValidator("json", deleteWorkspaceInputSchema), async (c) => {
    await deleteWorkspace(requireMember(c), c.env, c.req.valid("json"));
    return c.json({ ok: true as const });
  })
  .put("/workspace/summaries", sValidator("json", writtenSummariesInputSchema), async (c) =>
    c.json(await setWrittenSummaries(requireMember(c), c.req.valid("json").on)),
  )
  .get("/members", async (c) => c.json({ members: await listMembers(requireMember(c)) }))
  .get("/activity", sValidator("query", activityQuerySchema), async (c) =>
    c.json(await listActivity(requireMember(c), c.req.valid("query"))),
  )
  .put("/members/:id/role", sValidator("json", memberRoleInputSchema), async (c) =>
    c.json(await setMemberRole(requireMember(c), c.req.param("id"), c.req.valid("json").role)),
  );
