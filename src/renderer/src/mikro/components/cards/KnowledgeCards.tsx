import { MikroEntity, MikroEntityKind, MikroEvent, MikroProject, MikroProtocol, MikroScalarDataset } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { CARD_FRAME_SIZE, type CardFact, CardFrame } from "@/core/ui/card-frame";
import { Name } from "@/core/ui/name";
import Timestamp from "@/core/ui/timestamp";
import { Boxes, Clock, FlaskConical, GitBranch, Hash, Key, ListChecks, Pin, Ruler, Tag, Users } from "lucide-react";
import React from "react";
import {
  EventCategory,
  type ListEntityFragment,
  type ListEntityKindFragment,
  type ListEventFragment,
  type ListProjectFragment,
  type ListProtocolFragment,
  type ListScalarDatasetFragment,
} from "../../api/graphql";
import { CATEGORY_LABEL } from "../entity/categories";
import { participantLabel } from "../entity/entityFacts";
import { eventName } from "../entity/Measurements";
import { scalarValue } from "../entity/scalarFacts";
import { kindIcon } from "../entity/kindIcons";
import { KindSymbol, ProtocolSymbol } from "../entity/KindSymbol";
import { CATEGORY_ICON, OBJECT_ICON } from "../knowledge/icons";
import { admits } from "../knowledge/tables";

/** Who made it and when, at the card's foot, as the table cards have it. */
const made = (creator: { sub: string } | null | undefined, at: string): CardFact => ({
  icon: Clock,
  title: "Made",
  at: "end",
  content: (
    <span className="flex min-w-0 items-center gap-1.5">
      {creator && <StructureDisplay identifier="@lok/user" id={creator.sub} variant="avatar" className="h-4 w-4" />}
      <Timestamp date={at} relative />
    </span>
  ),
});

/** The smart wrapper every knowledge card sits in: menu, drag, drop, selection. */
const SQUARE = `${CARD_FRAME_SIZE} [container-type:normal]!`;

export const EntityCard = React.memo(({ item }: { item: ListEntityFragment }) => (
  <MikroEntity.Smart object={item} menuButton="top" className={SQUARE}>
    <CardFrame
      tone="geometry"
      icon={kindIcon(item.kind)}
      iconLabel={CATEGORY_LABEL[item.kind.category]}
      // Its kind's own symbol, when the kind has one, in the icon's place.
      leading={item.kind.symbol ? <KindSymbol kind={item.kind} className="h-5 w-5" /> : undefined}
      title={
        <MikroEntity.DetailLink object={item} className="block min-w-0 hover:underline">
          <Name>{item.name}</Name>
        </MikroEntity.DetailLink>
      }
      facts={[
        { icon: Tag, content: item.kind.label, title: "Kind" },
        ...(item.partOf ? [{ icon: GitBranch, content: `part of ${item.partOf.name}`, title: "Part of" }] : []),
        ...(item.reference ? [{ icon: Hash, content: <span className="font-mono">{item.reference}</span>, title: "Reference" }] : []),
        made(item.creator, item.createdAt),
      ]}
      stacked
      menu
    />
  </MikroEntity.Smart>
));

/** A kind: its category, key and how many there are (when the list asked: `GetKindCards`). */
export const EntityKindCard = React.memo(({ item }: { item: ListEntityKindFragment & { entityCount?: number; lastMeasured?: string | null } }) => (
  <MikroEntityKind.Smart object={item} menuButton="top" className={SQUARE}>
    <CardFrame
      tone="geometry"
      icon={kindIcon(item)}
      iconLabel={CATEGORY_LABEL[item.category]}
      // Its own symbol in the icon's place, and large and faint behind the card (as an agent's logo).
      leading={item.symbol ? <KindSymbol kind={item} className="h-5 w-5" /> : undefined}
      watermark={item.symbol ? <KindSymbol kind={item} /> : undefined}
      title={
        <MikroEntityKind.DetailLink object={item} className="block min-w-0 hover:underline">
          <Name>{item.label}</Name>
        </MikroEntityKind.DetailLink>
      }
      facts={[
        { icon: CATEGORY_ICON[item.category], content: CATEGORY_LABEL[item.category], title: "Category" },
        { icon: Key, content: <span className="font-mono">{item.key}</span>, title: "Key" },
        ...(item.entityCount !== undefined
          ? [{ icon: Hash, content: item.entityCount === 0 ? "None recorded" : `${item.entityCount} recorded`, title: "How many there are" }]
          : []),
        ...(item.lastMeasured
          ? [{ icon: Ruler, content: <>Measured <Timestamp date={item.lastMeasured} relative /></>, title: "When one of them, or a part of one, was last measured" }]
          : []),
        ...(item.description ? [{ content: item.description }] : []),
      ]}
      stacked
      menu
    />
  </MikroEntityKind.Smart>
));

