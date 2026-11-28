# Data model

The schema is in `packages/core/src/schema`. This page explains the shape and the rules the schema cannot say by itself. Every top-level product table carries `workspace_id`. The tables that hang off a Holler (`questions`, `options`, `recipients`, `viewers`, `responses`, `response_owners`, `answers` and `answer_notes`) do not: they are scoped through `holler_id`, so a service reaches them only after it has loaded the Holler filtered by the context's workspace.

```mermaid
erDiagram
  workspaces ||--o| slack_installations : "has a bot"
  workspaces ||--o{ members : "has"
  workspaces ||--o{ slack_people : "caches"
  workspaces ||--o{ slack_groups : "caches"
  workspaces ||--o{ hollers : "owns"
  workspaces ||--o{ activity : "records"
  user ||--o{ members : "is"
  members ||--o{ hollers : "creates"
  hollers ||--o{ questions : "asks"
  questions ||--o{ options : "offers"
  hollers ||--o{ recipients : "is sent to"
  hollers ||--o{ responses : "collects"
  hollers ||--o{ viewers : "is shared with"
  responses ||--o{ answers : "holds"
  responses ||--o{ answer_notes : "adds"
  responses ||--o| response_owners : "privately belongs to"
  answer_notes }o--|| questions : "goes with"
  answers }o--|| questions : "answers"
  answers }o--o| options : "picks"
```

## Tables

| Table                                                     | One row is                                  | Notes                                                                       |
| --------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------- |
| `workspaces`                                              | A Slack workspace that installed Holler     | Keyed by `slack_team_id`. Holds the plan; only the Polar webhook changes it. `written_summaries` is whether AI summaries are on |
| `slack_installations`                                     | The workspace's bot                         | The token is AES-GCM ciphertext. A reinstall replaces the row               |
| `members`                                                 | A person signed in to Holler in a workspace | Links a Better Auth `user` to a Slack user id. `owner` or `sender`          |
| `slack_people`, `slack_groups`                            | Holler's copy of the Slack directory        | For the picker and names. `search_name` is folded in JavaScript             |
| `directory_syncs`                                         | Where each workspace's directory sync stands | Slack's cursor between steps, so a big workspace syncs over several cron runs |
| `hollers`                                                 | One Holler, from draft to closed            | A draft is a Holler with status `draft`                                     |
| `questions`, `options`                                    | What a Holler asks                          | Synced by id while a draft or scheduled; frozen once sent. One option row per question may be Other (`is_other`), always last |
| `recipients`                                              | One person a Holler went to                 | The completion ledger: invited, answered, reminders, the DM to update       |
| `responses`, `answers`                                    | One person's answers                        | No person on an anonymous Holler                                            |
| `response_owners`                                         | The private link from an anonymous response to its person | Read only by `services/own-answers.ts`; ADR 0003                |
| `answer_notes`                                            | A follow-up note or an Other write-in       | Beside a choice answer, at most one of each kind per question per response  |
| `written_summaries`                                       | An AI summary of one written list on a question | Keyed by question and `list` (`answers`, `notes`, `other`). `answer_count` is the list's length when it was made; a view with another count makes it again. Deleted with its question; ADR 0006 |
| `viewers`                                                 | A person a Holler's results are shared with | Keyed by `slack_user_id`, not member, so a share can wait for someone who has not signed in. `notified_at` claims their Slack message |
| `activity`                                                | One change                                  | Written only by `services/audit.ts`, in the batch that makes the change. `action` is one of `activityActions` in `packages/core/src/activity.ts`, and Settings has a sentence for each |
| `slack_deliveries`                                        | A Slack event or view already handled       | Drops Slack's retries                                                       |
| `user`, `session`, `account`, `apikey`, `jwks`, `oauth_*` | Better Auth                                 | Generated: `pnpm --filter @holler/web auth:schema`. Never edit by hand      |

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> draft: createDraft
  draft --> scheduled: send with a send time
  scheduled --> draft: unschedule
  draft --> live: send now
  scheduled --> live: cron sends it
  live --> closed: close time passes, or the creator closes it
  closed --> [*]
