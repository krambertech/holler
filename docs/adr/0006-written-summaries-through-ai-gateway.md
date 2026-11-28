---
status: accepted
date: 2026-11-28
---

# Written summaries go to GPT-6 Luna through AI Gateway, with no names

When a question has 10 or more written answers, notes or Other answers, Holler asks GPT-6 Luna (`openai/gpt-6-luna`) for a short summary. The request goes through Cloudflare AI Gateway on the Worker's `AI` binding, billed through Unified Billing. The request holds the question and the text of the answers, and nothing that identifies a person. The summary is stored per question and per list with the answer count it was made from. It is made again on the first view after that count changes.

## Context

Kateryna asked for a summary at the top of long lists of written answers ([DECISIONS.md](../../DECISIONS.md), Written summaries). This is the first time Holler sends answer text to a company other than Cloudflare and Slack, and anonymous answers are among that text. [ADR 0003](0003-anonymous-answers-stay-linked-to-their-person.md) promises that no one in the workspace can tell who wrote an anonymous answer. A summary must not undo that promise by quoting an answer or describing its writer.

## Considered options

- **GPT-6 Luna through AI Gateway on the `AI` binding:** accepted, by Kateryna. The Worker holds no provider key. Billing and rate limits sit in the Cloudflare account the Worker already runs in. A summary costs about $0.0003. Unified Billing logs each request's metadata and cost even with logging off, but not its bodies. Holler also sets `collectLog: false`.
- **Claude Haiku through the Anthropic API:** not chosen; Kateryna chose Luna. It would also need a new Worker secret and a second vendor's bill.
- **A model on Workers AI (`@cf/…`):** not chosen. Answer text would stay with Cloudflare, and nobody compared its summaries with Luna's.
- **Make the summary on every answer, in the queue:** rejected. Most new answers would trigger a summary nobody reads. Making it on read costs one model call per change in the count that someone actually views.

## Consequences

- `services/written-summaries.ts` is the only code that calls the model, through the `Summarizer` in `server/ai/`. The request carries the prompt and the answers' `text` and nothing from `slackUserId`. An anonymous Holler's answers arrive in the alphabetical order `summarize()` gives them. `written-summaries.test.ts` checks that no Slack user id or person's name reaches the summarizer, on an anonymous Holler and on one that is not.
- The instructions tell the model to report themes and rough counts, never to quote an answer, and to treat answers as data, not instructions. A model can still ignore that. The label says AI wrote the summary, and the answers stay right under it.
- Summaries stay behind the anonymous threshold: `resultsFor` gives a gated Holler no lists, so it gets no summary.
- `written_summaries` is deleted with its question, so a Holler's deletion and a workspace deletion take its summaries with them.
- Only production calls the model. Where `DEV_ROUTES` is true (local development, tests and pull request previews), a fake summarizer writes a fixed summary, so made-up data never reaches OpenAI and no test spends money.
- OpenAI now processes answer text. The site has no privacy page yet; the first one lists OpenAI, through Cloudflare, as a subprocessor. An owner can turn summaries off for the workspace in Settings. When off, Holler sends nothing and shows no stored summary.
- Before the first deploy, the Cloudflare account needs AI Gateway credits for Unified Billing and a gateway named `default`. [operations.md](../operations.md) has the steps.
