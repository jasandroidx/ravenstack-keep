import { cn } from "@/lib/utils";

const tones = {
  ember: "bg-ember/15 text-ember-2 ring-ember/30",
  fire: "bg-fire/10 text-fire ring-fire/30",
  bone: "bg-panel-2 text-muted ring-line",
  danger: "bg-danger/10 text-danger ring-danger/30",
} as const;

export function Badge({
  tone = "bone",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ring-1", tones[tone], className)}
      {...props}
    />
  );
}
