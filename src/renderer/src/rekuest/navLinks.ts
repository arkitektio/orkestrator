import {
  AlarmClock,
  Archive,
  Box,
  Building2,
  Boxes,
  CalendarDays,
  CalendarPlus,
  FileJson,
  FilePlus2,
  FunctionSquare,
  Home,
  Inbox,
  Keyboard,
  LayoutPanelTop,
  Link2,
  ListChecks,
  Orbit,
  Package,
  Puzzle,
  Radio,
  RotateCcw,
  Server,
  Wrench,
  Zap,
} from "lucide-react";

import type { NavLinkDecl } from "@/core/modules/host/define";

/** The nav group the Calendar rail tile and the calendar pages' sidebar are made of. */
export const CALENDAR_GROUP = "Calendar";

/** rekuest's pages, for the ⌘K palette and its rail popout (a `navLinks` builtin). */
export const REKUEST_NAV_LINKS: NavLinkDecl[] = [
  { label: "Home", route: "/rekuest/home", group: "Run", icon: Home, home: true },
  { label: "Actions", route: "/rekuest/actions", keywords: ["nodes", "functions"], group: "Run", icon: FunctionSquare, description: "Everything your apps can do" },
  { label: "Tasks", route: "/rekuest/tasks", keywords: ["assignations", "runs"], group: "Run", icon: ListChecks, description: "Your running and past tasks" },
  { label: "Inbox", route: "/rekuest/inbox", keywords: ["todo", "to-do", "review", "approvals", "human"], group: "Run", icon: Inbox, description: "What waits on you" },
  { label: "Calendar", route: "/rekuest/calendar", keywords: ["calendar", "plans", "planned", "schedule", "booking", "book", "agenda", "week", "setup"], group: CALENDAR_GROUP, icon: CalendarDays, description: "Planned tasks and what they book" },
  { label: "Schedules", route: "/rekuest/automations?kind=clock", keywords: ["cron", "recurring", "timer", "every day", "repeat", "clock"], group: CALENDAR_GROUP, icon: AlarmClock, description: "Actions that run on a clock" },
  { label: "Resources", route: "/rekuest/resources", keywords: ["bookings", "booked", "setups", "machines", "free", "taken", "clashes"], group: CALENDAR_GROUP, icon: Boxes, description: "What is booked, thing by thing" },
  { label: "Things", route: "/rekuest/things", keywords: ["things", "holders", "setups", "instruments", "vibratome", "physical", "equipment"], group: CALENDAR_GROUP, icon: Box, description: "The lab's physical things" },
  { label: "Plan", route: "/rekuest/calendar?plan", keywords: ["plan", "schedule", "book", "later", "task for a person", "task for an app"], group: CALENDAR_GROUP, icon: CalendarPlus, description: "A task for a person or an app, at a time" },
  { label: "Org Tasks", route: "/rekuest/org-tasks", keywords: ["organization"], group: "Run", icon: Building2, description: "Tasks across the team" },
  { label: "Automations", route: "/rekuest/automations", keywords: ["schedules", "cron", "jobs", "recurring", "timer", "triggers", "rules", "on create", "events"], group: "Automate", icon: Zap, description: "Actions that run on a clock or when data changes" },
  { label: "Signals", route: "/rekuest/signals", keywords: ["events", "created", "updated", "deleted"], group: "Automate", icon: Radio, description: "What services announced" },
  { label: "Firings", route: "/rekuest/firings", keywords: ["triggers", "fired", "rejected", "replay", "log"], group: "Automate", icon: RotateCcw, description: "What triggers did with each signal" },
  { label: "Wiregrams", route: "/rekuest/wiregrams", keywords: ["import", "export", "automation documents"], group: "Automate", icon: FileJson, description: "Imported sets of automations" },
  { label: "Implementations", route: "/rekuest/implementations", keywords: ["templates"], group: "Apps", icon: Puzzle, description: "Actions per app" },
  { label: "Toolboxes", route: "/rekuest/toolboxes", group: "Apps", icon: Wrench, description: "Grouped actions" },
  { label: "Spaces", route: "/rekuest/spaces", group: "Apps", icon: Orbit, description: "Where agents live" },
  { label: "Services", route: "/rekuest/services", keywords: ["signals", "structures", "declared"], group: "Apps", icon: Server, description: "Who sends signals and owns structures" },
  { label: "Bloks", route: "/rekuest/materialized_bloks", keywords: ["materialized", "panels", "interfaces", "installed", "dashboards", "remix"], group: "Interfaces", icon: LayoutPanelTop, description: "Interfaces running on your agents" },
  { label: "App Bloks", route: "/rekuest/materialized_bloks/provided", keywords: ["materialized", "apps", "provided"], group: "Interfaces", icon: Package, description: "Bloks your apps bring along" },
  { label: "New Blok", route: "/rekuest/materialized_bloks?new", keywords: ["bsx", "editor", "create blok", "write", "templates", "remix"], group: "Interfaces", icon: FilePlus2, description: "Remix what agents bring, build from agents, or write one" },
  { label: "Shortcuts", route: "/rekuest/shortcuts", keywords: ["keyboard"], group: "Interfaces", icon: Keyboard, description: "Saved one-click runs" },
  { label: "Memory Shelves", route: "/rekuest/memoryshelves", keywords: ["memory", "drawers"], group: "Apps", icon: Archive, description: "What agents keep in memory" },
  { label: "Resolutions", route: "/rekuest/resolutions", keywords: ["dependencies", "resolved"], group: "Apps", icon: Link2, description: "Resolved dependencies" },
];
