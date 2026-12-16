import { ModulePageList } from "@/core/layout/ModuleHome";
import { CALENDAR_GROUP } from "../navLinks";

/**
 * The calendar pages' sidebar: Calendar, Schedules, Resources, Things and Plan, as rekuest's home
 * lists the rest of rekuest's (the Calendar group of its `navLinks`, what the Calendar rail
 * tile's card lists too).
 */
export const CalendarNavSidebar = () => (
  <ModulePageList moduleKey="rekuest" only={[CALENDAR_GROUP]} className="p-2" />
);
