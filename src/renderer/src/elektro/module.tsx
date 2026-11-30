import { defineModule } from "@/core/modules/host/define";
import { shareWorkflowOperation } from "@/core/collaborations/shareWorkflow";
import { ShareWorkflowDocument } from "./api/graphql";
import { ELEKTRO_ACTIONS } from "./actions";
import { ELEKTRO_BLOKS } from "./bloks";
import { ArrayDatasetDisplay } from "./displays/ArrayDatasetDisplay";
import { ExperimentDisplay } from "./displays/ExperimentDisplay";
import { FileDisplay } from "./displays/FileDisplay";
import { ModelWorkspaceDisplay } from "./displays/ModelWorkspaceDisplay";
import { NeuronModelDisplay } from "./displays/NeuronModelDisplay";
import { ELEKTRO_FILE_DOWNLOADERS } from "./downloads";
import { ELEKTRO_TASK_HOOKS } from "./hooks/taskHooks";
import { ELEKTRO_DIALOGS } from "./dialogRegistry";
import { manifest } from "./manifest";
import { service } from "./service";
import { ELEKTRO_NAV_LINKS } from "./navLinks";
import { ELEKTRO_PROFILE_FEED } from "./profile/feed";

export const ELEKTRO_MODULE = defineModule({
  manifest,
  serviceKey: service.key,
  builtins: {
    // A workflow shared from rekuest asks every service for what it made (core/collaborations).
    operations: { "elektro.shareWorkflow": shareWorkflowOperation(service.key, ShareWorkflowDocument) },
    page: () => import("./ElektroModule"),
    navLinks: ELEKTRO_NAV_LINKS,
    displays: {
      "@elektro/neuronmodel": NeuronModelDisplay,
      "@elektro/modelworkspace": ModelWorkspaceDisplay,
      "@elektro/arraydataset": ArrayDatasetDisplay,
      "@elektro/experiment": ExperimentDisplay,
      "@elektro/file": FileDisplay,
    },
    dialogs: ELEKTRO_DIALOGS,
    actions: ELEKTRO_ACTIONS,
    // A neuron model and an experiment as blok components (`elektro/bloks`).
    bloks: ELEKTRO_BLOKS,
    // What they made (experiments, workspaces, neuron models, collections), in
    // the profile's newest-first feed.
    profileFeed: ELEKTRO_PROFILE_FEED,
    taskHooks: ELEKTRO_TASK_HOOKS,
    fileDownloaders: ELEKTRO_FILE_DOWNLOADERS,
  },
});
