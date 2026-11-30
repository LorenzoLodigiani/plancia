import { cn } from "@/lib/utils";

/**
 * The mark of Plancia (D18): a lowercase p whose bowl is the window of a ship's bridge, the sea in its
 * lower half. Monochrome; the status colours belong to the interface, not to the mark.
 */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" aria-hidden="true" className={className}>
      <path d="M8.25 30.5V5.25H16.5a8.75 8.75 0 0 1 0 17.5H8.25" strokeWidth="2.5" />
      <path d="M8.25 14H25.25a8.75 8.75 0 0 1-8.75 8.75H8.25z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** The mark on a dark square, as in the favicon: where the app shows its name. */
export function MarkBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex size-7 shrink-0 items-center justify-center rounded-sm bg-foreground text-background", className)}>
      <Mark className="size-5" />
    </span>
  );
}
