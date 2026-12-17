import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Badge } from "@/core/ui/badge";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { useDebounce } from "@uidotdev/usehooks";
import { type FormEvent, useState } from "react";
import {
  DerivationSourceKind,
  type ScalarKeysQuery,
  ScalarKeyTier,
  useCreateScalarDatasetMutation,
  useScalarKeysQuery,
} from "../api/graphql";

type KeyOption = ScalarKeysQuery["scalarKeys"][number];

/** People's keys live under `org/`: `Cluster count` → `org/cluster_count`. */
export const orgKey = (typed: string): string => {
  const trimmed = typed.trim();
  if (trimmed.includes("/")) return trimmed;
  const name = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^[^a-z0-9]+|_+$/g, "");
  return name ? `org/${name}` : "";
};

const TIER_LABEL: Record<ScalarKeyTier, string> = {
  [ScalarKeyTier.Shape]: "on this shape",
  [ScalarKeyTier.Kind]: "same kind",
  [ScalarKeyTier.Collection]: "this collection",
  [ScalarKeyTier.Organization]: "in use",
};

/** A person's value about one shape ("5 clusters"): a scalar judged from it, not computed. */
export const JudgeAnnotationForm = ({ annotation }: { annotation: string }) => {
  const [typed, setTyped] = useState("");
  const [isCode, setIsCode] = useState(false);
  const [magnitude, setMagnitude] = useState("");
  const [unit, setUnit] = useState("");
  const [code, setCode] = useState("");
  const [picked, setPicked] = useState<KeyOption | null>(null);
  const search = useDebounce(typed, 250);
  const { data } = useScalarKeysQuery({ variables: { annotation, search: search || null, limit: 12 } });
  const [create] = useCreateScalarDatasetMutation({ refetchQueries: ["GetScalarDatasets", "GetSubjectValues"] });
  const key = picked?.key ?? orgKey(typed);

  const pick = (option: KeyOption) => {
    setPicked(option);
    setTyped(option.key);
    setIsCode(option.code);
    setUnit(option.unit ?? "");
  };

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!key) throw new Error("What are you judging? Name it, or pick a key in use");
      const number = Number(magnitude);
      if (isCode && !code.trim()) throw new Error("Which code?");
      if (!isCode && (magnitude === "" || Number.isNaN(number))) throw new Error("Which number?");
      const value = isCode ? { code: code.trim() } : { magnitude: number, unit: unit.trim() || undefined };
      return create({
        variables: {
          input: { key, ...value, judgedFrom: [{ kind: DerivationSourceKind.Annotation, annotation }] },
        },
      });
    },
    { errorTitle: "Couldn't record the judgement" },
  );

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit();
  };

  return (
    <form onSubmit={onSubmit}>
      <DialogHeader>
        <DialogTitle>Judge this shape</DialogTitle>
        <DialogDescription>
          What you see in it (5 clusters, a grade), stored as your judgement, not an algorithm&apos;s result.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="judge-key">What</Label>
          <Input
            id="judge-key"
            autoFocus
            placeholder="cluster count"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setPicked(null);
            }}
          />
          {!picked && key && <span className="text-xs text-muted-foreground">New key: {key}</span>}
          <div className="flex flex-wrap gap-1.5">
            {(data?.scalarKeys ?? []).map((option) => (
              <button
                key={`${option.key}|${option.unit ?? ""}|${option.code}`}
                type="button"
                onClick={() => pick(option)}
                className="rounded-md border px-2 py-1 text-left text-xs hover:bg-muted data-[on=true]:border-primary"
                data-on={picked?.key === option.key && picked.unit === option.unit && picked.code === option.code}
                title={option.apps.length ? `Recorded by ${option.apps.join(", ")}` : undefined}
              >
                <span className="font-medium">{option.key}</span>
                {option.unit && <span className="text-muted-foreground"> · {option.unit}</span>}
                {option.code && <span className="text-muted-foreground"> · code</span>}
                <span className="text-muted-foreground">
                  {" "}
                  · {option.count}× {option.judged > 0 && `(${option.judged} judged)`} · {TIER_LABEL[option.tier]}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant={isCode ? "outline" : "secondary"} onClick={() => setIsCode(false)}>
            Number
          </Button>
          <Button type="button" size="sm" variant={isCode ? "secondary" : "outline"} onClick={() => setIsCode(true)}>
            Code
          </Button>
        </div>
        {isCode ? (
          <div className="grid gap-1.5">
            <Label htmlFor="judge-code">Code</Label>
            <Input id="judge-code" placeholder="grade_2" value={code} onChange={(event) => setCode(event.target.value)} />
            {picked?.codes.length ? (
              <div className="flex flex-wrap gap-1">
                {picked.codes.map((known) => (
                  <Badge key={known} variant="outline" className="cursor-pointer" onClick={() => setCode(known)}>
                    {known}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_8rem] gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="judge-value">Value</Label>
              <Input
                id="judge-value"
                type="number"
                step="any"
                placeholder="5"
                value={magnitude}
                onChange={(event) => setMagnitude(event.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="judge-unit">Unit</Label>
              <Input id="judge-unit" placeholder="none" value={unit} onChange={(event) => setUnit(event.target.value)} />
            </div>
          </div>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={submitting}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
};
