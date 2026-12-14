import type { useDialog } from "@/core/dialogs/registry";
import { EventCategory } from "../../api/graphql";

type Dialogs = Pick<ReturnType<typeof useDialog>, "openDialog">;

/** What an event's editors need of it: its kind of record, its protocol, its time. */
export type EditableEvent = {
  id: string;
  category: EventCategory;
  protocol?: { id: string } | null;
  revision?: number | null;
  start?: string | null;
  end?: string | null;
};

/**
 * Its own editor: a measurement's, a protocol event's (against the protocol it followed), or an
 * occurrence's (also a procedure no protocol was followed for). The event pages' Edit opens the same.
 */
export const openEventEditor = (dialog: Dialogs, event: EditableEvent) => {
  if (event.category === EventCategory.Measurement) {
    dialog.openDialog("recordmeasurement", { measurement: event.id }, { size: "large" });
  } else if (event.category === EventCategory.Procedure && event.protocol) {
    dialog.openDialog("recordevent", { protocol: event.protocol.id, event: event.id }, { size: "large" });
  } else {
    dialog.openDialog("recordoccurrence", { event: event.id }, { size: "large" });
  }
};

/**
 * Move it in time, on a calendar; given `entity`, among that entity's other events (and its
 * lineage's), so the new day is picked in its story.
 */
export const openEventTime = (dialog: Dialogs, event: EditableEvent, entity?: string) =>
  dialog.openDialog("changeeventtime", {
    event: event.id,
    revision: event.revision ?? undefined,
    start: event.start,
    end: event.end,
    entity,
  });
