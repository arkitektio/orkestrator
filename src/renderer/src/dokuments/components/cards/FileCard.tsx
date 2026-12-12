import React from "react";
import { Badge } from "@/core/ui/badge";
import { Card } from "@/core/ui/card";
import { Name } from "@/core/ui/name";
import { cn } from "@/core/util/utils";
import { DokumentsFile } from "@/core/linkers";
import { ListFileFragment } from "../../api/graphql";


interface Props {
  item: ListFileFragment;
  className?: string;
}

const TheCard = ({ item, className }: Props) => {
  return (
    <DokumentsFile.Smart object={item}>
      <Card
        className={cn(
          "px-2 py-2 h-20 transition-all ease-in-out duration-200 truncate",
          className,
        )}
      >
        <DokumentsFile.DetailLink
          object={item}
          className="px-2 py-2 h-full w-full absolute top-0 left-0 bg-opacity-20 bg-back-999 hover:bg-opacity-10 transition-all ease-in-out duration-200"
        >
          <Name>{item.name}</Name>
          {item.archive && (
            <Badge variant="secondary" className="ml-1 text-[10px]">
              Archived
            </Badge>
          )}
        </DokumentsFile.DetailLink>
      </Card>
    </DokumentsFile.Smart>
  );
};

export default React.memo(TheCard);