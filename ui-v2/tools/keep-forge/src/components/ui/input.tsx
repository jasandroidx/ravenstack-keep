import { cn } from "@/lib/utils";

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-md border border-line bg-ink px-3 text-sm text-bone outline-none placeholder:text-muted/70 focus:border-ember",
        className,
      )}
      {...props}
    />
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5 text-xs text-muted">
      <span className="font-medium tracking-wide text-bone/80">{label}</span>
      {children}
    </label>
  );
}
