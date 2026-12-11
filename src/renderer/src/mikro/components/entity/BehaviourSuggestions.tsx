import { toast } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { openInBrowser } from "@/core/util/openInBrowser";
import { TaskEventKind, type PrimaryActionFragment, useAllPrimaryActionsQuery } from "@/rekuest/api/graphql";
import { buildAssignInput, directAssignTarget } from "@/rekuest/assign";
import { useAssign } from "@/rekuest/hooks/useAssign";
import { notifyAssignError } from "@/rekuest/lib/assignError";
import { isTerminalEvent, trackTask } from "@/rekuest/lib/taskTracker";
import { ExternalLink, Loader2, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import type { BehaviourType } from "../../api/graphql";

/** The protocol of apps that suggest a kind's behaviours from its name (the reagent-lookup app is one). */
export const SUGGEST_PROTOCOL = "suggest_kind_behaviours";

export type BehaviourSuggestion = {
  behaviour: string;
  label: string;
  source: string;
  url?: string | null;
  excitation?: string | null;
  emission?: string | null;
  absorbance?: string | null;
  vector?: number[] | null;
};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** What an app answered, kept where it fits the protocol: any app may answer. */
export const suggestionsOf = (value: unknown): BehaviourSuggestion[] =>
  (Array.isArray(value) ? value : []).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const o = item as Record<string, unknown>;
    const [behaviour, label, source] = [text(o.behaviour), text(o.label), text(o.source)];
    if (!behaviour || !label || !source) return [];
    const vector = Array.isArray(o.vector) && o.vector.length === 3 && o.vector.every((x) => typeof x === "number") ? (o.vector as number[]) : null;
    return [{ behaviour, label, source, url: text(o.url), excitation: text(o.excitation), emission: text(o.emission), absorbance: text(o.absorbance), vector }];
  });

/** A yield's value for the return port `key` (keyed by port; positional from older agents). */
const returned = (returns: unknown, key: string | undefined) =>
  Array.isArray(returns) ? returns[0] : returns && typeof returns === "object" && key ? (returns as Record<string, unknown>)[key] : undefined;

const valuesOf = (s: BehaviourSuggestion) =>
  [s.emission && `${s.excitation ?? "?"} → ${s.emission}`, s.absorbance && `absorbs at ${s.absorbance}`, s.vector && `(${s.vector.map((x) => x.toFixed(2)).join(", ")})`]
    .filter(Boolean)
    .join(" · ");

/**
 * Suggest the values of a behaviour from the kind's name: every live app under
 * {@link SUGGEST_PROTOCOL} is asked. Taking one fills the form; nothing is
 * stored until it is submitted.
 */
export const BehaviourSuggestions = ({ name, type, onTake }: { name: string; type: BehaviourType; onTake: (suggestion: BehaviourSuggestion) => void }) => {
  const { data } = useAllPrimaryActionsQuery({ variables: { filters: { protocols: [SUGGEST_PROTOCOL] } } });
  const { assign } = useAssign();
  const [found, setFound] = useState<BehaviourSuggestion[] | null>(null);
  const [pending, setPending] = useState(0);
  const round = useRef(0);
  const untracks = useRef<(() => void)[]>([]);

  const forget = () => {
    round.current += 1;
    untracks.current.forEach((untrack) => untrack());
    untracks.current = [];
    setFound(null);
    setPending(0);
  };
  // Another behaviour is another question; answers to the last one are dropped.
  useEffect(() => forget, [type, name]);

  // Only what can answer now: a suggestion nobody runs is a toast, not a help.
  const plugins = (data?.actions ?? []).filter((action) => action.liveImplementations > 0 && action.args.some((arg) => arg.key === "name"));

  const ask = () => {
    forget();
    const mine = round.current;
    const add = (more: BehaviourSuggestion[]) => {
      if (round.current === mine) setFound((had) => [...(had ?? []), ...more.filter((s) => s.behaviour === type)]);
    };

    const run = (action: PrimaryActionFragment) =>
      new Promise<void>((resolve) => {
        const target = directAssignTarget(action);
        if (!target) return resolve();
        const key = action.returns[0]?.key;
        const reference = uuidv4();
        const untrack = trackTask(reference, (event) => {
          if (event.kind === TaskEventKind.Yield) add(suggestionsOf(returned(event.returns, key)));
          // A failed source is said, not read as "nothing found".
          if (event.kind === TaskEventKind.Failed || event.kind === TaskEventKind.Critical)
            toast.error(`${action.name} couldn't suggest`, { description: event.message ?? undefined });
          if (isTerminalEvent(event.kind)) {
            untrack();
            resolve();
          }
        });
        untracks.current.push(untrack);
        const args = { name, ...(action.args.some((arg) => arg.key === "behaviour") ? { behaviour: type } : {}) };
        assign(buildAssignInput({ ...target, args, reference })).catch((error) => {
          untrack();
          notifyAssignError(error, { id: `suggest:${action.id}`, title: `${action.name} couldn't suggest` });
          resolve();
        });
      });

    const jobs = plugins.map(run);
    setFound([]);
    setPending(jobs.length);
    jobs.forEach((job) =>
      job
        .catch(() => undefined)
        .finally(() => {
          if (round.current === mine) setPending((left) => left - 1);
        }),
    );
  };

  if (plugins.length === 0) return null;

  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" variant="outline" className="h-7 gap-1.5 text-xs" onClick={ask} disabled={!name.trim()}>
          {pending > 0 ? <Loader2 className="size-3.5 animate-spin" /> : <Wand2 className="size-3.5" />}
          Suggest from &ldquo;{name}&rdquo;
        </Button>
        {found && pending === 0 && found.length === 0 && <span className="text-xs text-muted-foreground">Nothing found.</span>}
      </div>
      {!!found?.length && (
        <div className="flex flex-wrap gap-1.5">
          {found.map((s, i) => (
            <div key={`${s.source}-${s.label}-${i}`} className="flex items-center rounded-md border text-xs">
              <button type="button" className="px-2 py-1 text-left hover:bg-muted" onClick={() => onTake(s)} title="Fill the form with it">
                <span className="font-medium">{s.label}</span> <span className="text-muted-foreground">{valuesOf(s)}</span>
                <span className="block text-[10px] text-muted-foreground">{s.source}</span>
              </button>
              {s.url && (
                <button type="button" className="self-stretch border-l px-1.5 hover:bg-muted" onClick={() => openInBrowser(s.url!)} title="Open the source">
                  <ExternalLink className="size-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
