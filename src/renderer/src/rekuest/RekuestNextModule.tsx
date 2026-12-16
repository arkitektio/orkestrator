import { ModuleLayout } from "@/core/layout/ModuleLayout";
import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Action from "./pages/ActionPage";
import Actions from "./pages/ActionsPage";
import AgentPage from "./pages/AgentPage";
import TaskPage from "./pages/TaskPage";
import Blok from "./pages/Blok";
import Bloks from "./pages/Bloks";
import ProvidedBloks from "./pages/ProvidedBloks";
import { EditBlokEditorPage, EditMaterializedBlokEditorPage, NewBlokEditorPage } from "./pages/BlokEditor";
import Dependency from "./pages/Dependency";
import AgentsPage from "./pages/AgentsPage";
import Home from "./pages/Home";
import Implementation from "./pages/ImplementationPage";
import ImplementationAssignPage from "./pages/ImplementationAssignPage";
import MemoryShelve from "./pages/MemoryShelve";
import MaterializedBlokPage from "./pages/MaterializedBlok";
import MaterializedBloks from "./pages/MaterializedBloks";
import ProvidedMaterializedBloks from "./pages/ProvidedMaterializedBloks";
import Shortcut from "./pages/Shortcut";
import Shortcuts from "./pages/Shortcuts";
import AutomationsPage from "./pages/AutomationsPage";
import SchedulePage from "./pages/SchedulePage";
import SignalPage from "./pages/SignalPage";
import SignalsPage from "./pages/SignalsPage";
import FiringPage from "./pages/FiringPage";
import FiringsPage from "./pages/FiringsPage";
import ServicePage from "./pages/ServicePage";
import ServicesPage from "./pages/ServicesPage";
import WiregramPage from "./pages/WiregramPage";
import WiregramsPage from "./pages/WiregramsPage";
import TriggerPage from "./pages/TriggerPage";
import Toolbox from "./pages/Toolbox";
import Toolboxes from "./pages/Toolboxes";
import StructurePackages from "./pages/StructurePackages";
import StructurePackage from "./pages/StructurePackage";
import StructurePage from "./pages/StructurePage";
import InterfacePage from "./pages/InterfacePage";
import InterfacesPage from "./pages/InterfacesPage";
import StructuresPage from "./pages/StructuresPage";
import TaskLogPage from "./pages/task/TaskLogPage";
import TasksPage from "./pages/TasksPage";
import OrgTasksPage from "./pages/OrgTasksPage";
import CalendarPage from "./pages/CalendarPage";
import ResourcesPage from "./pages/ResourcesPage";
import ThingsPage from "./pages/ThingsPage";
import InboxPage from "./human/InboxPage";
import ImplementationsPage from "./pages/ImplementationsPage";
import { ResolutionPage } from "./pages/ResolutionPage";
import AgentStatesPage from "./pages/agent/AgentStatesPage";
import AgentTasksPage from "./pages/agent/AgentTasksPage";
import AgentActionsPage from "./pages/agent/AgentActionsPage";
import AgentBloksPage from "./pages/agent/AgentBloksPage";
import AgentPanelPage from "./pages/agent/AgentPanelPage";
import AgentPanelsPage from "./pages/agent/AgentPanelsPage";
import StatePage from "./pages/StatePage";
import StatesPage from "./pages/StatesPage";
import ImplementationDependenciesPage from "./pages/implementation/ImplementationDependenciesPage";
import SpacePage from "./pages/SpacePage";
import SpacesPage from "./pages/SpacesPage";
import NewThingPage from "./pages/NewThingPage";
import { NotFound } from "@/core/layout/fallbacks/NotFound";
import MemoryShelves from "./pages/MemoryShelves";
import ResolutionsPage from "./pages/ResolutionsPage";

/**
 *
 * The Rekuest Module is the entrypoint to all specfic rekuest functionality.
 * It provides the routes for the rekuest module.
 */
/** `tasks/:id/space` and `tasks/:id/timeline` → the task page, stage on Space. */
const ToTaskStage = () => (
  <Navigate to={{ pathname: "..", search: "?stage=space" }} relative="path" replace />
);

