import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { CopyButton } from "@/core/ui/copy-button";
import { cn } from "@/core/util/utils";
import { ScanSearch } from "lucide-react";
import { settingValue, type DeviceLike } from "../MetadataChrome";

/**
 * Everything a schematic was drawn from, element by element: the inspect
 * button every acquisition schematic (light path, rig, MR, CT) carries in its
 * corner. The picture shows what fits and hovers the rest; this lists all of
 * it, unrecorded fields included (as "—"), so nothing is only on the server.
 * Hovering a section lights its part in the drawing.
 */

export type InspectRow = { label: string; value: string | null };

export type InspectSection = {
  id: string;
  title: string;
  kind?: string;
  /** The drawing's part this section describes (lit while hovered). */
  part?: string;
  rows: InspectRow[];
};

export type SchematicInspection = {
  /** Popover heading, e.g. "MR scanner". */
  title: string;
  sections: InspectSection[];
  /** The record as the server sent it, for "Copy JSON". */
  raw?: unknown;
};

/** One section per recorded device, one row per setting. */
export const deviceSections = (devices: readonly DeviceLike[] | null | undefined): InspectSection[] =>
  (devices ?? []).map((device, index) => ({
    id: `device-${index}`,
    title: device.label,
    kind: device.kind ?? "device",
    rows: device.settings.map((setting) => ({ label: setting.name, value: settingValue(setting) })),
  }));

const words = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();

const scalar = (value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "object") return null;
  return String(value);
};

/**
 * Every field of a record as rows, whatever its type: the generic half of an
 * inspection, so a field the server adds shows up without a code change.
 * Nested records flatten ("x 1 · y 2" when all their fields are plain, else
 * one row per field under the parent's name); lists of plain values join.
 */
export const fieldRows = (record: object, skip: readonly string[] = [], prefix = ""): InspectRow[] => {
  const rows: InspectRow[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (key === "__typename" || skip.includes(key)) continue;
    const label = prefix ? `${prefix} ${words(key)}` : words(key);
    if (Array.isArray(value)) {
      if (value.every((item) => typeof item !== "object" || item === null)) {
        rows.push({ label, value: value.length ? value.map((item) => scalar(item) ?? "—").join(", ") : null });
      } else {
        value.forEach((item, index) => rows.push(...fieldRows(item as object, [], `${label} ${index + 1}`)));
      }
    } else if (value !== null && typeof value === "object") {
      const entries = Object.entries(value).filter(([inner]) => inner !== "__typename");
      if (entries.every(([, inner]) => inner === null || typeof inner !== "object")) {
        const filled = entries.filter(([, inner]) => scalar(inner) !== null);
        rows.push({ label, value: filled.length ? filled.map(([inner, v]) => `${words(inner)} ${scalar(v)}`).join(" · ") : null });
      } else {
        rows.push(...fieldRows(value, [], label));
      }
    } else {
      rows.push({ label, value: scalar(value) });
    }
  }
  return rows;
};

/** The record without GraphQL's `__typename` bookkeeping. */
export const rawJson = (raw: unknown): string =>
  JSON.stringify(raw, (key, value) => (key === "__typename" ? undefined : value), 2);

export const SchematicInspector = ({
  inspection,
  onHoverPart,
  className,
}: {
  inspection: SchematicInspection;
  onHoverPart?: (part: string | null) => void;
  className?: string;
}) => (
  // Clicks inside the popover bubble through the React tree (portal or not):
  // a host that is itself clickable (the light path opens in 3D) must not
  // also act on them.
  <span className={cn("contents", className)} onClick={(event) => event.stopPropagation()}>
    <Popover onOpenChange={(open) => !open && onHoverPart?.(null)}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Inspect the ${inspection.title.toLowerCase()}`}
          className="rounded p-0.5 opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100 group-hover/schematic:opacity-80 group-hover/lightpath:opacity-80 data-[state=open]:opacity-100"
        >
          <ScanSearch className="size-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="left"
        align="start"
        sideOffset={6}
        className="flex max-h-[min(32rem,80vh)] w-72 flex-col gap-0 p-0 text-xs"
      >
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <span className="min-w-0 flex-1 truncate font-medium">{inspection.title}</span>
          {inspection.raw !== undefined && (
            <CopyButton value={() => rawJson(inspection.raw)} title="Copy as JSON" />
          )}
        </div>
        <div className="flex min-h-0 flex-col overflow-y-auto py-1">
          {inspection.sections.map((section) => {
            const recorded = section.rows.some((row) => row.value !== null);
            return (
              <section
                key={section.id}
                data-inspect={section.part ?? section.id}
                className="rounded px-3 py-1.5 hover:bg-muted/60"
                onPointerEnter={() => section.part && onHoverPart?.(section.part)}
                onPointerLeave={() => section.part && onHoverPart?.(null)}
              >
                <div className="mb-0.5 flex items-baseline gap-1.5">
                  <span className={cn("min-w-0 truncate font-medium", !recorded && "text-muted-foreground")}>
                    {section.title}
                  </span>
                  {section.kind && <span className="shrink-0 text-muted-foreground">· {section.kind}</span>}
                </div>
                {section.rows.length > 0 ? (
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                    {section.rows.map((row, index) => (
                      <div key={`${row.label}:${index}`} className="contents">
                        <dt className="text-muted-foreground">{row.label}</dt>
                        <dd
                          className={cn(
                            "min-w-0 break-words text-right font-mono",
                            row.value === null && "text-muted-foreground/50",
                          )}
                        >
                          {row.value ?? "—"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <span className="text-muted-foreground">nothing recorded</span>
                )}
              </section>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  </span>
);
