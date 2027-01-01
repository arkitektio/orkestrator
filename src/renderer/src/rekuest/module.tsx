// What this app offers an assistant designing a blok (registered with the app's own agent).
import "./agentTools";
import { TaskHookRunner } from "@/core/modules/taskhooks/TaskHookRunner";
import { providePortBlokRenderer } from "@/core/blok/portBlokSlot";
import { defineModule } from "@/core/modules/host/define";
import { REKUEST_ACTIONS } from "./actions";
import { ModuleRegistrar } from "./catalog/ModuleRegistrar";
import { EnhanceButton } from "./components/EnhanceButton";
import { BlokRenderHost } from "./components/functional/BlokRenderHost";
import { AgentUpdater } from "./components/functional/AgentUpdater";
import { TaskUpdater } from "./components/functional/TaskUpdater";
import { TaskIsland } from "./components/global/TaskIsland";
import { SessionStatusCard } from "./session/SessionStatusCard";
import { SessionSyncIndicator } from "./session/SessionSyncIndicator";
import { HomeTasks } from "./dashboard/HomeTasks";
import { AssignTrack } from "./human/AssignTrack";
import { HomeInbox } from "./human/HomeInbox";
import { REKUEST_DIALOGS } from "./dialogRegistry";
import { ActionDisplay } from "./displays/ActionDisplay";
import { AgentDisplay } from "./displays/AgentDisplay";
import { BlokDisplay } from "./displays/BlokDisplay";
import { DependencyDisplay } from "./displays/DependencyDisplay";
import { FiringDisplay } from "./displays/FiringDisplay";
import { ImplementationDisplay } from "./displays/ImplementationDisplay";
import { InterfaceDisplay } from "./displays/InterfaceDisplay";
import { MaterializedBlokDisplay } from "./displays/MaterializedBlokDisplay";
import { MemoryShelveDisplay } from "./displays/MemoryShelveDisplay";
import { ResolutionDisplay } from "./displays/ResolutionDisplay";
import { ScheduleDisplay } from "./displays/ScheduleDisplay";
import { ServiceDisplay } from "./displays/ServiceDisplay";
import { ShortcutDisplay } from "./displays/ShortcutDisplay";
import { SignalDisplay } from "./displays/SignalDisplay";
import { SpaceDisplay } from "./displays/SpaceDisplay";
import { StagedBlokDisplay } from "./displays/StagedBlokDisplay";
import { StateDisplay } from "./displays/StateDisplay";
import { StructureDisplay } from "./displays/StructureDisplay";
import { StructurePackageDisplay } from "./displays/StructurePackageDisplay";
import { TaskDisplay } from "./displays/TaskDisplay";
import { ToolboxDisplay } from "./displays/ToolboxDisplay";
import { TriggerDisplay } from "./displays/TriggerDisplay";
import { WiregramDisplay } from "./displays/WiregramDisplay";
import { manifest } from "./manifest";
import { REKUEST_OPERATIONS } from "./operations";
import { REKUEST_OPTION_SOURCES } from "./options";
import { service } from "./service";
import { REKUEST_NAV_LINKS } from "./navLinks";
import { REKUEST_PROFILE_SECTIONS } from "./profile/sections";
import { REKUEST_PROFILE_FEED } from "./profile/feed";
import { RekuestEntitySearch } from "./search";
import { PinnedSource } from "./palette/PinnedSource";
import { ClientFailedTasks } from "./sections/ClientFailedTasks";
import { DeviceAgents } from "./sections/DeviceAgents";
import { BackendAgents, PodActions } from "./sections/KabinetAgents";
import { RunOnSubmenu } from "./smart/RunOnSubmenu";
import { REKUEST_SECTIONS } from "./smart/sections";
import { PortBlokRenderer } from "./run/PortBlokRenderer";

// A port's own blok reads the agents of the run it is drawn for, which are rekuest's to
// know: the form's host draws it with this (see `core/blok/portBlokSlot.ts`).
providePortBlokRenderer(PortBlokRenderer);

