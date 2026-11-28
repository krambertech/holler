import { CircleAlert } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

interface Props extends ComponentProps<"div"> {
  children: ReactNode;
  description?: ReactNode | undefined;
  tone?: "neutral" | "danger" | undefined;
  action: ReactNode;
}

function RespondFooter({
  children,
  description,
  tone = "neutral",
  action,
  className,
  ...props
}: Props) {
  const end = useRef<HTMLDivElement>(null);
  const [resting, setResting] = useState(true);

  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) =>
      setResting(Boolean(entry?.isIntersecting)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div
        data-slot="respond-footer"
        data-resting={resting || undefined}
        className={cn(
          "sticky bottom-0 z-(--z-sticky) flex flex-wrap items-center gap-x-3 gap-y-2.5 border-divider border-t bg-plate ps-5 pe-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-[border-radius] duration-200 ease-(--ease-out) sm:ps-11 sm:pe-4",
          resting ? "rounded-b-plate" : "rounded-none",
          className,
        )}
        {...props}
      >
        <div className="grid min-w-0 flex-1 basis-44 leading-snug" aria-live="polite">
          <span
            className={cn(
              "flex min-w-0 items-start gap-1.5 text-pretty font-normal tabular",
              tone === "danger" ? "text-danger-ink" : "text-ink",
            )}
          >
            {tone === "danger" && <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
            <span className="min-w-0">{children}</span>
          </span>
          {description && (
            <span className="truncate text-muted text-sm tabular">{description}</span>
          )}
        </div>
        <div className="flex grow justify-end sm:grow-0 max-sm:*:grow">{action}</div>
      </div>
      <div ref={end} aria-hidden className="-mt-px h-px" />
    </>
  );
}

export { RespondFooter };
