import { MikroEntity } from "@/core/linkers";
import { type ParticipantLike, participantLabel } from "./entityFacts";

/** Who took part, linked; one nobody can name any more is only its kind. */
export const ParticipantName = ({ participant, className = "hover:underline" }: { participant: ParticipantLike; className?: string }) =>
  participant.entity ? (
    <MikroEntity.DetailLink object={{ id: participant.entity.id }} className={className}>
      {participant.entity.name}
    </MikroEntity.DetailLink>
  ) : (
    <span className="italic text-muted-foreground" title="Nobody knows which one it was">
      {participantLabel(participant)}
    </span>
  );
