import { createList } from "@/core/layout/createList";
import { ElektroMechanism } from "@/core/linkers";
import { CARD_FRAME_MIN_WIDTH } from "@/core/ui/card-frame";
import { useListMechanismsQuery } from "@/elektro/api/graphql";
import MechanismCard from "../cards/MechanismCard";

const TList = createList({
  useHook: useListMechanismsQuery,
  dataKey: "mechanisms",
  ItemComponent: MechanismCard,
  title: "Mechanisms",
  smart: ElektroMechanism,
  autoHide: false,
  defaultLimit: 40,
  minItemWidth: CARD_FRAME_MIN_WIDTH + 30,
  emptyTitle: "No mechanisms found",
  emptyDescription: "Nothing matches these filters.",
});

export default TList;
