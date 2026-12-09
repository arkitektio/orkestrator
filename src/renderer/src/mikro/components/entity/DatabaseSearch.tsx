import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { useDebounce } from "@uidotdev/usehooks";
import { Search } from "lucide-react";
import { useState } from "react";
import { type KindCandidateFragment, KindSource, useLookupKindsQuery } from "../../api/graphql";
import { SOURCE_ICON } from "./reagentIcons";
import { SOURCE_HOLDS, SOURCE_LABEL, candidateFacts } from "./reagentTypes";

const ALL_SOURCES = [KindSource.AntibodyRegistry, KindSource.Fpbase, KindSource.Pubchem, KindSource.Uniprot];

/**
 * Look something up in a public database and take the entry: its name, its
 * accession and the facts it brings (host and target, peaks, a structure).
 * Nothing is stored by searching; what happens with a picked entry is the
 * caller's. `sources` offers more than one database to ask.
 */
export const DatabaseSearch = ({
  source,
  onSourceChange,
  sources = ALL_SOURCES,
  onPick,
  autoFocus,
  initialSearch = "",
}: {
  source: KindSource;
  /** Given, the databases are offered as pills above the box. */
  onSourceChange?: (source: KindSource) => void;
  sources?: readonly KindSource[];
  onPick: (candidate: KindCandidateFragment) => void;
  autoFocus?: boolean;
  initialSearch?: string;
}) => {
  const [text, setText] = useState(initialSearch);
  const settled = useDebounce(text.trim(), 350);
  const asking = settled.length >= 2;
  const { data, error, loading } = useLookupKindsQuery({
    variables: { database: source, search: settled, limit: 8 },
    skip: !asking,
  });
  const results = asking ? data?.lookupKinds : undefined;
  const name = SOURCE_LABEL[source];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {onSourceChange && sources.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Database">
          {sources.map((option) => {
            const Icon = SOURCE_ICON[option];
            const picked = option === source;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={picked}
                title={`${SOURCE_LABEL[option]}: ${SOURCE_HOLDS[option]}`}
                onClick={() => onSourceChange(option)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors hover:bg-muted/60",
                  picked ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {SOURCE_LABEL[option]}
              </button>
            );
          })}
        </div>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus={autoFocus}
          value={text}
          onChange={(event) => setText(event.target.value)}
          // Enter belongs to the search, not to the form around it.
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
          placeholder={`Search ${name} for ${SOURCE_HOLDS[source]}…`}
          aria-label={`Search ${name}`}
          className="h-8 pl-8! text-sm"
        />
      </div>
      {error && <ErrorNote variant="line" error={error} title={`Couldn't ask ${name}`} />}
      {asking && !error && !results && loading && <div className="text-xs text-muted-foreground">Asking {name}…</div>}
      {results && results.length === 0 && (
        <div className="text-xs text-muted-foreground">{name} lists nothing by that. Fill it in below instead.</div>
      )}
      {results && results.length > 0 && (
        <ul className="flex max-h-56 flex-col overflow-y-auto rounded-lg border border-border/60">
          {results.map((candidate) => {
            const Icon = SOURCE_ICON[candidate.source];
            const facts = candidateFacts(candidate);
            return (
              <li key={`${candidate.source}:${candidate.accession}`} className="border-b border-border/40 last:border-b-0">
                <button
                  type="button"
                  onClick={() => onPick(candidate)}
                  className="flex w-full items-start gap-2.5 px-2.5 py-2 text-left hover:bg-muted/60"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="line-clamp-2 break-words text-sm font-medium">{candidate.label}</span>
                    {facts.length > 0 && <span className="text-xs text-muted-foreground">{facts.join(" · ")}</span>}
                  </span>
                  <span className="shrink-0 font-mono text-[0.625rem] text-muted-foreground">{candidate.accession}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

/** A quiet "Find in UniProt" under a field: opens the search beside it and hands back the picked entry. */
export const FindInDatabase = ({
  source,
  onPick,
  children,
}: {
  source: KindSource;
  onPick: (candidate: KindCandidateFragment) => void | Promise<void>;
  children?: React.ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const Icon = SOURCE_ICON[source];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
        >
          <Icon className="size-3" />
          {children ?? `Find in ${SOURCE_LABEL[source]}`}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96">
        <DatabaseSearch
          autoFocus
          source={source}
          onPick={async (candidate) => {
            setOpen(false);
            await onPick(candidate);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};