export const REKUEST_MODULE = defineModule({
  manifest,
  serviceKey: service.key,
  builtins: {
    page: () => import("./RekuestNextModule"),
    navLinks: REKUEST_NAV_LINKS,
    displays: {
      "@rekuest/task": TaskDisplay,
      "@rekuest/action": ActionDisplay,
      "@rekuest/agent": AgentDisplay,
      "@rekuest/thing": AgentDisplay,
      "@rekuest/implementation": ImplementationDisplay,
      "@rekuest/schedule": ScheduleDisplay,
      "@rekuest/trigger": TriggerDisplay,
      "@rekuest/signal": SignalDisplay,
      "@rekuest/wiregram": WiregramDisplay,
      "@rekuest/firing": FiringDisplay,
      "@rekuest/service": ServiceDisplay,
      "@rekuest/shortcut": ShortcutDisplay,
      "@rekuest/state": StateDisplay,
      "@rekuest/dependency": DependencyDisplay,
      "@rekuest/resolution": ResolutionDisplay,
      "@rekuest/memoryshelve": MemoryShelveDisplay,
      "@rekuest/toolbox": ToolboxDisplay,
      "@rekuest/blok": BlokDisplay,
      "@rekuest/stagedblok": StagedBlokDisplay,
      "@rekuest/materialized_blok": MaterializedBlokDisplay,
      "@rekuest/space": SpaceDisplay,
      "@rekuest/structure": StructureDisplay,
      "@rekuest/interface": InterfaceDisplay,
      "@rekuest/structurepackage": StructurePackageDisplay,
    },
    dialogs: REKUEST_DIALOGS,
    actions: REKUEST_ACTIONS,
    pageSections: [
      {
        // The latest tasks on the home page.
        id: "rekuest.hometasks",
        title: "Latest tasks",
        placement: "main",
        slot: "home",
        priority: 20,
        match: { identifiers: ["@lok/user"] },
        Component: HomeTasks,
      },
      {
        // What a person is given, on the home page.
        id: "rekuest.homeinbox",
        title: "For you to do",
        placement: "main",
        slot: "home",
        priority: 30,
        match: { identifiers: ["@lok/user"] },
        Component: HomeInbox,
      },
      {
        // Every task acting on the object, and "Assign to…", beside every datum page's breadcrumbs.
        id: "rekuest.assigntrack",
        title: "Tasks",
        placement: "actions",
        slot: "pagebar",
        match: { datum: true },
        Component: AssignTrack,
      },
      {
        // Run the "enhance" collection's actions on a category (fill in its
        // description, image, ...).
        id: "rekuest.enhance",
        title: "Enhance",
        placement: "actions",
        match: { identifiers: ["@kraph/entitycategory", "@kraph/protocoleventcategory"] },
        Component: EnhanceButton,
      },
      {
        id: "rekuest.clientfailures",
        title: "Critical failures",
        placement: "main",
        match: { identifiers: ["@lok/client"] },
        Component: ClientFailedTasks,
      },
      {
        id: "rekuest.deviceagents",
        title: "Agents running here",
        placement: "main",
        match: { identifiers: ["@lok/device"] },
        Component: DeviceAgents,
      },
      {
        id: "rekuest.backendagents",
        title: "Agents",
        placement: "actions",
        match: { identifiers: ["@kabinet/backend"] },
        Component: BackendAgents,
      },
      {
        id: "rekuest.podactions",
        title: "Pod actions",
        placement: "actions",
        match: { identifiers: ["@kabinet/pod"] },
        Component: PodActions,
      },
    ],
    sections: REKUEST_SECTIONS,
    optionSources: REKUEST_OPTION_SOURCES,
    operations: REKUEST_OPERATIONS,
    // One "Run on" picker per menu, around (not inside) its command list.
    menuWrappers: [RunOnSubmenu],
    profileSections: REKUEST_PROFILE_SECTIONS,
    // Their agents and runs, in the profile's newest-first feed.
    profileFeed: REKUEST_PROFILE_FEED,
    background: [
      TaskUpdater,
      AgentUpdater,
      ModuleRegistrar,
      TaskHookRunner,
      BlokRenderHost,
    ],
    search: RekuestEntitySearch,
    // What you pinned, on an empty ⌘K.
    paletteSources: [PinnedSource],
    railIslands: [TaskIsland],
    // Beside the agent: whether live task and state updates flow.
    footerIndicators: [SessionSyncIndicator],
    // Settings → Connection: the session's state, and why it is down.
    statusCards: [SessionStatusCard],
  },
});