export const ProtocolCard = React.memo(({ item }: { item: ListProtocolFragment }) => (
  <MikroProtocol.Smart object={item} menuButton="top" className={SQUARE}>
    <CardFrame
      tone="app"
      icon={OBJECT_ICON.protocol}
      // Its own symbol in the icon's place, and large and faint behind the card, as a kind's.
      leading={item.symbol ? <ProtocolSymbol protocol={item} className="h-5 w-5" /> : undefined}
      watermark={item.symbol ? <ProtocolSymbol protocol={item} /> : undefined}
      title={
        <MikroProtocol.DetailLink object={item} className="block min-w-0 hover:underline">
          <Name>{item.name}</Name>
        </MikroProtocol.DetailLink>
      }
      badge={<span className="rounded-full border border-border px-1.5 text-[0.65rem] text-muted-foreground">v{item.version.number}</span>}
      facts={[
        ...item.roles.filter((role) => !role.implicit).slice(0, 3).map((role) => ({ icon: Users, content: `${role.key}: ${admits(role)}`, title: "Role" })),
        ...(item.parameters.length ? [{ icon: ListChecks, content: item.parameters.map((p) => p.key).join(", "), title: "Records" }] : []),
        made(item.creator, item.createdAt),
      ]}
      stacked
      menu
    />
  </MikroProtocol.Smart>
));

/** A measurement: what its data is of. A procedure or an occurrence: who took part. */
export const EventCard = React.memo(({ item }: { item: ListEventFragment }) => {
  const measurement = item.category === EventCategory.Measurement;
  const of = [
    ...new Map(
      [
        ...item.measured.map(({ entity }) => [entity.id, entity.name] as const),
        ...item.participants.map((p) => [p.entity?.id ?? `unknown:${p.kind.id}`, participantLabel(p)] as const),
      ],
    ).values(),
  ];
  return (
    <MikroEvent.Smart object={item} menuButton="top" className={SQUARE}>
      <CardFrame
        tone="image"
        icon={measurement ? OBJECT_ICON.measurement : OBJECT_ICON.event}
        title={
          <MikroEvent.DetailLink object={item} className="block min-w-0 hover:underline">
            <Name>{eventName(item)}</Name>
          </MikroEvent.DetailLink>
        }
        facts={[
          ...(of.length ? [{ icon: FlaskConical, content: of.join(", "), title: measurement ? "Of" : "Who" }] : []),
          ...(measurement
            ? [{ icon: Boxes, content: `${item.measured.length} ${item.measured.length === 1 ? "dataset" : "datasets"}`, title: "Data" }]
            : []),
          ...(item.protocol ? [{ icon: OBJECT_ICON.protocol, content: item.protocol.name, title: "Protocol" }] : []),
          {
            icon: Clock,
            title: measurement ? "Acquired" : "Happened",
            at: "end" as const,
            content: (
              <span className="flex min-w-0 items-center gap-1.5">
                {item.creator && <StructureDisplay identifier="@lok/user" id={item.creator.sub} variant="avatar" className="h-4 w-4" />}
                <Timestamp date={item.start} relative />
              </span>
            ),
          },
        ]}
        stacked
        menu
      />
    </MikroEvent.Smart>
  );
});

export const ProjectCard = React.memo(({ item }: { item: ListProjectFragment }) => (
  <MikroProject.Smart object={item} menuButton="top" className={SQUARE}>
    <CardFrame
      tone="file"
      icon={OBJECT_ICON.project}
      title={
        <MikroProject.DetailLink object={item} className="block min-w-0 hover:underline">
          <Name>{item.name}</Name>
        </MikroProject.DetailLink>
      }
      badge={item.pinned ? <Pin fill="currentColor" className="h-3 w-3 text-muted-foreground" aria-label="Pinned" /> : undefined}
      facts={[
        { icon: FlaskConical, content: `${item.entityCount} ${item.entityCount === 1 ? "entity" : "entities"}`, title: "With their parts" },
        ...(item.description ? [{ content: item.description }] : []),
        made(item.creator, item.createdAt),
      ]}
      stacked
      menu
    />
  </MikroProject.Smart>
));

export const ScalarDatasetCard = React.memo(({ item }: { item: ListScalarDatasetFragment }) => (
  <MikroScalarDataset.Smart object={item} menuButton="top" className={SQUARE}>
    <CardFrame
      tone="table"
      icon={Hash}
      title={
        <MikroScalarDataset.DetailLink object={item} className="block min-w-0 hover:underline">
          <Name>{item.name}</Name>
        </MikroScalarDataset.DetailLink>
      }
      facts={[{ icon: Key, content: <span className="font-mono">{item.key}</span>, title: "Key" }, made(null, item.createdAt)]}
      stacked
      menu
    >
      <div className="flex h-full items-center justify-center font-mono text-2xl tabular-nums">{scalarValue(item)}</div>
    </CardFrame>
  </MikroScalarDataset.Smart>
));
