import { Button } from "@/core/ui/button";
import { formatUnit } from "@/core/util/units";
import { Pencil } from "lucide-react";
import { type DetailProtocolFragment, type ParameterFragment, RoleDirection } from "../../api/graphql";
import { GlyphTile } from "../entity/reagentIcons";
import { Panel } from "../knowledge/parts";
import { participantIcon, participantSentence } from "./participants";
import { Label } from "./parts";
import { protocolValuesOf, type RoleRow } from "./protocolForm";

const SIDES: readonly { direction: RoleDirection; title: string }[] = [
  { direction: RoleDirection.ActedOn, title: "What it is done to" },
  { direction: RoleDirection.Applied, title: "What is applied" },
  { direction: RoleDirection.Out, title: "What comes out" },
];

/** "float (µl)", "one of WT · HET · KO", "date": what sort of value it is. */
const sortOf = (parameter: Pick<ParameterFragment, "type" | "unit" | "choices">): string => {
  if (parameter.choices?.length) return `one of ${parameter.choices.map((c) => c.label?.trim() || c.value).join(" · ")}`;
  const word = parameter.type.toLowerCase();
  return parameter.unit ? `${word} (${formatUnit(parameter.unit) ?? parameter.unit})` : word;
};

/** One participant as a line, as the editor draws it: its picture, "One Mouse", what it is called, what is noted for each. */
const Participant = ({ row }: { row: RoleRow }) => {
  const Icon = participantIcon(row);
  const noted = row.parameters.map((parameter) => parameter.key).filter(Boolean);
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/60 p-2.5">
      <GlyphTile icon={Icon} size="lg" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium first-letter:uppercase">{participantSentence(row)}</span>
        <span className="truncate text-xs text-muted-foreground">
          called “{row.key}”{noted.length > 0 && ` · noting ${noted.join(", ")}`}
        </span>
      </div>
    </div>
  );
};

/**
 * A protocol's page sidebar: who takes part, by what they are to it, and what
 * is noted at each event. The steps name them first (with @ and #); this is
 * the list of them. Sides with no one are left out.
 */
export const ParticipantsRail = ({ protocol, onEdit }: { protocol: DetailProtocolFragment; onEdit: () => void }) => {
  const { roles } = protocolValuesOf(protocol);
  const parameters = protocol.parameters;
  return (
    <div className="flex flex-col gap-6 overflow-y-auto p-4">
      <Panel
        title="Participants"
        count={roles.length}
        actions={
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onEdit}>
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
        }
      >
        {roles.length === 0 ? (
          <p className="text-sm text-muted-foreground">It names no one.</p>
        ) : (
          <div className="grid gap-4">
            {SIDES.map(({ direction, title }) => {
              const rows = roles.filter((row) => row.direction === direction);
              return rows.length === 0 ? null : (
                <div key={direction} className="grid content-start gap-2">
                  <Label>{title}</Label>
                  {rows.map((row) => (
                    <Participant key={row.key} row={row} />
                  ))}
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-3 text-xs text-muted-foreground">Recording an event asks only for the participants and values the steps name.</p>
      </Panel>
      {parameters.length > 0 && (
        <Panel title="Noted for each event" count={parameters.length}>
          <div className="grid gap-1.5">
            {parameters.map((parameter) => (
              <div key={parameter.key} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-mono text-xs">{parameter.key}</span>
                <span className="truncate text-xs text-muted-foreground">{sortOf(parameter)}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
};
