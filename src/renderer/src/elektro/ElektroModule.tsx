import { ModuleLayout } from "@/core/layout/ModuleLayout";
import React from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import ExperimentPage from "./pages/ExperimentPage";
import ExperimentsPage from "./pages/ExperimentsPage";
import FilePage from "./pages/FilePage";
import FilesPage from "./pages/FilesPage";
import HomePage from "./pages/HomePage";
import ModelCollectionPage from "./pages/ModelCollectionPage";
import ModelCollectionsPage from "./pages/ModelCollectionsPage";
import ModelWorkspacePage from "./pages/ModelWorkspacePage";
import ModelWorkspacesPage from "./pages/ModelWorkspacesPage";
import NeuronModelEditorPage from "./pages/NeuronModelEditorPage";
import NeuronModelPage from "./pages/NeuronModelPage";
import FitSpecPage from "./pages/FitSpecPage";
import NeuronModelTreePage from "./pages/NeuronModelTreePage";
import NeuronModelsPage from "./pages/NeuronModelsPage";
import CellPage from "./pages/CellPage";
import SectionPage from "./pages/SectionPage";
import ArrayDatasetPage from "./pages/ArrayDatasetPage";
import ArrayDatasetSpecPage from "./pages/ArrayDatasetSpecPage";
import ArrayDatasetsPage from "./pages/ArrayDatasetsPage";
import { MechanismComparePage } from "./pages/MechanismComparePage";
import { MechanismPage } from "./pages/MechanismPage";
import { MechanismSimulatePage } from "./pages/MechanismSimulatePage";
import { ElektroZarrStoreProvider } from "./components/store/ElektroZarrStoreProvider";
import { ElektroParquetProvider } from "./components/store/parquetEngine";
import { NotFound } from "@/core/layout/fallbacks/NotFound";
import MechanismsPage from "./pages/MechanismsPage";
interface Props { }

export const ElektroModule: React.FC<Props> = () => {
  return (
    <ElektroZarrStoreProvider>
      <ElektroParquetProvider>
      <ModuleLayout>
      <Routes>
        <Route path="files/:id" element={<FilePage />} />
        <Route path="files" element={<FilesPage />} />
        <Route path="arraydatasets/spec/:spec" element={<ArrayDatasetSpecPage />} />
        <Route path="arraydatasets/:id" element={<ArrayDatasetPage />} />
        <Route path="experiments/:id" element={<ExperimentPage />} />
        <Route path="neuronmodels/:id" element={<NeuronModelPage />} />
        <Route path="neuronmodels/:id/edit" element={<NeuronModelEditorPage />} />
        <Route path="neuronmodels/:id/tree" element={<NeuronModelTreePage />} />
        <Route path="fitspecs/:id" element={<FitSpecPage />} />
        <Route path="cells/:id" element={<CellPage />} />
        <Route path="sections/:id" element={<SectionPage />} />
        <Route
          path="modelcollections/:id"
          element={<ModelCollectionPage />}
        />
        <Route
          path="modelworkspaces/:id"
          element={<ModelWorkspacePage />}
        />
        <Route path="modelworkspaces" element={<ModelWorkspacesPage />} />
        <Route path="arraydatasets" element={<ArrayDatasetsPage />} />
        <Route path="experiments" element={<ExperimentsPage />} />
        <Route path="neuronmodels" element={<NeuronModelsPage />} />
        <Route path="mechanisms/:id" element={<MechanismPage />} />
        <Route path="mechanisms/:id/compare" element={<MechanismComparePage />} />
        <Route path="mechanisms/:id/simulate" element={<MechanismSimulatePage />} />
        <Route path="modelcollections" element={<ModelCollectionsPage />} />
        <Route index element={<HomePage />} />
        <Route path="mechanisms" element={<MechanismsPage />} />
        {/* Cells and sections belong to a neuron model. */}
        <Route path="cells" element={<Navigate to="../neuronmodels" relative="path" replace />} />
        <Route path="sections" element={<Navigate to="../neuronmodels" relative="path" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </ModuleLayout>
      </ElektroParquetProvider>
    </ElektroZarrStoreProvider>
  );
};

export default ElektroModule;
