import { reportError } from "@/core/notify";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/core/ui/alert-dialog";
import { Button } from "@/core/ui/button";
import { Loader2 } from "lucide-react";
import * as React from "react";
import { useTabId } from "./TabContext";

/**
 * A page with work that is not saved yet keeps its tab from closing unasked. Closing it (×,
 * ⌘W, Close, Close others, the page's own close) asks first; closing the window or quitting
 * asks natively (`beforeunload`, answered by main's `UnloadGuard`).
 */
export type CloseGuard = {
  /** What would be lost, in a sentence. */
  description: string;
  /** Save first. Resolves true once saved; false (or a throw) keeps the tab open. */
  save?: () => Promise<boolean>;
  /** Save on close without asking (the page saves by itself): asked only when that save fails. */
  autoSave?: boolean;
  /** "Close without saving" was chosen: drop the work, so nothing saves it on the way out. */
  discard?: () => void;
};

type Entry = { tab: string; read: () => CloseGuard | null };

/** Which tabs hold unsaved work, as their pages declare it. One per window, in `TabsProvider`. */
export const createCloseGuards = () => {
  const entries = new Set<Entry>();
  const listeners = new Set<() => void>();
  let version = 0;
  const changed = () => {
    version++;
    listeners.forEach((listener) => listener());
  };
  return {
    register(tab: string, read: () => CloseGuard | null) {
      const entry = { tab, read };
      entries.add(entry);
      changed();
      return () => {
        entries.delete(entry);
        changed();
      };
    },
    /** Whether this tab's page has declared unsaved work: the tab's marker. */
    holds(tab: string): boolean {
      return [...entries].some((entry) => entry.tab === tab);
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    version: () => version,
    /** The guards of these tabs, read now. */
    of(tabs: readonly string[]): CloseGuard[] {
      return [...entries].filter((entry) => tabs.includes(entry.tab)).flatMap((entry) => entry.read() ?? []);
    },
    /** Whether anything in the window is unsaved. */
    any(): boolean {
      return [...entries].some((entry) => entry.read() !== null);
    },
  };
};

export type CloseGuards = ReturnType<typeof createCloseGuards>;

export const CloseGuardsContext = React.createContext<CloseGuards | null>(null);

/**
 * Keep this page's tab from closing unasked while `guard` is set (null: nothing unsaved).
 * Read when a close is asked for, so the sentence and the save are always the latest.
 */
export const useTabCloseGuard = (guard: CloseGuard | null) => {
  const tab = useTabId();
  const guards = React.useContext(CloseGuardsContext);
  const latest = React.useRef(guard);
  latest.current = guard;
  const active = guard !== null;
  React.useEffect(() => {
    if (!active || !tab || !guards) return;
    return guards.register(tab, () => latest.current);
  }, [active, tab, guards]);
};

/**
 * Whether the page in this tab holds unsaved work, for the tab's marker. Re-renders only when
 * a page starts or stops declaring it.
 */
export const useTabHoldsUnsaved = (tab: string): boolean => {
  const guards = React.useContext(CloseGuardsContext);
  const subscribe = React.useCallback((listener: () => void) => guards?.subscribe(listener) ?? (() => {}), [guards]);
  return React.useSyncExternalStore(
    subscribe,
    () => guards?.holds(tab) ?? false,
    () => false,
  );
};

/**
 * A close (or, `leaving`, a navigation away from the page) that waits for an answer: what is
 * unsaved, and the close to make once it may.
 */
export type PendingClose = { guards: CloseGuard[]; proceed: () => void; leaving?: boolean };

/** "Unsaved changes": keep the tab, close it anyway, or (when every page can) save and close. */
export const CloseGuardDialog = ({ pending, onDone }: { pending: PendingClose | null; onDone: () => void }) => {
  const [saving, setSaving] = React.useState(false);
  const canSave = !!pending && pending.guards.every((guard) => guard.save);

  const saveAndClose = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      for (const guard of pending.guards) {
        if (!(await guard.save!())) return;
      }
      pending.proceed();
      onDone();
    } catch (error) {
      reportError(error, "Couldn't save before closing");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AlertDialog open={!!pending} onOpenChange={(open) => !open && !saving && onDone()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Unsaved changes</AlertDialogTitle>
          <AlertDialogDescription>
            {pending?.guards.map((guard) => guard.description).join(" ")}{" "}
            {pending?.leaving ? "Leaving the page throws them away." : "Closing throws them away."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>{pending?.leaving ? "Stay" : "Keep open"}</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={saving}
            onClick={() => {
              pending?.guards.forEach((guard) => guard.discard?.());
              pending?.proceed();
              onDone();
            }}
          >
            {pending?.leaving ? "Leave without saving" : "Close without saving"}
          </Button>
          {canSave && (
            <Button disabled={saving} onClick={() => void saveAndClose()}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {pending?.leaving ? "Save and leave" : "Save and close"}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