```

Sending is the moment a Holler counts against the monthly limit (`hollers.sent_at`), resolves its audience into `recipients`, and freezes its questions.

## Rules

**Billing events.** `polar_events.id` makes a replayed delivery do nothing, and `occurred_at` lets a late, older event lose to a newer one already applied.

**Whose workspace.** A signed-in person acts in the workspace of their most recent Slack sign-in, or in their oldest membership when Slack gave none.

**Anonymity.** For an anonymous Holler, `responses.slack_user_id` is null and `responses.submitted_at` and `recipients.answered_at` are rounded down to the hour. `recipients.answered_at` is how reminders know who answered. `response_owners` links each anonymous response to its person, so Your answers can show them their own; only `services/own-answers.ts` reads it, and Oxlint's `holler/no-response-owners` refuses it anywhere else ([ADR 0003](adr/0003-anonymous-answers-stay-linked-to-their-person.md)). Results open only at five responses (`anonymousThreshold` in `packages/core/src/results.ts`), and the same gate applies to the web app, the API, MCP, exports and Slack. Written answers on an anonymous Holler come back sorted by what they say, not in arrival order, because arrival order could be matched to when someone was reminded or thanked (`summarize` in `packages/core/src/results.ts`).

**One response per person.** The answer path claims `recipients.answered_at` with a guarded update before it writes the response, so two submits at once produce one response. On a named Holler the partial unique index `responses_one_per_person` backs it up.

**An option answers only its own question.** `answers (question_id, option_id)` is a foreign key to `options (question_id, id)`, and a check makes each answer either an option or text, never both.

**What `answers.text` holds.** A free-text answer's words; a number answer's whole number as its decimal string, such as `"12"` or `"-3"`; a person answer's Slack user id, one `answers` row for each person picked. `recordResponse` checks a number against the question's `number_min` and `number_max`, and a person against `slack_people` for the workspace, before it writes.

**Other and follow-up notes.** A plain choice question with `allowOther` has exactly one option row with `is_other` true, labelled Other and placed after every option the sender wrote. The editor never sends it as an option: `syncQuestions` keeps its id across autosaves and deletes it when Other is turned off. What someone writes beside Other, and the follow-up note after a choice question, are `answer_notes` rows (`kind` is `other` or `note`), because an `answers` row holds an option or text, never both. A follow-up's `follow_up_when` lists option positions, with Other at the last position; null shows it after any answer.

**Repeating pulses.** `hollers.repeat_rule` is `week` or `fortnight`, and every later round's `repeat_of_id` names the first round, so a series is the first round and the rows that point at it. When a round goes live, `goLive` in `services/delivery.ts` schedules the next round as the send's last step (`nextRound` in `services/rounds.ts`): one batch writes the round as a draft, schedules it if the series still repeats and records that, and deletes it if not. When that step fails the send is undone and its Activity taken back. The next round's send time comes from `nextRoundAt` in `packages/core/src/repeats.ts`: the first round's wall-clock day and time in the creator's Slack time zone, plus whole weeks, and never earlier than now, so daylight saving never moves a round and a late send skips the rounds that already passed. The unique index `hollers_round` on `(repeat_of_id, send_at)` backs the exactly-once send claim. `roundColumns` names every `hollers` column as copied to the next round or set for each round, so a new column does not typecheck until someone decides which it is. A round that fails to send goes back to draft like any scheduled Holler, which ends the series until its creator sends it again. `listRounds` reads a series for the Holler page: the newest 26 rounds the reader can see, each with its counts and the average of its first scale question, which an anonymous round keeps closed until it reaches the answer threshold.

**Sharing.** Only a Holler's creator changes who sees its results, in every door (`services/sharing.ts`). A member sees a Holler when they created it, or when it is sent and its `visibility` is `workspace` or a `viewers` row has their Slack user id (`visibleTo` in `services/hollers.ts`); a draft is never shared. Adding a viewer writes the row with `notified_at` set in the same batch, then queues their Slack message; when the queue refuses, `notified_at` is cleared again, and the cron sends any message left unclaimed in the last 24 hours, claiming each with a guarded update first. The message's post key names the viewer's `added_at`, not when it was queued, so a message claimed a second time after a lost queue reply still posts once. Removing a viewer deletes the row; a message already sent stays in their Slack.

**Report links.** `hollers.report_token` is 32 random bytes in base64url, made once the Holler is sent with a guarded update so two clicks make one link. Turning it off clears the column, and a new link is a new token. `GET /api/report/{token}` reads the Holler by token alone, needs no session, and answers `no-store` and `noindex` so a link turned off stops at once. A report passes the results through `withoutNames` in `packages/core/src/results.ts`: no Slack ids beside choices or numbers, no names beside written answers, nothing on who picked a person, and written answers and numbers sorted so their order says nothing about who came first. The people a person question picked stay, because they are the answer. The anonymous gate applies as everywhere.

**Activity.** `services/audit.ts` takes an `ActivityAction`, so a new action does not typecheck until it is added to `activityActions`, and the client's `Record<ActivityAction, …>` of sentences in `components/settings/activity-row.tsx` does not typecheck until it says it in words. `listActivity` in `services/activity.ts` is for owners only and pages 50 rows at a time by `(at, id)`, so rows written in the same millisecond are neither skipped nor repeated. It passes on only a few known fields of `data` (`recipients` as `count`, `from`, `to`, `reason`, `name`, `role`), so a field such as a Polar subscription id never reaches the page.

**Mode.** The mode may change while a Holler is a draft or scheduled. A chase has no questions, so saving a draft as a chase deletes its questions.

**Deleting a workspace.** `services/workspace-deletion.ts` builds one batch: the `workspaces` row first, whose cascades take every table that hangs off it, then the API keys and OAuth grants pinned to its members (`apikey.reference_id` is a user and `oauth_*.reference_id` a member, neither a foreign key), then every user left with no member row. Each statement after the first runs only once the workspace row is gone, so a reinstall that clears `uninstalled_at` while the cron deletes leaves everything in place. A person who is also a member of another workspace keeps their user, sessions and that workspace's keys. A deletion records no Activity, because the Activity goes with the workspace; the Worker logs the workspace id instead. A new table that holds workspace data must cascade from `workspaces` or be added to the batch: `services/workspace-deletion.test.ts` fills every table and fails otherwise.

**Case folding.** SQLite's `lower()` folds ASCII only, so Дієслова and дієслова would differ. Text that is searched is stored folded with `toLocaleLowerCase()` in a `search_*` column. Oxlint (`holler/no-sql-lower`) refuses `lower(` in server SQL. `foldText` in `packages/core/src/search.ts` also takes accents off: NFKD splits é into e and its accent and full-width letters into plain ones, the `PLAIN` map spells the letters NFKD leaves whole (ß, æ, ø, ł and the like), and NFC puts Hangul syllables and kana with their voicing marks back together so Korean and Japanese still match.

**Directory search ranks twice.** SQL cannot fold, so `searchDirectory` in `services/directory.ts` reads up to `CANDIDATES` rows of each kind in a coarse SQL order, and `rankMatches` in `packages/core/src/search.ts` ranks them exactly before the list is cut. The picker ranks with the same function, so the server and the client agree. `lookupDirectory` returns deleted people too, so a chip can still say who it was. `resolveDirectory` sends `CHUNK` terms per D1 batch, two statements each.

**D1 binds at most 100 values in one statement.** Insert rows one per statement inside a batch, never a multi-row `values([...])` that can grow with input. `runBatch` in `apps/web/src/server/batch.ts` takes a list.

**Migrations.** Generate with `pnpm db:generate`, then record with `node scripts/check-migrations.mjs --write`. An applied migration never changes; `pnpm check:migrations` fails if one does.
