import { writtenSummaryThreshold } from "@holler/core";
import type { ComponentProps } from "react";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Plate, PlateRow, PlateStrip } from "@/components/ui/plate";
import { Switch } from "@/components/ui/switch";
import { count } from "@/lib/format";

interface Props extends ComponentProps<"div"> {
  on: boolean;
  canChange: boolean;
  pending?: boolean | undefined;
  error?: string | null | undefined;
  onCheckedChange: (on: boolean) => void;
}

function WrittenSummariesSetting({
  on,
  canChange,
  pending,
  error,
  onCheckedChange,
  ...props
}: Props) {
  return (
    <Plate data-slot="written-summaries-setting" {...props}>
      <PlateRow className="px-5 py-4">
        <Field
          orientation="horizontal"
          disabled={!canChange || pending}
          className="items-start justify-between gap-4"
        >
          <div className="grid gap-1">
            <FieldLabel>AI summaries of written answers</FieldLabel>
            <FieldDescription className="max-w-[60ch]">
              When a question has {count(writtenSummaryThreshold)} or more written answers, notes or
              Other answers, a short summary shows above them. Only the text of the answers goes to
              OpenAI, through Cloudflare. Names never do.
            </FieldDescription>
          </div>
          <Switch checked={on} onCheckedChange={onCheckedChange} />
        </Field>
      </PlateRow>
      {error ? (
        <PlateStrip className="bg-danger text-danger-ink">
          <span>{error}</span>
        </PlateStrip>
      ) : (
        !canChange && (
          <PlateStrip>
            <span>Only owners can turn summaries on or off.</span>
          </PlateStrip>
        )
      )}
    </Plate>
  );
}

export { WrittenSummariesSetting };
