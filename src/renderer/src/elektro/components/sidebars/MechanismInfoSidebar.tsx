import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import Timestamp from "@/core/ui/timestamp";
import { MechanismFragment } from "../../api/graphql";
import { Fact, SectionHeader } from "./sidebarParts";

const Check = ({ title, result }: { title: string; result: unknown }) =>
  result == null ? null : (
    <div className="flex flex-col gap-1">
      <SectionHeader title={title} />
      <pre className="overflow-x-auto rounded-md border border-border/60 bg-muted/40 p-2 font-mono text-[10px]">
        {JSON.stringify(result, null, 2)}
      </pre>
    </div>
  );

/** The mechanism's facts: what identifies it, where it came from, and its last checks. */
export const MechanismInfoSidebar = ({ mechanism }: { mechanism: MechanismFragment }) => (
  <div className="flex flex-col gap-4 overflow-y-auto p-4">
    <div className="flex flex-col gap-1">
      <h2 className="break-all text-lg font-semibold">{mechanism.name}</h2>
      {mechanism.description && <p className="text-sm text-muted-foreground">{mechanism.description}</p>}
    </div>

    <div className="flex flex-col gap-1">
      <div className="text-xs font-semibold">Facts</div>
      <Fact label="Hash" value={<span className="break-all">{mechanism.hash}</span>} />
      <Fact label="Converter" value={mechanism.converter} />
      <Fact label="Stored" value={<Timestamp date={mechanism.createdAt} relative />} />
      {mechanism.creator && (
        <Fact
          label="By"
          value={<StructureDisplay identifier="@lok/user" id={mechanism.creator.sub} variant="avatar" className="h-4 w-4" />}
        />
      )}
      <Fact label="Pinned by" value={`${mechanism.neuronModels.length} models`} />
    </div>

    <Check title="Conversion check" result={mechanism.conversionCheck} />
    <Check title="Cross-engine validation" result={mechanism.validation} />
  </div>
);
