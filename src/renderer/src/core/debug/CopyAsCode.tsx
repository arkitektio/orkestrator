import { useServiceClient } from "@/core/connection/arkitekt/host";
import { useSettings } from "@/core/settings/store/SettingsContext";
import { Button } from "@/core/ui/button";
import { CopyButton } from "@/core/ui/copy-button";
import { ErrorNote } from "@/core/ui/error-note";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { cn } from "@/core/util/utils";
import type { ApolloClient } from "@apollo/client";
import { ChevronDown, Code2, Loader2 } from "lucide-react";
import type { DocumentNode } from "graphql";
import { useEffect, useState } from "react";
import {
  asPythonString,
  inlineVariables,
  loadInputTypes,
  type InputTypeInfo,
  type InputTypes,
} from "./inlineVariables";

/** Whether the user said they are a developer (Settings → Experiments). */
export const useDeveloperMode = () => useSettings().settings.experimentDeveloperMode;

/** The input types already asked of a service, per client and operation. */
const typeCache = new WeakMap<object, WeakMap<DocumentNode, Promise<InputTypes>>>();

const inputTypesFor = (client: ApolloClient<unknown>, document: DocumentNode) => {
  let perClient = typeCache.get(client);
  if (!perClient) typeCache.set(client, (perClient = new WeakMap()));
  let types = perClient.get(document);
  if (!types) {
    types = loadInputTypes(document, async (query) => {
      const { data } = await client.query<Record<string, InputTypeInfo | null>>({ query, fetchPolicy: "no-cache" });
      return data;
    });
    // A failed ask is not kept: the next opening asks again.
    types.catch(() => perClient!.delete(document));
    perClient.set(document, types);
  }
  return types;
};

const FORMATS = {
  graphql: { label: "GraphQL", render: (graphql: string) => graphql },
  python: { label: "Python", render: asPythonString },
} as const;

type Format = keyof typeof FORMATS;

/** The preview and its copy button, mounted only while the popover is open. */
const CopyAsCodePanel = ({
  client,
  document,
  variables,
}: {
  client: ApolloClient<unknown>;
  document: DocumentNode;
  variables?: Record<string, unknown>;
}) => {
  const [format, setFormat] = useState<Format>("graphql");
  const [graphql, setGraphql] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  // By value: a caller builds `variables` afresh on every render.
  const variablesKey = JSON.stringify(variables ?? {});
  useEffect(() => {
    let cancelled = false;
    setError(null);
    inputTypesFor(client, document).then(
      (types) => !cancelled && setGraphql(inlineVariables(document, variables, types)),
      (reason) => !cancelled && setError(reason),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, document, variablesKey]);

  const code = graphql === null ? null : FORMATS[format].render(graphql);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={format}
          onValueChange={(next) => next && setFormat(next as Format)}
          aria-label="Copy as"
        >
          {(Object.keys(FORMATS) as Format[]).map((key) => (
            <ToggleGroupItem key={key} value={key} className="h-7 px-2.5 text-xs">
              {FORMATS[key].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <CopyButton value={code ?? ""} disabled={code === null} variant="outline" className="ml-auto h-7" title="Copy">
          Copy
        </CopyButton>
      </div>
      {error ? (
        <ErrorNote error={error} title="Couldn't build the query" />
      ) : code === null ? (
        <div className="flex h-24 items-center justify-center text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
        </div>
      ) : (
        <pre className="max-h-80 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-xs leading-relaxed">
          {code}
        </pre>
      )}
    </div>
  );
};

/**
 * "Copy as code" beside a filter row, for developers only: unfolds the query
 * that draws the view under it, with the values it is drawn with right now
 * (the applied filters included) written into it, as bare GraphQL or as a
 * Python string, ready to copy. The literals follow the service's own types
 * (an enum is bare, a string quoted), asked of `service` on first opening.
 * Renders nothing unless the "I am a developer" experiment is on. Mount it
 * inside `service`'s guard.
 */
export const CopyAsCodeButton = ({
  service,
  document,
  variables,
  className,
}: {
  /** The service key the query goes to ("mikro"). */
  service: string;
  document: DocumentNode;
  variables?: Record<string, unknown>;
  className?: string;
}) => {
  const developer = useDeveloperMode();
  const client = useServiceClient<ApolloClient<unknown>>(service);
  const [open, setOpen] = useState(false);
  if (!developer) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn("h-8 gap-1 text-muted-foreground", className)}
          title="The query behind this view, with its current filters written in"
        >
          <Code2 className="h-3.5 w-3.5" />
          Copy as code
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[32rem] max-w-[90vw] p-3">
        {open && <CopyAsCodePanel client={client} document={document} variables={variables} />}
      </PopoverContent>
    </Popover>
  );
};
