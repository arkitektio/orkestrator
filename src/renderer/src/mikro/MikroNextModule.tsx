import { NotFound } from "@/core/layout/fallbacks/NotFound";
import { ModuleLayout } from "@/core/layout/ModuleLayout";
import { Route, Routes, Navigate } from "react-router-dom";
import ArrayDatasetPage from "./pages/ArrayDatasetPage";
import ArrayDatasetSpecPage from "./pages/ArrayDatasetSpecPage";
import ArrayDatasetsPage from "./pages/ArrayDatasetsPage";
import AnnotationPage from "./pages/AnnotationPage";
import AnnotationsPage from "./pages/AnnotationsPage";
import ChartPage from "./pages/ChartPage";
import ChartsPage from "./pages/ChartsPage";
import GridPage from "./pages/GridPage";
import GridsPage from "./pages/GridsPage";
import FixturesPage from "./pages/FixturesPage";
import MeshCollectionsPage from "./pages/MeshCollectionsPage";
import CoordinateSystemPage from "./pages/CoordinateSystemPage";
import CoordinateSystemsPage from "./pages/CoordinateSystemsPage";
import FilePage from "./pages/FilePage";
import FilesPage from "./pages/FilesPage";
import DuplicatesPage from "./pages/DuplicatesPage";
import FolderPage from "./pages/FolderPage";
import FoldersPage from "./pages/FoldersPage";
import HomePage from "./pages/HomePage";
import LineagePage from "./pages/LineagePage";
import EntityGraphPage from "./pages/EntityGraphPage";
import DerivedLineagePage from "./pages/DerivedLineagePage";
import PeerHomePage from "./pages/PeerHomePage";
import TableDatasetPage from "./pages/TableDatasetPage";
import MeshCollectionPage from "./pages/MeshCollectionPage";
import MeshObjectPage from "./pages/MeshObjectPage";
import TableDatasetsPage from "./pages/TableDatasetsPage";
import SparseDatasetPage from "./pages/SparseDatasetPage";
import EntitiesPage from "./pages/EntitiesPage";
import EntityAtlasPage from "./pages/EntityAtlasPage";
import EntityPage from "./pages/EntityPage";
import EntityKindsPage from "./pages/EntityKindsPage";
import EntityKindPage from "./pages/EntityKindPage";
import EntityKindSchemaPage from "./pages/EntityKindSchemaPage";
import KindFeaturePage from "./pages/KindFeaturePage";
import TrashPage from "./pages/TrashPage";
import CommentsPage from "./pages/CommentsPage";
import EntityKindDataPage from "./pages/EntityKindDataPage";
import ReagentPage from "./pages/ReagentPage";
import ReagentsPage from "./pages/ReagentsPage";
import { SpecimensPage, StructuresPage } from "./pages/CategoryKindsPage";
import AtlasesPage from "./pages/AtlasesPage";
import AtlasPage from "./pages/AtlasPage";
import AtlasStructurePage from "./pages/AtlasStructurePage";
import InstrumentsPage from "./pages/InstrumentsPage";
import InstrumentPage from "./pages/InstrumentPage";
import PartsPage from "./pages/PartsPage";
import PartPage from "./pages/PartPage";
import StoragesPage from "./pages/StoragesPage";
import StoragePage from "./pages/StoragePage";
import ProtocolsPage from "./pages/ProtocolsPage";
import ProtocolPage from "./pages/ProtocolPage";
import SetupsPage from "./pages/SetupsPage";
import SetupPage from "./pages/SetupPage";
import PlanPage from "./pages/PlanPage";
import PlansPage from "./pages/PlansPage";
import CalendarPage from "./pages/CalendarPage";
import EventPage from "./pages/EventPage";
import EventsPage from "./pages/EventsPage";
import ScalarDatasetsPage from "./pages/ScalarDatasetsPage";
import ScalarDatasetPage from "./pages/ScalarDatasetPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectPage from "./pages/ProjectPage";
import ProjectDesignPage from "./pages/ProjectDesignPage";
import ProjectTablePage from "./pages/ProjectTablePage";
import { EditProtocolPage, NewProtocolPage } from "./pages/ProtocolEditPage";
import SparseDatasetsPage from "./pages/SparseDatasetsPage";
import FixturePage from "./pages/FixturePage";
import ScenesPage from "./pages/ScenesPage";
import CollaborationsPage from "./pages/CollaborationsPage";
import CollaborationPage from "./pages/CollaborationPage";
import ScenePage from "./pages/ScenePage";
import CoordinateRegistrationPage from "./pages/CoordinateRegistrationPage";
import SceneRegistrationPage from "./pages/SceneRegistrationPage";
import { LensPage } from "./pages/LensPage";
import LensesPage from "./pages/LensesPage";

