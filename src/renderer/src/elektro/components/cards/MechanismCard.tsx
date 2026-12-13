import React from "react";
import { Atom, Clock, Hash, SlidersHorizontal, Zap } from "lucide-react";
import { ElektroMechanism } from "@/core/linkers";
import { CARD_FRAME_SIZE, CardFrame } from "@/core/ui/card-frame";
import { Name } from "@/core/ui/name";
import Timestamp from "@/core/ui/timestamp";
import { ListMechanismFragment } from "@/elektro/api/graphql";
import { shortHash } from "../../lib/mechanisms";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const TheCard = ({ item }: { item: ListMechanismFragment }) => (
  <ElektroMechanism.Smart object={item} menuButton="top" className={`${CARD_FRAME_SIZE} [container-type:normal]!`}>
    <CardFrame
      tone="file"
      icon={Zap}
      title={
        <ElektroMechanism.DetailLink object={item} className="block min-w-0 hover:underline">
          <Name>{item.name}</Name>
        </ElektroMechanism.DetailLink>
      }
      facts={[
        { icon: Hash, content: <span className="font-mono">{shortHash(item.hash)}</span>, title: "Hash" },
        {
          icon: SlidersHorizontal,
          content: plural(item.parameters.length, "parameter", "parameters"),
          title: "Parameters",
        },
        ...(item.ions.length > 0
          ? [{ icon: Atom, content: item.ions.map((ion) => ion.species).join(", "), title: "Ions" }]
          : []),
        ...(item.description ? [{ content: item.description }] : []),
        { icon: Clock, content: <Timestamp date={item.createdAt} relative />, title: "Stored", at: "end" as const },
      ]}
      stacked
      menu
    />
  </ElektroMechanism.Smart>
);

export default React.memo(TheCard);
