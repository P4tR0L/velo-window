import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface PasswordToggleProps {
  visible: boolean;
  onToggle: () => void;
}

export function PasswordToggle({ visible, onToggle }: PasswordToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "absolute top-1/2 right-0 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-lg",
        "text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors",
        "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
      )}
      aria-label={visible ? "Hide password" : "Show password"}
    >
      {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );
}
