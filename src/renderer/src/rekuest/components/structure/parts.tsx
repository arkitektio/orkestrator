import { RekuestAction, RekuestService, RekuestStructure } from "@/core/linkers";
import { CopyButton } from "@/core/ui/copy-button";
import { cn } from "@/core/util/utils";
import type { ListPortUsageFragment } from "@/rekuest/api/graphql";
import { ArrowRight, Server, Shapes } from "lucide-react";
import React, { useMemo } from "react";
import { Link } from "react-router-dom";

/**
 * The pieces the structure, structure package and service pages are built
 * from, so the four read as one family: a header with an icon tile, plain
 * uppercase section headings with a count, and tiles for what links on.
 */

/** The page's head: icon tile, title, the identifier to copy, a line of facts, the description. */
export const DetailHeader = ({
  icon,
  title,
  identifier,
  meta,
  description,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  identifier?: string | null;
  meta?: React.ReactNode;
  description?: React.ReactNode;
}) => (
  <header className="flex items-start gap-4">
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary [&_svg]:h-5 [&_svg]:w-5">
      {icon}
    </span>
    <div className="min-w-0 flex-1">
      <h1 className="truncate text-2xl font-semibold leading-tight tracking-tight">{title}</h1>
      {identifier && (
        <div className="mt-0.5 flex min-w-0 items-center gap-1 text-muted-foreground">
          <span className="truncate font-mono text-xs">{identifier}</span>
          <CopyButton value={identifier} title="Copy identifier" className="size-5" />
        </div>
      )}
      {meta && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {meta}
        </div>
      )}
      {description && (
        <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
    </div>
  </header>
);

/** A small rounded fact in the header's meta line; a link when `to` is given. */
export const MetaChip = ({
  icon,
  children,
  className,
}: {
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => (
  <span
    className={cn(
      "inline-flex h-6 items-center gap-1.5 rounded-full border border-border/60 bg-muted/30 px-2.5 text-xs text-muted-foreground [&_svg]:h-3 [&_svg]:w-3",
      className,
    )}
  >
    {icon}
    {children}
  </span>
);

/** The service a structure or package comes from, as a chip that opens it. */
export const ServiceChip = ({ service }: { service: { id: string; name: string } }) => (
  <RekuestService.DetailLink object={service} className="rounded-full">
    <MetaChip icon={<Server />} className="hover:border-primary/40 hover:text-foreground">
      {service.name}
    </MetaChip>
  </RekuestService.DetailLink>
);

/** A titled block of the page: uppercase heading, its count, an optional link on the right. */
export const Section = ({
  title,
  count,
  aside,
  children,
  className,
}: {
  title: React.ReactNode;
  count?: number;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => (
  <section className={className}>
    <div className="mb-2 flex items-center gap-2 px-0.5">
      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h2>
      {count !== undefined && (
        <span className="rounded-full bg-muted px-1.5 text-[10px] font-medium tabular-nums text-muted-foreground">
          {count}
        </span>
      )}
      {aside && <div className="ml-auto flex items-center gap-2">{aside}</div>}
    </div>
    {children}
  </section>
);

/** A quiet "see all" link for a section's right side. */
export const SectionLink = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link
    to={to}
    className="group/sl inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-primary"
  >
    {children}
    <ArrowRight className="h-3 w-3 transition-transform group-hover/sl:translate-x-0.5" />
  </Link>
);

/** The grid tiles sit in: as many columns as fit. */
export const TileGrid = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <div className={cn("grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2", className)}>
    {children}
  </div>
);

/** The look every tile shares; hover lifts its border to the brand hue. */
export const TILE_CLASS =
  "group/tile flex h-full items-start gap-3 rounded-xl border border-border/50 bg-muted/20 p-3 transition-colors hover:border-primary/30 hover:bg-muted/50";

/** The small icon square at the start of a tile or row. */
export const TileIcon = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span
    className={cn(
      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover/tile:bg-primary/15 [&_svg]:h-4 [&_svg]:w-4",
      className,
    )}
  >
    {children}
  </span>
);

/** What a structure tile needs; every structure fragment of this module has it. */
export type StructureTileData = {
  id: string;
  identifier: string;
  key: string;
  label?: string | null;
  description?: string | null;
  service?: { id: string; name: string } | null;
};

/**
 * One structure as a tile: its name (the service's label, else its key), the
 * identifier, what it is, and, unless `hideService`, the service hosting it.
 * Right-click opens its smart menu.
 */
export const StructureTile = ({
  structure,
  hideService,
  footer,
}: {
  structure: StructureTileData;
  hideService?: boolean;
  footer?: React.ReactNode;
}) => (
  <RekuestStructure.Smart object={structure}>
    <RekuestStructure.DetailLink object={structure} className="block h-full hover:text-foreground">
      <span className={TILE_CLASS}>
        <TileIcon>
          <Shapes />
        </TileIcon>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1 text-sm font-medium leading-tight">
            <span className="truncate">{structure.label || structure.key}</span>
            <ArrowRight className="h-3 w-3 shrink-0 -translate-x-1 opacity-0 transition-all group-hover/tile:translate-x-0 group-hover/tile:opacity-100" />
          </span>
          <span className="truncate font-mono text-[11px] text-muted-foreground">
            {structure.identifier}
          </span>
          {structure.description && (
            <span className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">
              {structure.description}
            </span>
          )}
          {((!hideService && structure.service) || footer) && (
            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground/80">
              {!hideService && structure.service && (
                <span className="inline-flex items-center gap-1">
                  <Server className="h-3 w-3" />
                  {structure.service.name}
                </span>
              )}
              {footer}
            </span>
          )}
        </span>
      </span>
    </RekuestStructure.DetailLink>
  </RekuestStructure.Smart>
);

/** The value kinds a descriptor can declare, lowercased for reading. */
const typeLabel = (type: string) => type.toLowerCase();

/** A descriptor's value kind as a small mono pill. */
export const TypePill = ({ type }: { type: string }) => (
  <span className="inline-flex h-5 items-center rounded-md bg-muted px-1.5 font-mono text-[10px] text-muted-foreground">
    {typeLabel(type)}
  </span>
);

/**
 * The descriptors a structure's objects carry, as a table: key, value kind,
 * what it means. What a trigger's conditions can test.
 */
export const DescriptorTable = ({
  descriptors,
  className,
}: {
  descriptors: readonly { id: string; key: string; type: string; description?: string | null }[];
  className?: string;
}) => (
  <div className={cn("overflow-hidden rounded-xl border border-border/50", className)}>
    <table className="w-full text-sm">
      <tbody className="divide-y divide-border/40">
        {descriptors.map((descriptor) => (
          <tr key={descriptor.id} className="align-top transition-colors hover:bg-muted/30">
            <td className="w-0 whitespace-nowrap py-2 pl-3 pr-4 font-mono text-xs leading-5">
              {descriptor.key}
            </td>
            <td className="w-0 py-2 pr-4">
              <TypePill type={descriptor.type} />
            </td>
            <td className="py-2 pr-3 text-xs leading-5 text-muted-foreground">
              {descriptor.description || <span className="text-muted-foreground/50">—</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** "list of", "dict of" for the containers a port nests the structure in. */
const nesting = (modifiers: readonly string[]) =>
  modifiers.map((modifier) => `${modifier.toLowerCase()} of`).join(" ");

/**
 * The actions that take or return a structure, one tile per action with the
 * ports it uses it at: an action that takes two images is one tile, not two.
 */
export const UsageTiles = ({ usages }: { usages: readonly ListPortUsageFragment[] }) => {
  const byAction = useMemo(() => {
    const groups = new Map<string, { action: ListPortUsageFragment["action"]; ports: ListPortUsageFragment[] }>();
    for (const usage of usages) {
      const group = groups.get(usage.action.id);
      if (group) group.ports.push(usage);
      else groups.set(usage.action.id, { action: usage.action, ports: [usage] });
    }
    return [...groups.values()].sort((a, b) => a.action.name.localeCompare(b.action.name));
  }, [usages]);

  return (
    <TileGrid>
      {byAction.map(({ action, ports }) => (
        <RekuestAction.Smart key={action.id} object={action}>
          <RekuestAction.DetailLink object={action} className="block h-full hover:text-foreground">
            <span className={TILE_CLASS}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-1 text-sm font-medium leading-tight">
                  <span className="truncate">{action.name}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 -translate-x-1 opacity-0 transition-all group-hover/tile:translate-x-0 group-hover/tile:opacity-100" />
                </span>
                {action.description && (
                  <span className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">
                    {action.description}
                  </span>
                )}
                <span className="mt-2 flex flex-wrap gap-1">
                  {ports.map((port) => (
                    <span
                      key={`${port.index}-${port.keyPath}`}
                      className="inline-flex h-5 items-center gap-1 rounded-md bg-primary/10 px-1.5 font-mono text-[10px] text-primary"
                      title={port.modifiers.length ? `${nesting(port.modifiers)} this structure` : undefined}
                    >
                      {port.keyPath}
                      {port.modifiers.length > 0 && (
                        <span className="text-primary/60">[{port.modifiers.map((m) => m.toLowerCase()).join(",")}]</span>
                      )}
                    </span>
                  ))}
                </span>
              </span>
            </span>
          </RekuestAction.DetailLink>
        </RekuestAction.Smart>
      ))}
    </TileGrid>
  );
};
