import { describe, expect, it } from "vitest";
import {
  gatewaySummarizer,
  messagesFor,
  type ModelRunner,
  summaryModel,
  textOf,
  withTimeout,
} from "./summarizer";

const request = {
  question: "Anything else?",
  list: "answers" as const,
  answers: ["More snacks", "Less  rain\nplease"],
};

describe("messagesFor", () => {
  it("sends the question and the numbered answers on one line each", () => {
    const [system, user] = messagesFor(request);
    expect(system?.role).toBe("system");
    expect(system?.content).toContain("Never quote an answer");
    expect(user?.content).toBe(
      "Question: Anything else?\n\nTheir answers, 2 in all:\n1. More snacks\n2. Less rain please",
    );
  });

  it("shortens a very long answer", () => {
    const [, user] = messagesFor({ ...request, answers: ["x".repeat(5000)] });
    expect(user?.content.length).toBeLessThan(1600);
  });
});

describe("textOf", () => {
  it("reads a chat completion, a Workers AI reply and plain text", () => {
    expect(textOf({ choices: [{ message: { content: " Most want snacks. " } }] })).toBe(
      "Most want snacks.",
    );
    expect(textOf({ response: "A few mention rain." })).toBe("A few mention rain.");
    expect(textOf("One theme.")).toBe("One theme.");
  });

  it("refuses an empty reply and shortens a long one", () => {
    expect(() => textOf({ choices: [] })).toThrow();
    expect(() => textOf({ response: "   " })).toThrow();
    expect(textOf("y".repeat(3000)).length).toBe(1200);
  });
});

describe("gatewaySummarizer", () => {
  it("calls Luna through the gateway with logging off", async () => {
    const calls: Parameters<ModelRunner["run"]>[] = [];
    const runner: ModelRunner = {
      run(...args) {
        calls.push(args);
        return Promise.resolve({ choices: [{ message: { content: "Snacks, mostly." } }] });
      },
    };
    expect(await gatewaySummarizer(runner).summarize(request)).toBe("Snacks, mostly.");
    expect(calls[0]?.[0]).toBe(summaryModel);
    expect(calls[0]?.[2].gateway).toMatchObject({ id: "default", collectLog: false });
  });
});

describe("withTimeout", () => {
  it("gives up on work that takes too long", async () => {
    await expect(withTimeout(new Promise(() => undefined), 5)).rejects.toThrow("No summary");
    expect(await withTimeout(Promise.resolve(1), 5)).toBe(1);
  });
});
