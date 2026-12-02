import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { RekuestService, RekuestStructure } from "@/core/linkers";
import { CopyButton } from "@/core/ui/copy-button";
import { CollapsibleSearch } from "@/core/ui/collapsible-search";
import { InfoList } from "@/core/ui/info-list";
import { PageAction } from "@/core/ui/page-action";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { DetailServiceFragment, useServiceQuery } from "@/rekuest/api/graphql";
import { matchesWords } from "@/rekuest/lib/service";
import { KIND_LABELS } from "@/rekuest/lib/triggerConditions";
import { ArrowRight, Radio, Server, Shapes } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { DeclarationRow } from "../components/automation/DeclarationRow";
import { DetailHeader, MetaChip, Section, TileIcon, TypePill } from "../components/structure/parts";
import { REKUEST_HELP } from "../help";

type HostedStructure = DetailServiceFragment["structures"][number];
type Declaration = DetailServiceFragment["signals"][number];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * One structure the service hosts: who it is, the descriptors its objects
 * carry, and, beside it, the signals the service sends about it.
 */
const HostedStructureRow = ({
  structure,
  signals,
}: {
  structure: HostedStructure;
  signals: readonly Declaration[];
}) => (
  <div className="grid gap-x-6 gap-y-3 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
    <div className="flex min-w-0 items-start gap-3">
      <TileIcon>
        <Shapes />
      </TileIcon>
      <div className="min-w-0 flex-1">
        <RekuestStructure.Smart object={structure}>
          <RekuestStructure.DetailLink
            object={structure}
            className="group/sn inline-flex max-w-full items-center gap-1 text-sm font-medium"
          >
            <span className="truncate">{structure.label || structure.identifier}</span>
            <ArrowRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/sn:opacity-100" />
          </RekuestStructure.DetailLink>
        </RekuestStructure.Smart>
        {structure.label && (
          <div className="truncate font-mono text-[11px] text-muted-foreground">{structure.identifier}</div>
        )}
        {structure.description && (
          <p className="mt-1 text-xs leading-snug text-muted-foreground">{structure.description}</p>
        )}
        {structure.descriptors.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {structure.descriptors.map((descriptor) => (
              <span
                key={descriptor.id}
                className="inline-flex h-6 items-center gap-1.5 rounded-md border border-border/50 bg-muted/20 pl-2 pr-0.5 font-mono text-[11px]"
                title={descriptor.description ?? undefined}
              >
                {descriptor.key}
                <TypePill type={descriptor.type} />
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
    {signals.length > 0 && (
      <div className="min-w-0 lg:border-l lg:border-border/40 lg:pl-4">
        <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
          Signals
        </div>
        <ul className="flex flex-col">
          {signals.map((declaration) => (
            <DeclarationRow key={declaration.id} declaration={declaration} hideIdentifier />
          ))}
        </ul>
      </div>
    )}
  </div>
);

/**
 * One service of the hub and what it declares: the structures it hosts, each
 * with the descriptors its objects carry and the signals sent about it (with
 * the triggers waiting for each): what a trigger's conditions can test.
 */
export const ServicePage = asDetailQueryRoute(useServiceQuery, ({ data }) => {
  const service = data.service;
  const navigate = useNavigate();
  const [search, setSearch] = useQueryState("search", parseAsString.withDefault(""));

  const signalMatches = (declaration: Declaration) =>
    matchesWords(search, [
      declaration.identifier,
      KIND_LABELS[declaration.kind],
      declaration.description,
      ...declaration.descriptorKeys,
    ]);

  const { hosted, others } = useMemo(() => {
    const hostedIds = new Set(service.structures.map((structure) => structure.identifier));
    const hosted = service.structures
      .map((structure) => {
        const ownSignals = service.signals.filter((s) => s.identifier === structure.identifier);
        const structureMatches = matchesWords(search, [
          structure.identifier,
          structure.label,
          structure.description,
          ...structure.descriptors.map((descriptor) => descriptor.key),
        ]);
        // A structure stays when it or one of its signals matches; then all its signals show.
        const shown = structureMatches || ownSignals.some(signalMatches);
        return shown ? { structure, signals: ownSignals } : null;
      })
      .filter((entry): entry is { structure: HostedStructure; signals: Declaration[] } => entry !== null)
      .sort((a, b) =>
        (a.structure.label || a.structure.identifier).localeCompare(
          b.structure.label || b.structure.identifier,
        ),
      );
    const others = service.signals.filter(
      (declaration) => !hostedIds.has(declaration.identifier) && signalMatches(declaration),
    );
    return { hosted, others };
    // signalMatches only reads `search`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service.structures, service.signals, search]);

  const waiting = service.signals.reduce((sum, declaration) => sum + declaration.triggers.length, 0);

  return (
    <RekuestService.ModelPage
      title={service.name}
      help={REKUEST_HELP.service}
      object={service}
      crumbs={{ [service.id]: service.name }}
      pageActions={
        <>
          <CollapsibleSearch
            alwaysShow
            value={search}
            onChange={(value) => setSearch(value || null)}
            placeholder="Search what it declares…"
          />
          <PageAction
            icon={<Radio className="h-4 w-4" />}
            onClick={() => navigate(`/rekuest/signals?service=${encodeURIComponent(service.name)}`)}
            collapse="icon"
          >
            What it sent
          </PageAction>
        </>
      }
      sidebars={
        <Sidebars sidebarKey="RekuestServiceDetail" defaultTab="Info">
          <Sidebars.Tab label="Info">
            <InfoList
              rows={[
                ["Name", service.name],
                [
                  "Identifier",
                  service.identifier && (
                    <span className="flex min-w-0 items-center gap-1">
                      <span className="truncate font-mono text-xs">{service.identifier}</span>
                      <CopyButton value={service.identifier} title="Copy identifier" />
                    </span>
                  ),
                ],
                ["Structures", String(service.structures.length)],
                ["Signals", String(service.signals.length)],
                ["Triggers waiting", String(waiting)],
                ["Service ID", <span className="break-all font-mono text-xs">{service.id}</span>],
              ]}
            />
          </Sidebars.Tab>
          <Sidebars.Tab label="Knowledge">
            <RekuestService.Knowledge object={service} />
          </Sidebars.Tab>
        </Sidebars>
      }
    >
      <div className="flex w-full flex-col gap-8 p-6">
        <DetailHeader
          icon={<Server />}
          title={service.name}
          identifier={service.identifier}
          description={service.description}
          meta={
            <>
              <MetaChip>{plural(service.structures.length, "structure")}</MetaChip>
              <MetaChip>{plural(service.signals.length, "signal")}</MetaChip>
              {waiting > 0 && <MetaChip>{plural(waiting, "trigger")} waiting</MetaChip>}
            </>
          }
        />

        {hosted.length > 0 && (
          <Section title="Structures" count={hosted.length}>
            <div className="divide-y divide-border/40 overflow-hidden rounded-xl border border-border/50">
              {hosted.map(({ structure, signals }) => (
                <HostedStructureRow key={structure.id} structure={structure} signals={signals} />
              ))}
            </div>
          </Section>
        )}

        {others.length > 0 && (
          <Section title={hosted.length > 0 ? "Other signals" : "Signals"} count={others.length}>
            <ul className="flex flex-col rounded-xl border border-border/50 p-1">
              {others.map((declaration) => (
                <DeclarationRow key={declaration.id} declaration={declaration} />
              ))}
            </ul>
          </Section>
        )}

        {hosted.length === 0 && others.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {search
              ? `Nothing it declares matches “${search}”.`
              : "It declares no signals and hosts no structures."}
          </p>
        )}
      </div>
    </RekuestService.ModelPage>
  );
});

export default ServicePage;
