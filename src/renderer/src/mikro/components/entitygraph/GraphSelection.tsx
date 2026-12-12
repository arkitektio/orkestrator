import { MikroEntity, MikroEvent } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { Database, FlaskConical, GitBranch, Layers, Minus, Plus, Share2, X } from "lucide-react";
import type React from "react";
import { EntityGraphNodeKind, type LineageNodeKind } from "../../api/graphql";
import { SMART_BY_KIND } from "../lineage/LineageNodes";
import { lineageLink } from "../lineage/lineageGraph";
import { entityGraphLink, type GraphNode, identifierOf, moreText, rootKindOf } from "./entityGraph";

const smartOf = (node: GraphNode) =>
  node.kind === EntityGraphNodeKind.Entity
    ? MikroEntity
    : node.kind === EntityGraphNodeKind.Event
      ? MikroEvent
      : node.lineageKind
        ? SMART_BY_KIND[node.lineageKind as LineageNodeKind]
        : undefined;

const Frame = ({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) => (
  <div className="flex w-80 flex-col gap-3 rounded-md border bg-popover p-3 text-popover-foreground shadow-md">
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1 truncate text-sm font-medium">{title}</div>
      <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={onClose} aria-label="Close">
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
    {children}
  </div>
);

const NameLink = ({ node }: { node: GraphNode }) => {
  const Smart = smartOf(node);
  return Smart && !node.coded ? (
    <Smart.DetailLink object={{ id: node.id }} className="truncate hover:underline">
      {node.name || "Unnamed"}
    </Smart.DetailLink>
  ) : (
    <span className={node.coded ? "truncate font-mono" : "truncate"}>{node.name || "Unnamed"}</span>
  );
};

/** A short list under the card: what an event used, the data it acquired. */
const Listed = ({ title, icon: Icon, nodes, onGo }: { title: string; icon: typeof Database; nodes: GraphNode[]; onGo: (path: string) => void }) =>
  nodes.length ? (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-muted-foreground">{title}</span>
      <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto text-xs">
        {nodes.map((node) => (
          <li key={node.key} className="flex min-w-0 items-center gap-1.5">
            <Icon className="size-3 shrink-0 text-muted-foreground" />
            <NameLink node={node} />
            {node.kind === EntityGraphNodeKind.Data && node.lineageKind && (
              <Button variant="ghost" size="sm" className="ml-auto h-6 px-1.5 text-[11px]" onClick={() => onGo(lineageLink(node.lineageKind as LineageNodeKind, node.id))}>
                <GitBranch className="mr-1 size-3" />
                Lineage
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  ) : null;

/**
 * The selected node: its card and object button, unfold or fold it, a new
 * graph (or for data, the lineage) from it; for an event, what it used and the
 * data it acquired.
 */
export const GraphSelection = ({
  node,
  isRoot,
  unfolded,
  onToggle,
  onClose,
  onGo,
  view,
  used = [],
  data = [],
}: {
  node: GraphNode;
  isRoot: boolean;
  unfolded: boolean;
  onToggle: () => void;
  onClose: () => void;
  onGo: (path: string) => void;
  view: string;
  used?: GraphNode[];
  data?: GraphNode[];
}) => {
  const identifier = identifierOf(node);
  const rootKind = rootKindOf(node);
  const Smart = smartOf(node);
  const more = node.hasMore ? moreText(node) : null;
  return (
    <Frame onClose={onClose} title={<NameLink node={node} />}>
      {identifier && !node.coded && <StructureDisplay identifier={identifier} id={node.id} variant="card" />}
      {node.coded && <p className="text-xs text-muted-foreground">Coded: you are blind to a project it is in, so only its code is shown.</p>}
      {node.setupName && <p className="text-xs text-muted-foreground">On {node.setupName}</p>}
      <Listed title="Used" icon={FlaskConical} nodes={used} onGo={onGo} />
      <Listed title="Data acquired" icon={Database} nodes={data} onGo={onGo} />
      {more && <p className="text-xs text-muted-foreground">Not drawn yet: {more}.</p>}
      <div className="flex flex-wrap gap-2">
        {Smart && !node.coded && <Smart.ObjectButton object={{ id: node.id }} />}
        {(node.hasMore || unfolded) && (
          <Button variant="outline" size="sm" onClick={onToggle}>
            {unfolded ? <Minus className="mr-2 h-3.5 w-3.5" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            {unfolded ? "Fold" : "Unfold"}
          </Button>
        )}
        {rootKind && !isRoot && (
          <Button variant="outline" size="sm" onClick={() => onGo(`${entityGraphLink(rootKind, node.id)}?view=${view}`)}>
            <Share2 className="mr-2 h-3.5 w-3.5" />
            Graph from here
          </Button>
        )}
        {node.kind === EntityGraphNodeKind.Data && node.lineageKind && (
          <Button variant="outline" size="sm" onClick={() => onGo(lineageLink(node.lineageKind as LineageNodeKind, node.id))}>
            <GitBranch className="mr-2 h-3.5 w-3.5" />
            Lineage
          </Button>
        )}
      </div>
    </Frame>
  );
};

/** A stack, until opened, lists who is in it. */
export const StackSelection = ({ members, onClose, onOpen }: { members: GraphNode[]; onClose: () => void; onOpen?: () => void }) => (
  <Frame
    onClose={onClose}
    title={
      <span className="flex items-center gap-1.5">
        <Layers className="h-3.5 w-3.5 text-muted-foreground" />
        {members.length} × {members[0]?.entityKind?.label ?? "thing"}
      </span>
    }
  >
    <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto text-sm">
      {members.map((member) => (
        <li key={member.key} className="flex min-w-0">
          <NameLink node={member} />
        </li>
      ))}
    </ul>
    {onOpen && (
      <Button variant="outline" size="sm" className="self-start" onClick={onOpen}>
        <Layers className="mr-2 h-3.5 w-3.5" />
        Draw each
      </Button>
    )}
  </Frame>
);
