import { Toggle } from "@/core/ui/toggle";
import { cn } from "@/core/util/utils";
import { Pin } from "lucide-react";

export const PinToggle = ({
  className,
  pinned,
  value,
  onPin,
  ...props
}: React.ComponentProps<typeof Toggle> & {
  pinned: boolean;
  onPin: (pin: boolean) => void;
}) => {
  return (
    <Toggle
      {...props}
      className={cn("", className)}
      pressed={pinned}
      onPressedChange={onPin}
    >
      {pinned ? <Pin fill="currentColor" /> : <Pin />}
    </Toggle>
  );
};
