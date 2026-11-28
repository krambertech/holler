import type { RespondPerson, RespondQuestion } from "@holler/core";
import { Check, ListChecks, Lock, RotateCcw } from "lucide-react";
import { useState } from "react";
import { AnswerQuestion } from "@/components/respond/answer-question";
import { RespondFooter } from "@/components/respond/respond-footer";
import { AnonymousNote, RespondHeader } from "@/components/respond/respond-header";
import { RespondState } from "@/components/respond/respond-state";
import { Button } from "@/components/ui/button";
import { Plate } from "@/components/ui/plate";
import { ProgressBar } from "@/components/ui/progress";
import { type DraftAnswer, emptyAnswer } from "@/lib/respond";
import { Variants } from "../frame";
import type { Group } from "./types";

const about = {
  title: "Offsite planning",
  senderName: "Mira Novak",
  senderSlackUserId: "U0LEAD",
  senderAvatarUrl: null,
};

const base: Omit<RespondQuestion, "id" | "type" | "prompt" | "options"> = {
  style: "plain",
  description: "",
  required: true,
  maxChoices: null,
  followUp: null,
  lowLabel: null,
  highLabel: null,
  numberMin: null,
  numberMax: null,
};

const options = (labels: string[], other = false) => [
  ...labels.map((label, position) => ({ id: `o${position}`, position, label, isOther: false })),
  ...(other ? [{ id: "other", position: labels.length, label: "Other", isOther: true }] : []),
];

const examples: { label: string; note?: string; question: RespondQuestion }[] = [
  {
    label: "Single choice, with Other and a follow-up after some answers",
    note: "Pick Tallinn or Other: the note opens under the answer. Other opens its own box and takes focus.",
    question: {
      ...base,
      id: "where",
      type: "single",
      prompt: "Where would you rather go?",
      options: options(["Lisbon", "Tallinn", "Riga"], true),
      followUp: { prompt: "What makes it the right place?", onlyAfter: [1, 3] },
    },
  },
  {
    label: "Multiple choice with a pick limit",
    note: "At the limit the rest wait until one is unticked; the hint says why.",
    question: {
      ...base,
      id: "weeks",
      type: "multi",
      prompt: "Which weeks work for you?",
      description: "All in spring 2027.",
      options: options(["8 March", "15 March", "22 March", "29 March"]),
      maxChoices: 2,
    },
  },
  {
    label: "Numbered scale",
    note: "One row of numbers, the words for each end under them.",
    question: {
      ...base,
      id: "tired",
      type: "single",
      style: "scale",
      prompt: "How tired are you of offsites?",
      options: options(["1", "2", "3", "4", "5"]),
      lowLabel: "Not at all",
      highLabel: "Very",
    },
  },
  {
    label: "Scale of 0 to 10",
    note: "Past six numbers, a phone shows two rows so each number keeps a thumb-sized target.",
    question: {
      ...base,
      id: "recommend",
      type: "single",
      style: "scale",
      prompt: "How likely are you to recommend the offsite?",
      options: options(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]),
      lowLabel: "Not at all likely",
      highLabel: "Extremely likely",
    },
  },
  {
    label: "Worded scale",
    note: "One row while every step fits on one line; otherwise the steps stack, as on a phone.",
    question: {
      ...base,
      id: "good",
      type: "single",
      style: "scale",
      prompt: "The last offsite was a good use of time.",
      options: options(["Strongly disagree", "Disagree", "Neither", "Agree", "Strongly agree"]),
    },
  },
  {
    label: "Short worded scale",
    question: {
      ...base,
      id: "often",
      type: "single",
      style: "scale",
      prompt: "How often do you work from the office?",
      options: options(["Never", "Sometimes", "Often"]),
    },
  },
  {
    label: "Yes or no",
    question: {
      ...base,
      id: "fly",
      type: "single",
      style: "binary",
      prompt: "Will you fly?",
      options: options(["Yes", "No"]),
    },
  },
  {
    label: "A long list, searched",
    note: "Past 12 options the list becomes a search.",
    question: {
      ...base,
      id: "city",
      type: "single",
      prompt: "Which office are you in?",
      options: options(
        Array.from({ length: 30 }, (_, i) => `Office ${i + 1}`),
        true,
      ),
    },
  },
  {
    label: "Number",
    question: {
      ...base,
      id: "nights",
      type: "number",
      prompt: "How many nights can you stay?",
      options: [],
      numberMin: 1,
      numberMax: 7,
    },
  },
  {
    label: "Person",
    note: "A search over the workspace's Slack directory.",
    question: {
      ...base,
      id: "who",
      type: "person",
      prompt: "Who should plan it?",
      options: [],
      maxChoices: 2,
    },
  },
  {
    label: "Free text, optional",
    question: {
      ...base,
      id: "else",
      type: "text",
      prompt: "Anything else we should know?",
      required: false,
      options: [],
    },
  },
];

const weeks = examples[1]?.question as RespondQuestion;

const team: RespondPerson[] = ["Mira Kask", "Tom Okafor", "Marta Kowalska", "Jun Watanabe"].map(
  (name, i) => ({ slackUserId: `U${i}`, name, avatarUrl: null }),
);

