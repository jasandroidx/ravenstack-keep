import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full bg-panel-2 ring-1 ring-line transition data-[state=checked]:bg-fire/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fire",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-bone transition data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}
