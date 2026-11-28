import type { ComponentProps } from "react";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/cn";

interface Props extends ComponentProps<"div"> {
  variant?: "panel" | "plain" | undefined;
  pending?: boolean | undefined;
}

function WrittenSummary({ variant = "panel", pending, className, children, ...props }: Props) {
  const Heading = variant === "panel" ? "h4" : "h5";
  return (
    <div
      data-slot="written-summary"
      aria-busy={pending || undefined}
      className={cn(
        variant === "panel"
          ? "mb-2 rounded-control bg-well px-4 py-3"
          : "border-edge border-b pt-1 pb-3",
        className,
      )}
      {...props}
    >
      <Heading className="flex items-center gap-2 text-ink-2 text-sm">
        Summary
        <Chip variant="tint">
          <span aria-hidden>AI</span>
          <span className="sr-only">, written by AI</span>
        </Chip>
      </Heading>
      <p className={cn("mt-1.5 text-pretty", pending && "text-muted")}>
        {pending ? "Writing a summary of these answers." : children}
      </p>
    </div>
  );
}

export { WrittenSummary };
