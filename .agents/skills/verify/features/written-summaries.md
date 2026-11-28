# Written summaries

Once a list of written answers on a question holds 10 or more, the Holler page and its report link show a short summary above it, headed **Summary** with an **AI** chip. An owner turns summaries off for the workspace in Settings. `components/results/written-summary.tsx` draws it; `services/written-summaries.ts` makes and keeps it; `server/ai/summarizer.ts` calls the model in production. With `DEV_ROUTES=true` a fake writes "A stand-in summary of N answers", so driving it never calls OpenAI ([ADR 0006](../../../../docs/adr/0006-written-summaries-through-ai-gateway.md)).

## Reach

Home, then the live **Offsite: which dates work?** survey. Its seeded free-text question has 7 answers, so the recipe answers for the 4 people still waiting first.

## Drive

[`written-summaries.mjs`](written-summaries.mjs) as `lead`: answer for the four waiting people, open the survey and read the summary on **Anything we should plan around?**, turn summaries off in Settings and check the page shows none, turn them back on, then open the report link without a session and read the summary there.

## End state

`GET /api/hollers/<id>/summaries` → one summary, `list` `answers`, `answerCount` 11. `/api/dev/state` → `activity` has `summaries.turned_off` and `summaries.turned_on` from `web`. With summaries off the endpoint answers `[]`. `GET /api/report/<token>/summaries` answers the same summary without a session.

## Gotchas

- The page asks for summaries after the results load, so the summary arrives a moment after the bars. While it is being written, a muted line says so.
- A summary is kept until the list's count changes, so the fourth answer makes it again on the next view.
