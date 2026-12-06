import { AlertTriangle, ArrowLeftRight, Check, Loader2, Redo2, RotateCcw, Undo2, Waypoints } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useSceneDisplayRemapBlock } from "../../scene/sceneHost";
import { coordinateRegistrationLink } from "../entry";
import { SessionControls } from "../panels/SessionPanel";
import { useRegistration, useRegistrationApi } from "../store/context";
import { useStagingPair } from "./context";
import { useStagingSave, type StagingOutcome } from "./useStagingSave";

const Note = (props: { children: React.ReactNode }) => (
  <div className="flex gap-1.5 text-xs text-warning">
    <AlertTriangle className="mt-0.5 size-3 shrink-0" />
    <span>{props.children}</span>
  </div>
);

/** What Create writes, chosen where the decision to create is made. */
const CreateBar = () => {
  const api = useRegistrationApi();
  const pair = useStagingPair();
  const phase = useRegistration((state) => state.session?.phase ?? null);
  const canUndo = useRegistration((state) => state.undoStack.length > 0);
  const canRedo = useRegistration((state) => state.redoStack.length > 0);
  const previewIssue = useRegistration((state) => state.previewIssue);
  const { plan, outcome, setOutcome, sharedName, setSharedName, create } = useStagingSave();
  // Under an axis remap the gizmo moves layers through a stretched space; the
  // edge it would save is not the one on screen.
  const remap = useSceneDisplayRemapBlock();

  const saving = phase === "saving";
  const blocked = !plan.ok || remap.blocked || (outcome === "shared" && !sharedName.trim());

  return (
    <div className="flex flex-col gap-2 border-t border-border pt-2">
      {previewIssue && <Note>Not previewed: {previewIssue}</Note>}
      {!plan.ok && <div className="text-xs text-destructive">{plan.reason}</div>}
      {remap.blocked && <Note>{remap.reason}</Note>}

      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-medium">Creates</div>
        <Select value={outcome} onValueChange={(value) => setOutcome(value as StagingOutcome)} disabled={saving}>
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="into" className="text-xs">
              {pair.moving.name} placed in {pair.fixed.name}
            </SelectItem>
            <SelectItem value="shared" className="text-xs">
              Both placed in a new coordinate system
            </SelectItem>
          </SelectContent>
        </Select>
        {outcome === "shared" && (
          <Input
            value={sharedName}
            onChange={(event) => setSharedName(event.target.value)}
            placeholder="Name of the new coordinate system"
            className="h-8 text-xs"
            disabled={saving}
          />
        )}
        <div className="text-[0.65rem] text-muted-foreground">
          {outcome === "into"
            ? `One registration, from ${pair.moving.name} to ${pair.fixed.name}. Every scene over ${pair.fixed.name} can then show what lives in ${pair.moving.name}.`
            : `A new shared coordinate system with ${pair.fixed.name}'s axes. ${pair.fixed.name} is placed in it as it is, ${pair.moving.name} by this alignment.`}{" "}
          Nothing exists until you create it.
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Button type="button" variant="ghost" size="icon-sm" disabled={!canUndo || saving} onClick={() => api.getState().undo()} title="Undo (⌘Z)">
          <Undo2 />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" disabled={!canRedo || saving} onClick={() => api.getState().redo()} title="Redo (⇧⌘Z)">
          <Redo2 />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" disabled={saving} onClick={() => api.getState().reset()} title="Back to where it started">
          <RotateCcw />
        </Button>
        <div className="flex-1" />
        <Button type="button" size="sm" disabled={blocked || saving} onClick={() => void create()}>
          {saving ? <Loader2 className="animate-spin" /> : <Check />} Create
        </Button>
      </div>
    </div>
  );
};

/** The staging sidebar: which system moves into which, how, and what Create writes. */
export const StagingPanel = () => {
  const pair = useStagingPair();
  const active = useRegistration((state) => state.session !== null);
  const { unmatched } = pair.correspondence;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-1 rounded border border-border p-2">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          <Waypoints className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{pair.moving.name}</span>
          <Button asChild type="button" variant="ghost" size="icon-sm" title="Swap: hold this one still and move the other">
            <Link to={coordinateRegistrationLink(pair.moving.id, pair.fixed.id)} replace>
              <ArrowLeftRight />
            </Link>
          </Button>
        </div>
        <div className="text-xs text-muted-foreground">moves · {pair.fixed.name} is held still</div>
        {unmatched.length > 0 && (
          <Note>
            {pair.fixed.name} has no axis for {unmatched.join(", ")} of {pair.moving.name}: not drawn here, and left
            out of the registration.
          </Note>
        )}
      </div>

      {active ? (
        <>
          <SessionControls />
          <CreateBar />
        </>
      ) : (
        <div className="text-xs text-muted-foreground">
          Nothing that lives in {pair.moving.name} can be drawn in this picture, so there is nothing to move. Swap the
          two, or align it from a coordinate system whose data can be shown.
        </div>
      )}
    </div>
  );
};
