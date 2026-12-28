import { ChangeKind, type EventVersionFragment } from "../../api/graphql";
import { dayLabel, participantLabel } from "./entityFacts";
import { Panel, When, who } from "../knowledge/parts";

type ParticipantChange = {
  date: string;
  change: ChangeKind;
  role: string;
  user?: { sub: string; preferredUsername?: string | null } | null;
  entity?: { id: string; name: string } | null;
  /** What an unknown one was. */
  kind?: { label: string } | null;
};

const SAVED: Record<ChangeKind, string> = {
  [ChangeKind.Created]: "Recorded",
  [ChangeKind.Changed]: "Edited",
  [ChangeKind.Deleted]: "Deleted",
};

const PARTICIPANT: Record<ChangeKind, string> = {
  [ChangeKind.Created]: "added",
  [ChangeKind.Changed]: "changed",
  [ChangeKind.Deleted]: "taken off",
};

/** The fields one version changed from the one before. */
const changed = (version: EventVersionFragment, before?: EventVersionFragment): string[] => {
  if (!before) return [];
  const moved = (a?: string | null, b?: string | null) => (a ?? null) !== (b ?? null);
  return [
    moved(version.start, before.start) && `start ${dayLabel(version.start)}`,
    moved(version.end, before.end) && `end ${version.end ? dayLabel(version.end) : "none"}`,
    moved(version.note, before.note) && "note",
    JSON.stringify(version.parameters) !== JSON.stringify(before.parameters) && "parameters",
  ].filter((part): part is string => !!part);
};

/** Every save, oldest first; an event's participant changes go under the save they came with. */
export const EventHistory = ({
  versions,
  participants = [],
}: {
  versions: readonly EventVersionFragment[];
  participants?: readonly ParticipantChange[];
}) => {
  // A participant row is written right after its event's: it belongs to the last save before it.
  const owner = (at: string) => {
    let index = 0;
    versions.forEach((version, i) => {
      if (Date.parse(version.date) <= Date.parse(at)) index = i;
    });
    return index;
  };
  const byVersion = new Map<number, ParticipantChange[]>();
  for (const change of participants) {
    const index = owner(change.date);
    byVersion.set(index, [...(byVersion.get(index) ?? []), change]);
  }
  return (
    <Panel title="History" count={versions.length}>
      <ol className="grid gap-2 text-sm">
        {versions.map((version, index) => {
          const fields = changed(version, versions[index - 1]);
          // Recording adds every participant: only later saves list theirs.
          const people = index === 0 ? [] : (byVersion.get(index) ?? []);
          return (
            <li key={`${version.revision}-${version.date}`} className="grid gap-0.5">
              <span>
                <span className="font-medium">{SAVED[version.change]}</span> <When at={version.date} time />
                {version.user && <> by {who(version.user)}</>}
                {version.client && <span className="text-muted-foreground"> via {version.client.name}</span>}
              </span>
              {(fields.length > 0 || people.length > 0) && (
                <span className="text-xs text-muted-foreground">
                  {[
                    ...fields,
                    ...people.map((p) => `${p.role} ${p.entity?.name ?? (p.kind ? participantLabel({ kind: p.kind }) : "(deleted)")} ${PARTICIPANT[p.change]}`),
                  ].join(" · ")}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
};
