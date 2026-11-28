import type { SummaryRequest, Summarizer } from "./summarizer";

export class FakeSummarizer implements Summarizer {
  readonly requests: SummaryRequest[] = [];
  failing = false;

  summarize(request: SummaryRequest): Promise<string> {
    this.requests.push(request);
    if (this.failing) return Promise.reject(new Error("The fake summarizer was told to fail."));
    return Promise.resolve(
      `A stand-in summary of ${request.answers.length} answers. Production asks the model; this copy never leaves Holler.`,
    );
  }
}