const searchPeople = async (query: string) =>
  team.filter((p) => p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

function Demo({ question, error }: { question: RespondQuestion; error?: string | undefined }) {
  const [value, setValue] = useState<DraftAnswer>(emptyAnswer);
  return (
    <Plate className="w-full max-w-2xl px-5 py-8 sm:px-11">
      <AnswerQuestion
        question={question}
        number={2}
        value={value}
        onValueChange={setValue}
        error={error}
        searchPeople={searchPeople}
      />
    </Plate>
  );
}

function JustSent() {
  const [play, setPlay] = useState(0);
  return (
    <div className="flex w-full max-w-xl flex-col items-end gap-3">
      <RespondState
        key={play}
        className="w-full"
        tone="answered"
        arrive
        icon={<Check strokeWidth={2.5} />}
        title="Your answers are in"
        holler={about}
        description="Thank you. Mira sees them with everyone else's."
        action={
          <Button size="lg">
            <ListChecks />
            See my answers
          </Button>
        }
      />
      <Button size="sm" variant="ghost" onClick={() => setPlay(play + 1)}>
        <RotateCcw />
        Play again
      </Button>
    </div>
  );
}

export const answering: Group = {
  slug: "answering",
  title: "Answering",
  lede: "The web form at /respond, for a Holler Slack cannot show. Every question on one sheet, each drawn for its type, with the same rules and words as the server. The person answering needs no account.",
  entries: [
    {
      slug: "answer-question",
      name: "AnswerQuestion",
      source: "components/respond/answer-question.tsx",
      covers: [
        "OptionRadios",
        "OptionChecks",
        "OtherText",
        "Reveal",
        "OptionSearch",
        "PeoplePicker",
        "NumberScale",
        "WordScale",
        "YesNo",
      ],
      note: "One question on the web form, drawn as the editor draws it. A problem Send finds is said in recordResponse's words, with an alert icon, just above the answers; the number stays grey and no control turns red. A person question picks people as chips, as the editor's audience field does. Picking Other turns its row into the box for their own answer. Hints such as Pick up to 3 close the question. A worded scale runs in one row only while every word fits on one line.",
      Demo: () => (
        <Variants
          stack
          items={[
            ...examples.map((example) => ({
              label: example.label,
              note: example.note,
              render: () => <Demo question={example.question} />,
            })),
            {
              label: "Needs an answer",
              render: () => <Demo question={weeks} error="This question needs an answer." />,
            },
          ]}
        />
      ),
    },
    {
      slug: "respond-header",
      name: "RespondHeader, AnonymousNote",
      source: "components/respond/respond-header.tsx",
      note: "The top of the sheet: who sent it, the title, their note and when it closes, centred like an invitation. An anonymous Holler adds a tinted line saying what the sender sees. Compact above the thank-you and closed states.",
      Demo: () => (
        <Variants
          stack
          items={[
            {
              label: "Open",
              render: () => (
                <Plate className="w-full max-w-2xl">
                  <RespondHeader
                    holler={about}
                    description="Two minutes, so we can **book the place** this week."
                    closes="Closes Friday at 18:00"
                  />
                </Plate>
              ),
            },
            {
              label: "Anonymous",
              render: () => (
                <Plate className="w-full max-w-2xl">
                  <RespondHeader holler={about} closes="Closes Friday at 18:00" />
                  <AnonymousNote senderName={about.senderName} />
                </Plate>
              ),
            },
            {
              label: "Compact",
              render: () => (
                <Plate className="w-full max-w-xl">
                  <RespondHeader compact holler={about} />
                </Plate>
              ),
            },
          ]}
        />
      ),
    },
    {
      slug: "respond-footer",
      name: "RespondFooter",
      source: "components/respond/respond-footer.tsx",
      note: "The sheet's last row: the count and Send. It stays at the bottom of the window while there is more of the sheet below, square-cornered, and rounds off with the sheet at the end. After a refused Send it says how many questions still need an answer, in red with an alert icon.",
      Demo: () => (
        <Variants
          stack
          items={[
            {
              label: "Counting",
              render: () => (
                <Plate className="w-full max-w-2xl overflow-visible">
                  <RespondFooter
                    description={<ProgressBar className="mt-2 max-w-64" value={3 / 8} />}
                    action={<Button variant="primary">Send answers</Button>}
                  >
                    3 of 8 answered
                  </RespondFooter>
                </Plate>
              ),
            },
            {
              label: "Refused",
              render: () => (
                <Plate className="w-full max-w-2xl overflow-visible">
                  <RespondFooter
                    tone="danger"
                    action={<Button variant="primary">Send answers</Button>}
                  >
                    2 questions still need an answer.
                  </RespondFooter>
                </Plate>
              ),
            },
          ]}
        />
      ),
    },
    {
      slug: "respond-state",
      name: "RespondState",
      source: "components/respond/respond-state.tsx",
      note: "When there is nothing to answer: after sending, after the close, or with a link that does not work. A glyph in the state's colour, one sentence of what happened, and the Holler it is about.",
      Demo: () => (
        <Variants
          stack
          items={[
            {
              label: "Thank-you, just sent",
              note: "Plays once, only right after sending. A reload shows it still.",
              render: () => <JustSent />,
            },
            {
              label: "Closed",
              render: () => (
                <RespondState
                  className="w-full max-w-xl"
                  tone="closed"
                  icon={<Lock strokeWidth={2} />}
                  title="This Holler has closed"
                  holler={about}
                  description="It stopped taking answers on Friday at 18:00."
                />
              ),
            },
            {
              label: "A link that does not work",
              note: "No Holler to name, so no header: a drawing from the set instead of the glyph.",
              render: () => (
                <RespondState
                  className="w-full max-w-xl"
                  drawing="locked"
                  title="This link does not work"
                  description="It may have been changed on the way. Open the Holler again from your message in Slack."
                />
              ),
            },
            {
              label: "A Holler that was deleted",
              render: () => (
                <RespondState
                  className="w-full max-w-xl"
                  drawing="search"
                  title="This Holler is gone"
                  description="Whoever sent it deleted it, so there is nothing to answer."
                />
              ),
            },
          ]}
        />
      ),
    },
  ],
};
