import { Button } from "@/core/ui/button";
import { isTypingTarget } from "@/core/dnd/keyboardTarget";
import { X } from "lucide-react";
import { useEffect } from "react";

export type SceneShortcut = {
  /** Rendered as separate keycaps. */
  keys: string[];
  description: string;
};

export type SceneShortcutGroup = {
  title: string;
  shortcuts: SceneShortcut[];
};

const Keycap = ({ children }: { children: string }) => (
  <kbd className="rounded border border-foreground/20 bg-foreground/10 px-1.5 py-0.5 font-mono text-[0.6875rem] leading-none text-foreground">
    {children}
  </kbd>
);

/**
 * A 3D view's shortcuts over its canvas, on `?` (matched on `e.key`: which physical key prints
 * it is the layout's business). Part of the view rather than a registry dialog, so it goes away
 * with the view it documents. `active` false (a hidden tab) leaves the keys alone.
 */
export const ShortcutsSheet = ({
  groups,
  open,
  onOpenChange,
  active = true,
}: {
  groups: readonly SceneShortcutGroup[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active?: boolean;
}) => {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target as { tagName?: string; isContentEditable?: boolean } | null)) return;
      if (e.key === "?") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        // Claimed only while open, and then whole: one press, one step.
        e.preventDefault();
        e.stopImmediatePropagation();
        onOpenChange(false);
      }
    };
    // Capture: the app's `SelectionBox` stops every Escape on `document`.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [active, open, onOpenChange]);

  if (!open) return null;

  return (
    // z-50 clears the page's own title overlay at z-40; a click outside the card closes it.
    <div
      className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-background/50 p-6"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="max-h-full w-full max-w-lg overflow-y-auto rounded-lg border border-background/10 bg-background/60 p-4 backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-foreground">Keyboard shortcuts</h2>
          <Button
            variant="outline"
            size="xs"
            className="h-7 w-7 bg-background p-0"
            onClick={() => onOpenChange(false)}
            title="Close"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <div key={group.title} className="flex flex-col gap-1">
              <div className="text-xs font-semibold text-foreground/70">{group.title}</div>
              {group.shortcuts.map((shortcut) => (
                <div key={shortcut.description} className="flex items-center justify-between gap-4 py-0.5">
                  <span className="text-xs text-muted-foreground">{shortcut.description}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {shortcut.keys.map((key) => (
                      <Keycap key={key}>{key}</Keycap>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
