import { needsRoles, prefersSize } from "@/core/modules/host/dialogNeeds";
import { BindShortcutDialog } from "./components/dialogs/BindShortcutDialog";
import { CreateShortcutDialog } from "./components/dialogs/CreateShortcutDialog";
import { REKUEST_ADMIN } from "./roles";
import { AssignDialog } from "./forms/assign/AssignForm";
import { ExportToFileDialog } from "./dialogs/ExportToFileDialog";
import { FireTriggerDialog } from "./dialogs/FireTriggerDialog";
import { ExportBlokDialog } from "./dialogs/ExportBlokDialog";
import { ForkBlokDialog } from "./dialogs/ForkBlokDialog";
import { InstallBlokFileDialog } from "./dialogs/InstallBlokFileDialog";
import { MaterializeBlokDialog } from "./dialogs/MaterializeBlokDialog";
import { OpenBlokDialog } from "./dialogs/OpenBlokDialog";
import { PinRevisionDialog } from "./dialogs/PinRevisionDialog";
import { RematerializeBlokDialog } from "./dialogs/RematerializeBlokDialog";
import { RemixBlokDialog } from "./dialogs/RemixBlokDialog";
import { ReplyerAssignForm } from "./dialogs/ReplyerAssignForm";
import { ReportBugDialog } from "./dialogs/ReportBugDialog";
import { ShareWorkflowDialog } from "./dialogs/ShareWorkflowDialog";
import { RerunLostDialog } from "./dialogs/RerunLostDialog";
import {
  CreateAutomationDialog,
  EditScheduleDialog,
  EditTriggerDialog,
} from "./dialogs/AutomationDialog";
import { ExportWiregramDialog, ImportWiregramDialog } from "./dialogs/WiregramDialogs";
import { UpdateAgentForm } from "./forms/UpdateAgentForm";
import { AskPerformDialog, AskReviewDialog, NewTodoDialog } from "./human/AskPerson";
import { AssignToDialog } from "./human/AssignTo";
import { PlanDialog } from "./components/calendar/PlanDialog";
import { CreateSpaceDialog } from "./dialogs/CreateSpaceDialog";
import { AddSurfaceDialog } from "./dialogs/AddSurfaceDialog";
import { AddModelDialog } from "./dialogs/AddModelDialog";
import { PlaceInSpaceDialog } from "./dialogs/PlaceInSpaceDialog";

/**
 * rekuest's dialogs, by id (a `dialogs` builtin). Its own file, apart from
 * `module.tsx`, so the host can type `openDialog` from it without pulling in
 * the module's actions (whose type refers back to `useDialog`).
 */
export const REKUEST_DIALOGS = {
  // a person's inbox: ask someone to review the selection, or give them a to-do
  askreview: AskReviewDialog,
  askperform: AskPerformDialog,
  // a person and one of the things they do that takes the object
  assignto: prefersSize("medium", AssignToDialog),
  newtodo: NewTodoDialog,
  // the calendar: when, who, then what (the assign form follows)
  plantask: prefersSize("medium", PlanDialog),
  // a room of the lab, empty until things are placed in it
  createspace: CreateSpaceDialog,
  // a box in a room (a bench, a shelf): a surface thing, put down on the floor
  addsurface: AddSurfaceDialog,
  // a thing of a room drawn by a .glb model, uploaded as the thing's model
  addmodel: AddModelDialog,
  // an agent (a thing, a person, an app) put down in a room: the room picked from the agent, or the agent from the room
  placeinspace: PlaceInSpaceDialog,
  // an action or one implementation (`target`); a stacked form: one argument
  // per row reads better than a page-wide strip
  assign: prefersSize("medium", AssignDialog),
  createshortcut: CreateShortcutDialog,
  // agents' own bloks drawn together in a blok of your own
  remixblok: prefersSize("medium", RemixBlokDialog),
  // an admin pins a shortcut for members, in one app or every app
  bindshortcut: needsRoles(REKUEST_ADMIN, prefersSize("small", BindShortcutDialog)),
  // an action on a clock ("cron job") or on a signal: one builder for both
  createautomation: prefersSize("medium", CreateAutomationDialog),
  editschedule: prefersSize("medium", EditScheduleDialog),
  edittrigger: prefersSize("medium", EditTriggerDialog),
  // a trigger on a stored signal, by hand (a replay)
  firetrigger: prefersSize("medium", FireTriggerDialog),
  // automations as a document: in from a file, out of existing rules
  importwiregram: prefersSize("medium", ImportWiregramDialog),
  exportwiregram: prefersSize("medium", ExportWiregramDialog),
  updateagent: UpdateAgentForm,
  // a template an app provides → a template of your own, to edit or run on other agents
  forkblok: prefersSize("small", ForkBlokDialog),
  // a template → a blok: named and run on agents ("Install"; also a repository's or a file's second step)
  materializeblok: prefersSize("medium", MaterializeBlokDialog),
  // a blok → another of its template ("Install again"; "Make it your own" for one an app provides)
  rematerializeblok: prefersSize("medium", RematerializeBlokDialog),
  // a template, or the template of a blok → a blok file, saying what goes in and what stays
  exportblok: prefersSize("small", ExportBlokDialog),
  // a blok file → a template of this organization, then installed (`materializeblok`)
  installblokfile: prefersSize("medium", InstallBlokFileDialog),
  // a materialization → which revision of its blok it shows (latest, or one it stays at)
  pinrevision: prefersSize("small", PinRevisionDialog),
  // "Open in…" a blok whose args the selection leaves open: ask for the rest, then open it
  openblok: prefersSize("medium", OpenBlokDialog),
  // a failed task → lok's report form, prefilled
  reportbug: ReportBugDialog,
  // a root task → everything it made, on every connected service, in one of lok's collaborations
  shareworkflow: prefersSize("medium", ShareWorkflowDialog),
  // a LOST task that may already have acted → confirm before running again
  rerunlost: RerunLostDialog,
  // an action that answers an alpaka message, started on a fresh room
  alpakareplyerassign: ReplyerAssignForm,
  // any smart model → a file on disk, through a rekuest exporter action
  // (drag-out to the desktop, "Export to file")
  exporttofile: ExportToFileDialog,
};