const Module: React.FC = () => {
  return (
    <ModuleLayout>
      <Routes>
        <Route index element={<Home />} />
        <Route path="home" element={<Home />} />
        <Route path="actions/:id" element={<Action />} />
        <Route path="agents" element={<AgentsPage />} />
        <Route path="shortcuts/:id" element={<Shortcut />} />
        <Route path="shortcuts" element={<Shortcuts />} />
        <Route path="automations" element={<AutomationsPage />} />
        {/* the two lists are one page now; their old addresses keep working */}
        <Route path="schedules" element={<Navigate to={{ pathname: "../automations", search: "?kind=clock" }} relative="path" replace />} />
        <Route path="schedules/:id" element={<SchedulePage />} />
        <Route path="triggers" element={<Navigate to={{ pathname: "../automations", search: "?kind=signal" }} relative="path" replace />} />
        <Route path="triggers/:id" element={<TriggerPage />} />
        <Route path="signals" element={<SignalsPage />} />
        <Route path="signals/:id" element={<SignalPage />} />
        <Route path="firings" element={<FiringsPage />} />
        <Route path="firings/:id" element={<FiringPage />} />
        <Route path="wiregrams" element={<WiregramsPage />} />
        <Route path="wiregrams/:id" element={<WiregramPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="services/:id" element={<ServicePage />} />
        <Route path="toolboxes" element={<Toolboxes />} />
        <Route path="toolboxes/:id" element={<Toolbox />} />
        <Route path="actions" element={<Actions />} />
        <Route path="structurepackages" element={<StructurePackages />} />
        <Route path="structurepackages/:id" element={<StructurePackage />} />
        <Route path="resolutions/:id" element={<ResolutionPage />} />
        <Route path="structures/:id" element={<StructurePage />} />
        <Route path="structures" element={<StructuresPage />} />
        <Route path="interfaces/:id" element={<InterfacePage />} />
        <Route path="interfaces" element={<InterfacesPage />} />
        <Route path="memoryshelves/:id" element={<MemoryShelve />} />
        <Route path="bloks/provided" element={<ProvidedBloks />} />
        <Route path="bloks/new" element={<NewBlokEditorPage />} />
        <Route path="bloks/:id/edit" element={<EditBlokEditorPage />} />
        <Route path="bloks/:id" element={<Blok />} />
        <Route path="bloks" element={<Bloks />} />
        <Route path="materialized_bloks/provided" element={<ProvidedMaterializedBloks />} />
        <Route path="materialized_bloks" element={<MaterializedBloks />} />
        <Route path="materialized_bloks/:id" element={<MaterializedBlokPage />} />
        <Route path="materialized_bloks/:id/edit" element={<EditMaterializedBlokEditorPage />} />
        {/* A dependency is its implementation's: listed at implementations/:id/dependencies. */}
        <Route path="dependencies" element={<Navigate to="../implementations" relative="path" replace />} />
        <Route path="dependencies/:id" element={<Dependency />} />
        <Route path="implementations" element={<ImplementationsPage />} />
        <Route path="implementations/:id" element={<Implementation />} />
        <Route path="implementations/:id/dependencies" element={<ImplementationDependenciesPage />} />
        {/* The action's own interface for starting a run (its assign bloks), on a page of its own. */}
        <Route path="implementations/:id/assign" element={<ImplementationAssignPage />} />
        <Route path="agents/:id" element={<AgentPage />} />
        <Route path="agents/:id/states" element={<AgentStatesPage />} />
        <Route path="agents/:id/tasks" element={<AgentTasksPage />} />
        <Route path="agents/:id/actions" element={<AgentActionsPage />} />
        <Route path="agents/:id/bloks" element={<AgentBloksPage />} />
        <Route path="agents/:id/panels" element={<AgentPanelsPage />} />
        <Route path="agents/:id/panels/:panel" element={<AgentPanelPage />} />
        <Route path="spaces" element={<SpacesPage />} />
        <Route path="spaces/:id" element={<SpacePage />} />
        <Route path="states" element={<StatesPage />} />
        <Route path="states/:id" element={<StatePage />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="org-tasks" element={<OrgTasksPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="resources" element={<ResourcesPage />} />
        <Route path="things" element={<ThingsPage />} />
        <Route path="things/new" element={<NewThingPage />} />
        <Route path="inbox" element={<InboxPage />} />
        <Route path="tasks/:id" element={<TaskPage />} />
        <Route path="tasks/:id/log" element={<TaskLogPage />} />
        {/* Folded into the task page's stage; old links open it there. */}
        <Route path="tasks/:id/space" element={<ToTaskStage />} />
        <Route path="tasks/:id/timeline" element={<ToTaskStage />} />
        <Route path="memoryshelves" element={<MemoryShelves />} />
        <Route path="resolutions" element={<ResolutionsPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </ModuleLayout>
  );
};

export default Module;