export const MikroNextModule = () => {
  return (
    <ModuleLayout>
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="home" element={<HomePage />} />
        <Route path="folders/:id" element={<FolderPage />} />
        <Route path="folders" element={<FoldersPage />} />
        {/* Three segments, so it cannot be mistaken for arrayDatasets/:id. */}
        <Route path="arraydatasets/spec/:spec" element={<ArrayDatasetSpecPage />} />
        <Route path="arraydatasets/:id" element={<ArrayDatasetPage />} />
        <Route path="arraydatasets/:id/labels/:label" element={<ArrayDatasetPage />} />
        <Route path="arraydatasets" element={<ArrayDatasetsPage />} />
        <Route
          path="coordinatesystems/:id"
          element={<CoordinateSystemPage />}
        />
        {/* Its own page, opted into from a coordinate system. */}
        <Route path="coordinatesystems/:id/register" element={<CoordinateRegistrationPage />} />
        <Route path="coordinatesystems" element={<CoordinateSystemsPage />} />
        <Route path="lenses" element={<LensesPage />} />
        <Route path="lenses/:id" element={<LensPage />} />
        <Route path="files" element={<FilesPage />} />
        <Route path="duplicates" element={<DuplicatesPage />} />
        <Route path="annotations" element={<AnnotationsPage />} />
        <Route path="annotations/:id" element={<AnnotationPage />} />
        <Route path="scenes" element={<ScenesPage />} />
        <Route path="collaborations" element={<CollaborationsPage />} />
        <Route path="collaborations/:id" element={<CollaborationPage />} />
        <Route path="scenes/:id" element={<ScenePage />} />
        {/* Its own page, opted into from a scene — never a mode of ScenePage. */}
        <Route path="scenes/:id/register" element={<SceneRegistrationPage />} />
        <Route path="charts" element={<ChartsPage />} />
        <Route path="charts/:id" element={<ChartPage />} />
        <Route path="grids" element={<GridsPage />} />
        <Route path="fixtures" element={<FixturesPage />} />
        <Route path="meshcollections" element={<MeshCollectionsPage />} />
        <Route path="grids/:id" element={<GridPage />} />
        <Route path="peerhome/:id" element={<PeerHomePage />} />
        <Route path="files/:id" element={<FilePage />} />
        <Route path="lineage/:kind/:id" element={<LineagePage />} />
        <Route path="entitygraph/:kind/:id" element={<EntityGraphPage />} />
        <Route path="derived/:kind/:id" element={<DerivedLineagePage />} />
        <Route path="tabledatasets" element={<TableDatasetsPage />} />
        <Route path="tabledatasets/:id" element={<TableDatasetPage />} />
        <Route path="meshcollections/:id" element={<MeshCollectionPage />} />
        <Route path="meshobjects/:id" element={<MeshObjectPage />} />
        <Route path="sparsedatasets" element={<SparseDatasetsPage />} />
        <Route path="sparsedatasets/:id" element={<SparseDatasetPage />} />
        <Route path="fixtures/:id" element={<FixturePage />} />
        <Route path="entities" element={<EntitiesPage />} />
        <Route path="entities/:id" element={<EntityPage />} />
        <Route path="entities/:id/atlas" element={<EntityAtlasPage />} />
        <Route path="specimens" element={<SpecimensPage />} />
        <Route path="structures" element={<StructuresPage />} />
        <Route path="reagents" element={<ReagentsPage />} />
        <Route path="reagents/:id" element={<ReagentPage />} />
        <Route path="entitykinds" element={<EntityKindsPage />} />
        <Route path="entitykinds/:id" element={<EntityKindPage />} />
        <Route path="entitykinds/:id/schema" element={<EntityKindSchemaPage />} />
        <Route path="entitykinds/:id/data" element={<EntityKindDataPage />} />
        <Route path="entitykinds/:id/features/:feature" element={<KindFeaturePage />} />
        <Route path="atlases" element={<AtlasesPage />} />
        <Route path="atlases/:id" element={<AtlasPage />} />
        <Route path="atlases/:id/structures/:index" element={<AtlasStructurePage />} />
        <Route path="instruments" element={<InstrumentsPage />} />
        <Route path="instruments/:id" element={<InstrumentPage />} />
        <Route path="parts" element={<PartsPage />} />
        <Route path="parts/:id" element={<PartPage />} />
        <Route path="storages" element={<StoragesPage />} />
        <Route path="trash" element={<TrashPage />} />
        <Route path="comments" element={<CommentsPage />} />
        <Route path="storages/:id" element={<StoragePage />} />
        <Route path="protocols" element={<ProtocolsPage />} />
        <Route path="setups" element={<SetupsPage />} />
        <Route path="setups/:id" element={<SetupPage />} />
        <Route path="plans" element={<PlansPage />} />
        <Route path="plans/:id" element={<PlanPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="protocols/new" element={<NewProtocolPage />} />
        <Route path="protocols/:id" element={<ProtocolPage />} />
        <Route path="protocols/:id/edit" element={<EditProtocolPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/:id" element={<EventPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="projects/:id" element={<ProjectPage />} />
        <Route path="projects/:id/design" element={<ProjectDesignPage />} />
        <Route path="projects/:id/table" element={<ProjectTablePage />} />
        <Route path="scalardatasets" element={<ScalarDatasetsPage />} />
        <Route path="scalardatasets/:id" element={<ScalarDatasetPage />} />
        {/* A mesh object lives in its collection; a peer's home and a lineage need their id. */}
        <Route path="meshobjects" element={<Navigate to="../meshcollections" relative="path" replace />} />
        <Route path="peerhome" element={<Navigate to=".." relative="path" replace />} />
        <Route path="lineage" element={<Navigate to=".." relative="path" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </ModuleLayout>
  );
};

export default MikroNextModule;
