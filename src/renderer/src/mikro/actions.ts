import { buildDeleteAction } from "@/core/smart/localactions/builders/deleteAction";
import { cacheIdOfKey, preflightDeleteDerived, preflightDeletes } from "./lib/deletion/preflight";
import { toast } from "@/core/notify";
import type { ModuleServices } from "@/core/connection/arkitekt/host";
import {
  AutoVisualizeDocument,
  AutoVisualizeMutation,
  AutoVisualizeMutationVariables,
  CreateChartFromCoordinateSystemDocument,
  CreateChartFromCoordinateSystemMutation,
  CreateChartFromCoordinateSystemMutationVariables,
  CreateTraceChartLayerDocument,
  CreateTraceChartLayerMutation,
  CreateTraceChartLayerMutationVariables,
  CreateSceneFromCoordinateSystemDocument,
  CreateSceneFromCoordinateSystemMutation,
  CreateSceneFromCoordinateSystemMutationVariables,
  DeleteArrayDatasetDocument,
  DeleteTableDatasetDocument,
  DeleteChartDocument,
  DeleteDerivedDocument,
  DeleteCollaborationDocument,
  DeleteFolderDocument,
  DeleteFileDocument,
  DeleteFixtureDocument,
  FixturePlacementDocument,
  type FixturePlacementQuery,
  type FixturePlacementQueryVariables,
  PlaceableFixtureLensesDocument,
  type PlaceableFixtureLensesQuery,
  type PlaceableFixtureLensesQueryVariables,
  GetFixtureDocument,
  type GetFixtureQuery,
  type GetFixtureQueryVariables,
  DeleteLensDocument,
  DeleteSceneDocument,
  GetWholeLensDocument,
  GetWholeLensQuery,
  GetWholeLensQueryVariables,
  GetWindowLensSubjectDocument,
  CreateGridFromCoordinateSystemDocument,
  CreateGridFromCoordinateSystemMutation,
  CreateGridFromCoordinateSystemMutationVariables,
  CreateHeatmapGridLayerDocument,
  CreateCellsGridLayerDocument,
  DeleteGridDocument,
  GetGridsDocument,
  GetWindowLensSubjectQuery,
  GetWindowLensSubjectQueryVariables,
  CreateAnnotationChartLayerDocument,
  GetChartsDocument,
  GetCoordinateSystemDocument,
  GetFolderDocument,
  GetLensContainersDocument,
  GetLensContainersQuery,
  GetLensContainersQueryVariables,
  GetFoldersDocument,
  GetScenesDocument,
  GetFolderQuery,
  GetFolderQueryVariables,
  GetFolderPinsDocument,
  GetFolderPinsQuery,
  GetFolderPinsQueryVariables,
  PinFolderDocument,
  PinFolderMutation,
  PinFolderMutationVariables,
  PutFoldersInFolderDocument,
  PutFoldersInFolderMutation,
  PutFoldersInFolderMutationVariables,
  PutFilesInFolderMutation,
  PutFilesInFolderMutationVariables,
  PutFilesInFolderDocument,
  PutArrayDatasetsInFolderDocument,
  PutArrayDatasetsInFolderMutation,
  PutArrayDatasetsInFolderMutationVariables,
  PutTableDatasetsInFolderDocument,
  PutTableDatasetsInFolderMutation,
  PutTableDatasetsInFolderMutationVariables,
} from "@/mikro/api/graphql";
import { linkBuilder } from "@/core/smart/builder";
import { LineageNodeKind } from "@/mikro/api/graphql";
import { lineageLink } from "@/mikro/components/lineage/lineageGraph";
import { lensRegistry } from "@/mikro/lib/lenses/lensRegistry";
import { coordinateRegistrationLink, sceneRegistrationLink } from "@/mikro/components/registration/entry";
import { visualizationLink } from "@/mikro/lib/visualize";
import { LENS_IDENTIFIERS, isLensIdentifier } from "@/mikro/lenses";
import {
  Aperture,
  Box,
  Share2,
  Boxes,
  ChartSpline,
  ChartScatter,
  Clapperboard,
  Grid3x3,
  Eye,
  File,
  FolderInput,
  Table2,
  Layers,
  Pencil,
  Pin,
  Ruler,
  ScanSearch,
  Waypoints,
  GitBranch,
  GitBranchMinus,
  Upload,
} from "lucide-react";
import { Action } from "@/core/smart/localactions/LocalActionProvider";
import { getRefetchableQueriesForEntities } from "@/core/smart/localactions/helpers/refetch";
import { ENTITY_ACTIONS } from "./entityActions";
import { STORAGE_ACTIONS } from "./storageActions";
import { HARDWARE_ACTIONS } from "./hardwareActions";
import { SCHEDULE_ACTIONS } from "./scheduleActions";
import { lineageRootOf } from "./forms/collaboration/derivedSelection";

type MikroAction = Action<ModuleServices<"mikro">>;

// Show a space as whichever composition its axes call for, and answer with
// where it opens. The server decides between a chart and a scene, and refuses
// in prose a space that is neither: that refusal is the message the user sees.
const visualizeSystem = async (
  mikro: ModuleServices<"mikro">["mikro"],
  coordinateSystem: string,
): Promise<string> => {
  const { data } = await mikro.client.mutate<
    AutoVisualizeMutation,
    AutoVisualizeMutationVariables
  >({
    mutation: AutoVisualizeDocument,
    variables: { input: { coordinateSystem } },
    // Either list may have grown, and the system's page lists both kinds.
    refetchQueries: [GetScenesDocument, GetChartsDocument, GetGridsDocument, GetCoordinateSystemDocument],
  });

  const visualization = data?.autoVisualize;
  if (!visualization) {
    throw new Error('Visualizing returned neither a scene nor a chart');
  }
  return visualizationLink(visualization);
};

// The same for one lens: its selection and nothing else of its container. A
// scene is drawn on the lens' own page, named so it is the one on screen; a
// chart has its own page.
const visualizeLens = async (
  mikro: ModuleServices<"mikro">["mikro"],
  lens: string,
): Promise<string> => {
  const { data } = await mikro.client.mutate<
    AutoVisualizeMutation,
    AutoVisualizeMutationVariables
  >({
    mutation: AutoVisualizeDocument,
    variables: { input: { lens } },
    // The lens' page lists its scenes; awaited so it holds the new one by the
    // time we land there asking for it. Named, so only the queries on screen
    // run again: the dataset's, when the lens is an array's.
    refetchQueries: [GetScenesDocument, GetChartsDocument, GetGridsDocument, 'GetLens', 'GetArrayDataset'],
    awaitRefetchQueries: true,
  });

  const visualization = data?.autoVisualize;
  if (!visualization) {
    throw new Error('Visualizing returned neither a scene nor a chart');
  }
  // A chart and a grid have pages of their own; a scene is drawn on the lens' page.
  return visualization.__typename === 'Chart' || visualization.__typename === 'Grid'
    ? visualizationLink(visualization)
    : `${linkBuilder('mikro/lenses')(lens)}?scene=${encodeURIComponent(visualization.id)}`;
};

// What `Visualize` on a container shows: its whole lens, which every container
// is created with. `ensureWholeLens` names that row rather than minting one.
const VISUALIZED_CONTAINERS = [
  ['arrayDataset', 'dataset', '@mikro/arraydataset', 'array dataset', 'one layer per channel, in its own pixel grid'],
  ['tableDataset', 'tableDataset', '@mikro/tabledataset', 'table dataset', 'a chart along one metric column, a scene over several'],
  ['meshCollection', 'meshCollection', '@mikro/meshcollection', 'mesh collection', 'its meshes, in their own space'],
] as const;

// What `Show Lineage` starts from: everything the lineage walk can be rooted at
// that has a smart object to select it by.
const LINEAGE_ROOTS = [
  ['arrayDataset', '@mikro/arraydataset', LineageNodeKind.Dataset, 'array dataset'],
  ['file', '@mikro/file', LineageNodeKind.File, 'file'],
  ['tableDataset', '@mikro/tabledataset', LineageNodeKind.TableDataset, 'table dataset'],
  ['sparseDataset', '@mikro/sparsedataset', LineageNodeKind.SparseDataset, 'sparse dataset'],
  ['meshCollection', '@mikro/meshcollection', LineageNodeKind.MeshCollection, 'mesh collection'],
  ['scalarDataset', '@mikro/scalardataset', LineageNodeKind.ScalarDataset, 'scalar'],
] as const;

// What `Delete Derived` stands on: every lineage kind with a smart object.
const DELETE_DERIVED_ROOTS = [
  ...LINEAGE_ROOTS,
  ['fixture', '@mikro/fixture', LineageNodeKind.Fixture, 'fixture'],
  ['annotation', '@mikro/annotation', LineageNodeKind.Annotation, 'annotation'],
] as const;

// A lens has no lineage of its own (it writes no data); its container's is
// what someone standing on a lens means.
const lensContainer = (lens: GetLensContainersQuery['lenses'][number]): [LineageNodeKind, string] | undefined => {
  switch (lens.__typename) {
    case 'ArrayLens':
      return [LineageNodeKind.Dataset, lens.dataset.id];
    case 'TableLens':
      return [LineageNodeKind.TableDataset, lens.tableDataset.id];
    case 'SparseLens':
      return [LineageNodeKind.SparseDataset, lens.sparseDataset.id];
    case 'MeshLens':
      return [LineageNodeKind.MeshCollection, lens.meshCollection.id];
    case 'NetworkLens':
      return [LineageNodeKind.NetworkCollection, lens.networkCollection.id];
    case 'AnnotationLens':
      return [LineageNodeKind.AnnotationCollection, lens.annotationCollection.id];
    default:
      return undefined;
  }
};

/**
 * What can be put in a collaboration: mikro's hosted structures this module shows. What each
 * needs to be seen comes along (mikro's `depends`), and what is part of it is in it too.
 */
export const COLLABORATION_IDENTIFIERS = [
  '@mikro/scene',
  '@mikro/arraydataset',
  '@mikro/tabledataset',
  '@mikro/sparsedataset',
  '@mikro/meshcollection',
  '@mikro/annotation',
  '@mikro/chart',
  '@mikro/coordinatesystem',
  '@mikro/file',
  '@mikro/folder',
  ...LENS_IDENTIFIERS,
] as const

/** Who may make, fill and share collaborations: mikro and lok ask the same of a member. */
const COLLABORATING_ROLES = { anyOf: ['admin', 'editor'] } as const

/** Who may delete data mikro writes as an editor's (`deleteDerived`). */
const EDITING_ROLES = { anyOf: ['admin', 'editor'] } as const

export const MIKRO_ACTIONS: Record<string, MikroAction> = {
  ...ENTITY_ACTIONS,
  ...STORAGE_ACTIONS,
  ...SCHEDULE_ACTIONS,
  ...HARDWARE_ACTIONS,
  'add-to-collaboration': {
    title: 'Add to Collaboration',
    description: 'Put this in a collaboration, to share it with guests',
    icon: Share2,
    conditions: [
      { type: 'mixture', identifiers: [...COLLABORATION_IDENTIFIERS] },
      { type: 'nopartner' },
    ],
    roles: COLLABORATING_ROLES,
    execute: async ({ state, dialog }) => {
      const objects = state.left
        .filter((item) => (COLLABORATION_IDENTIFIERS as readonly string[]).includes(item.identifier))
        .map((item) => ({ identifier: item.identifier, id: item.id }))
      if (objects.length === 0) throw new Error('Nothing selected can be put in a collaboration')
      // Room for the lineage graph when something selected has derived data to pick from.
      const walkable = objects.some((object) => lineageRootOf(object) !== null)
      dialog.openDialog('addtocollaboration', { objects }, walkable ? { size: 'large' } : undefined)
    },
  },
  'share-collaboration': {
    title: 'Share',
    description: 'Make a link that grants this collaboration to whoever accepts it',
    icon: Share2,
    conditions: [
      { type: 'identifier', identifier: '@mikro/collaboration' },
      { type: 'nopartner' },
    ],
    roles: COLLABORATING_ROLES,
    execute: async ({ state, dialog }) => {
      const [collaboration] = state.left
      if (!collaboration) throw new Error('Which collaboration?')
      // Its id is the collaboration's key (`id: key`): lok's share dialog takes that.
      dialog.openDialog('sharecollaboration', { collaboration: collaboration.id }, { size: 'medium' })
    },
  },
  // The collaboration is lok's: this takes out only what mikro holds of it.
  'delete-collaboration': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Take everything out',
    identifier: '@mikro/collaboration',
    description: "Take everything Mikro holds out of the collaboration; the collaboration itself, and what other services hold, stay",
    service: 'mikro',
    typename: 'Collaboration',
    mutation: DeleteCollaborationDocument,
  }),
  // How this came to be and what was made from it, as a graph stepped
  // through from here.
  ...Object.fromEntries(
    LINEAGE_ROOTS.map(([key, identifier, kind, noun]): [string, MikroAction] => [
      `lineage-${key}`,
      {
        title: 'Show Lineage',
        description: `How this ${noun} came to be and what was made from it, with the tasks behind each step`,
        icon: GitBranch,
        conditions: [{ type: 'identifier', identifier }, { type: 'nopartner' }],
        execute: async ({ state, navigate }) => {
          const selected = state.left.find((item) => item.identifier === identifier);
          if (!selected?.id) {
            throw new Error(`No ${noun} selected for Show Lineage action`);
          }
          navigate(lineageLink(kind, selected.id));
        },
      },
    ]),
  ),
  // Everything made from this (derived data, crops along a shape, shapes
  // refined from it, series converted out of a file), transitively; it stays.
  ...Object.fromEntries(
    DELETE_DERIVED_ROOTS.map(([key, identifier, kind, noun]): [string, MikroAction] => [
      `delete-derived-${key}`,
      {
        title: 'Delete Derived',
        description: `Delete everything made from this ${noun}, and keep the ${noun}`,
        icon: GitBranchMinus,
        // `deleteDerived` is an editor's write (mikro_write, mikro_editor), even on a shape.
        roles: EDITING_ROLES,
        conditions: [{ type: 'identifier', identifier }, { type: 'nopartner' }],
        collections: ['io'],
        execute: async ({ state, services, confirm }) => {
          const client = services.mikro?.client;
          if (!client) {
            throw new Error('Mikro service is not available');
          }
          const ids = state.left.filter((item) => item.identifier === identifier).map((item) => item.id);
          if (ids.length === 0) return;

          const summary = await preflightDeleteDerived(client, kind, ids);
          if (summary.truncated) {
            throw new Error('More was made from this than one delete may take along. Delete what was made from it in parts, from the leaves.');
          }
          if (summary.blockers.length > 0) {
            throw new Error(`Cannot delete what was made from it: ${summary.blockers.join(' ')}`);
          }
          if (summary.skipIds.length > 0) {
            throw new Error(`Some of the selected were made from others of them, and would be deleted too. Select only the ${noun}s to keep.`);
          }
          if (summary.casualtyCount === 0) {
            toast(ids.length === 1 ? `Nothing was made from this ${noun}` : `Nothing was made from these ${noun}s`);
            return;
          }

          const confirmed = await confirm({
            title: ids.length === 1 ? `Delete what was made from this ${noun}?` : `Delete what was made from ${ids.length} ${noun}s?`,
            description: `${summary.description} The ${noun}${ids.length === 1 ? '' : 's'} ${ids.length === 1 ? 'stays' : 'stay'}. This action cannot be undone.`,
            confirmLabel: `Delete ${summary.casualtyCount}`,
            cancelLabel: 'Keep',
            destructive: true,
          });
          if (!confirmed) return;

          // Found before the eviction, while the cache still holds them: the
          // active queries showing what goes are refetched once it is gone. A
          // scene's crop sits at depth 5 (scene > layers > layer > lens >
          // dataset); 6 leaves room. Lists of it drop the evicted rows.
          const watching = getRefetchableQueriesForEntities(
            client,
            summary.casualtyKeys.flatMap((key) => {
              const ref = cacheIdOfKey(key);
              return ref ? [{ typename: ref.__typename, id: ref.id }] : [];
            }),
            6,
          );

          // One target failing never strands what the others already deleted
          // on screen: every answer is evicted, then one error says what failed.
          const deleted: string[] = [];
          const failures: unknown[] = [];
          for (const id of ids) {
            try {
              const { data } = await client.mutate({ mutation: DeleteDerivedDocument, variables: { input: { kind, id } } });
              deleted.push(...(data?.deleteDerived ?? []));
            } catch (error) {
              failures.push(error);
            }
          }
          for (const key of deleted) {
            const ref = cacheIdOfKey(key);
            if (ref) client.cache.evict({ id: client.cache.identify(ref) });
          }
          client.cache.gc();
          await Promise.allSettled(watching.map((query) => query.refetch()));
          if (failures.length === ids.length) throw failures[0];
          if (failures.length > 0) {
            throw new Error(`Deleted what was made from ${ids.length - failures.length} of ${ids.length} ${noun}s -- ${failures.length} failed.`);
          }
        },
      },
    ]),
  ),
  'lineage-lens': {
    title: 'Show Lineage',
    description: 'How the data this lens selects from came to be and what was made from it, with the tasks behind each step',
    icon: GitBranch,
    conditions: [
      { type: 'mixture', identifiers: [...LENS_IDENTIFIERS] },
      { type: 'nopartner' },
    ],
    execute: async ({ state, services, navigate }) => {
      const selected = state.left.find((item) => isLensIdentifier(item.identifier));
      if (!selected?.id) {
        throw new Error('No lens selected for Show Lineage action');
      }
      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }
      const { data } = await mikro.client.query<GetLensContainersQuery, GetLensContainersQueryVariables>({
        query: GetLensContainersDocument,
        variables: { ids: [selected.id] },
      });
      const lens = data.lenses.at(0);
      const root = lens && lensContainer(lens);
      if (!root) {
        throw new Error('This lens selects from nothing with a lineage');
      }
      navigate(lineageLink(...root));
    },
  },
  // One `Visualize` per container and one for a lens, all through the lens:
  // the server reads the axes of the space the selection lives in and answers
  // with a chart or a scene, and refuses in prose what is neither. To render at
  // physical scale instead, stage the lens from its page, which offers the
  // spaces it is registered into.
  ...Object.fromEntries(
    VISUALIZED_CONTAINERS.map(([key, filterKey, identifier, noun, shown]): [string, MikroAction] => [
      `visualize-${key}`,
      {
        title: 'Visualize',
        description: `Show this whole ${noun}: ${shown}`,
        icon: Eye,
        pinned: true,
        conditions: [{ type: 'identifier', identifier }, { type: 'nopartner' }],
        collections: [key],
        execute: async ({ state, services, navigate }) => {
          const selected = state.left.find((item) => item.identifier === identifier);
          if (!selected?.id) {
            throw new Error(`No ${noun} selected for Visualize action`);
          }
          const mikro = services.mikro;
          if (!mikro) {
            throw new Error('Mikro service is not available');
          }
          const lens = await lensRegistry(mikro.client).ensureWholeLens({ [filterKey]: selected.id });
          navigate(await visualizeLens(mikro, lens));
        },
      },
    ]),
  ),
  // Not a call on the lens' SPACE: showing a space draws whatever lives in it,
  // which behind a cut is its whole dataset. Naming the lens is what makes the
  // picture show the cut.
  'visualize-lens': {
    title: 'Visualize',
    description:
      'Show just this lens: its selection of the dataset, table, mesh, network or annotation collection, as a chart when it lies along one metric axis, as a scene otherwise',
    icon: Eye,
    pinned: true,
    conditions: [
      { type: 'mixture', identifiers: [...LENS_IDENTIFIERS] },
      { type: 'nopartner' },
    ],
    collections: ['lens'],
    execute: async ({ state, services, navigate }) => {
      const selected = state.left.find(
        (item) => isLensIdentifier(item.identifier),
      );

      if (!selected?.id) {
        throw new Error('No lens selected for Visualize action');
      }

      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }

      navigate(await visualizeLens(mikro, selected.id));
    },
  },
  // One dialog behind every selection: from a container it starts at the whole
  // of it, from a lens at that lens' slices or windows — a tighter cut of the
  // same data. The dialog reads the kind off what it is opened with.
  'create-lens-from-arrayDataset': {
    title: 'New Lens…',
    description:
      'Cut a selection out of this array dataset — a range of planes, a region, a timepoint — to open or process on its own',
    icon: ScanSearch,
    conditions: [
      { type: 'identifier', identifier: '@mikro/arraydataset' },
      { type: 'nopartner' },
    ],
    collections: ['arrayDataset'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/arraydataset',
      );
      if (!selected?.id) {
        throw new Error('No array dataset selected for New Lens action');
      }
      dialog.openDialog('createlens', { dataset: selected.id }, { size: 'medium' });
    },
  },
  'create-lens-from-lens': {
    title: 'New Lens From This…',
    description:
      'Start from this lens\' selection and cut again: a new lens over the same dataset, table or collection',
    icon: ScanSearch,
    conditions: [
      { type: 'mixture', identifiers: [...LENS_IDENTIFIERS] },
      { type: 'nopartner' },
    ],
    collections: ['lens'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => isLensIdentifier(item.identifier),
      );
      if (!selected?.id) {
        throw new Error('No lens selected for New Lens action');
      }
      dialog.openDialog('createlens', { lens: selected.id }, { size: 'medium' });
    },
  },
  ...Object.fromEntries(
    (
      [
        ['tableDataset', '@mikro/tabledataset', 'table dataset', 'a time range, a region'],
        ['sparseDataset', '@mikro/sparsedataset', 'sparse dataset', 'a range of rows or columns'],
        ['meshCollection', '@mikro/meshcollection', 'mesh collection', 'a box of space'],
      ] as const
    ).map(([key, identifier, noun, example]): [string, MikroAction] => [
      `create-lens-from-${key}`,
      {
        title: 'New Lens…',
        description: `Cut a selection out of this ${noun} — ${example} — to open or process on its own`,
        icon: ScanSearch,
        conditions: [{ type: 'identifier', identifier }, { type: 'nopartner' }],
        execute: async ({ state, dialog }) => {
          const selected = state.left.find((item) => item.identifier === identifier);
          if (!selected?.id) {
            throw new Error(`No ${noun} selected for New Lens action`);
          }
          dialog.openDialog('createlens', { [key]: selected.id }, { size: 'medium' });
        },
      },
    ]),
  ),
  // A table or a sparse dataset has a page of its own, but what is opened in a
  // viewer and handed to a task is its lens. Every container has one that cuts
  // nothing; this is the way to it from the container.
  ...Object.fromEntries(
    (
      [
        ['tableDataset', '@mikro/tabledataset', 'table dataset'],
        ['sparseDataset', '@mikro/sparsedataset', 'sparse dataset'],
      ] as const
    ).map(([key, identifier, noun]): [string, MikroAction] => [
      `open-whole-lens-from-${key}`,
      {
        title: 'Open as Lens',
        description: `Open the lens that selects this whole ${noun}: the page it is viewed and worked on from`,
        icon: Aperture,
        conditions: [{ type: 'identifier', identifier }, { type: 'nopartner' }],
        execute: async ({ state, services, navigate }) => {
          const selected = state.left.find((item) => item.identifier === identifier);
          if (!selected?.id) {
            throw new Error(`No ${noun} selected for Open as Lens action`);
          }
          const mikro = services.mikro;
          if (!mikro) {
            throw new Error('Mikro service is not available');
          }
          const { data } = await mikro.client.query<GetWholeLensQuery, GetWholeLensQueryVariables>({
            query: GetWholeLensDocument,
            variables: { filters: { [key]: selected.id, sliced: false } },
          });
          const whole = data.lenses.at(0);
          if (!whole) {
            throw new Error(`This ${noun} has no whole lens`);
          }
          navigate(linkBuilder('mikro/lenses')(whole.id));
        },
      },
    ]),
  ),
  'rename-lens': {
    title: 'Name Lens…',
    description:
      'Name the positions this lens pins (a channel, a frame), or clear the name: every lens through them is called by it',
    icon: Pencil,
    conditions: [
      { type: 'mixture', identifiers: [...LENS_IDENTIFIERS] },
      { type: 'nopartner' },
    ],
    collections: ['lens'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => isLensIdentifier(item.identifier),
      );
      if (!selected?.id) {
        throw new Error('No lens selected for Name Lens action');
      }
      dialog.openDialog('renamelens', { lens: selected.id }, { size: 'small' });
    },
  },
  'visualize-coordinatesystem': {
    title: 'Visualize',
    description:
      'Show what already resides in this coordinate system: as a chart when it has one metric axis, as a scene otherwise',
    icon: Eye,
    pinned: true,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'nopartner' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, services, navigate }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );

      if (!selected?.id) {
        throw new Error('No coordinate system selected for Visualize action');
      }

      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }

      navigate(await visualizeSystem(mikro, selected.id));
    },
  },
  // The two explicit bootstraps: for a say in the kind `Visualize` picks.
  'create-scene-from-coordinatesystem': {
    title: 'Create Scene',
    description:
      'Mirror this coordinate system into a new scene, materializing the sources registered into it as layers',
    icon: Clapperboard,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'nopartner' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, services, navigate }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );

      if (!selected?.id) {
        throw new Error('No coordinate system selected for Create Scene action');
      }

      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }

      const { data } = await mikro.client.mutate<
        CreateSceneFromCoordinateSystemMutation,
        CreateSceneFromCoordinateSystemMutationVariables
      >({
        mutation: CreateSceneFromCoordinateSystemDocument,
        // `policy` is left to the server default (nchildren cap, meshes on,
        // tables untransformed).
        variables: { input: { coordinateSystem: selected.id } },
        // Refresh the global scene list and the source system's page, whose
        // Scenes section lists exactly this inverse relation.
        refetchQueries: [GetScenesDocument, GetCoordinateSystemDocument],
      });

      const scene = data?.createSceneFromCoordinateSystem;
      if (!scene) {
        throw new Error('Scene creation returned no scene');
      }

      navigate(linkBuilder('mikro/scenes')(scene.id));
    },
  },
  'create-chart-from-coordinatesystem': {
    title: 'Create Chart',
    description:
      'Draw what is already laid along this coordinate system\'s axis as a new chart: its arrays as traces, its tables as series',
    icon: ChartSpline,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'nopartner' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, services, navigate }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );

      if (!selected?.id) {
        throw new Error('No coordinate system selected for Create Chart action');
      }

      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }

      // A chart is laid out along ONE metric axis. Whether this system is
      // such a space is the server's call (`Visualize` asks it to choose);
      // here the kind is insisted on, so its refusal is the message shown.
      const { data } = await mikro.client.mutate<
        CreateChartFromCoordinateSystemMutation,
        CreateChartFromCoordinateSystemMutationVariables
      >({
        mutation: CreateChartFromCoordinateSystemDocument,
        // `policy` is left to the server default (the nchildren cap).
        variables: { input: { coordinateSystem: selected.id } },
        // The global chart list, and the system's page: its Visualizations
        // tab lists exactly this inverse relation.
        refetchQueries: [GetChartsDocument, GetCoordinateSystemDocument],
      });

      const chart = data?.createChartFromCoordinateSystem;
      if (!chart) {
        throw new Error('Chart creation returned no chart');
      }

      navigate(linkBuilder('mikro/charts')(chart.id));
    },
  },
  'create-grid-from-coordinatesystem': {
    title: 'Show as Grid',
    description:
      'Lay out the members of this space\'s one or two enumerating axes as rows and columns: its matrices and arrays as heatmaps, its tables as cells',
    icon: Grid3x3,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'nopartner' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, services, navigate }) => {
      const selected = state.left.find((item) => item.identifier === '@mikro/coordinatesystem');
      if (!selected?.id) throw new Error('No coordinate system selected for Show as Grid');
      const mikro = services.mikro;
      if (!mikro) throw new Error('Mikro service is not available');
      // Whether the space is one of members is the server's call: its refusal
      // (a measured axis, three axes) is the message shown.
      const { data } = await mikro.client.mutate<
        CreateGridFromCoordinateSystemMutation,
        CreateGridFromCoordinateSystemMutationVariables
      >({
        mutation: CreateGridFromCoordinateSystemDocument,
        variables: { input: { coordinateSystem: selected.id } },
        refetchQueries: [GetGridsDocument, GetCoordinateSystemDocument],
      });
      const grid = data?.createGridFromCoordinateSystem;
      if (!grid) throw new Error('Grid creation returned no grid');
      navigate(linkBuilder('mikro/grids')(grid.id));
    },
  },
  'plot-tabledataset': {
    title: 'Plot',
    description: 'Draw this table\'s rows at the values of its columns: one against another, or the distribution of one per group',
    icon: ChartScatter,
    conditions: [
      { type: 'identifier', identifier: '@mikro/tabledataset' },
      { type: 'nopartner' },
    ],
    collections: ['tabledataset'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find((item) => item.identifier === '@mikro/tabledataset');
      if (!selected?.id) throw new Error('No table selected for Plot');
      dialog.openDialog('plottable', { table: selected.id }, { size: 'medium' });
    },
  },
  'plot-tablelens': {
    title: 'Plot',
    description: 'Draw the rows this lens keeps at the values of their columns',
    icon: ChartScatter,
    conditions: [
      { type: 'identifier', identifier: '@mikro/tablelens' },
      { type: 'nopartner' },
    ],
    collections: ['lens'],
    execute: async ({ state, services, dialog }) => {
      const selected = state.left.find((item) => item.identifier === '@mikro/tablelens');
      if (!selected?.id) throw new Error('No lens selected for Plot');
      const mikro = services.mikro;
      if (!mikro) throw new Error('Mikro service is not available');
      const { data } = await mikro.client.query<GetWindowLensSubjectQuery, GetWindowLensSubjectQueryVariables>({
        query: GetWindowLensSubjectDocument,
        variables: { id: selected.id },
      });
      if (data.lens.__typename !== 'TableLens') throw new Error('Only a table lens can be plotted');
      dialog.openDialog('plottable', { table: data.lens.tableDataset.id, lens: selected.id }, { size: 'medium' });
    },
  },
  // A lens dropped on a grid: an array or a sparse matrix is a heatmap, a table
  // its cells. The server checks it covers the grid's rows and columns.
  'add-lens-to-grid': {
    title: 'Draw in Grid',
    description: 'Draw this lens in the grid it was dropped on: an array or a matrix as a heatmap, a table as cells',
    icon: Grid3x3,
    conditions: [
      { type: 'identifier', identifier: '@mikro/grid' },
      { type: 'pmixture', identifiers: [...LENS_IDENTIFIERS] },
    ],
    collections: ['grid'],
    execute: async ({ state, services }) => {
      const grid = state.left.find((item) => item.identifier === '@mikro/grid');
      const lenses = (state.right ?? []).filter((item) => isLensIdentifier(item.identifier));
      if (!grid?.id || lenses.length === 0) throw new Error('Draw in Grid needs both a grid and a lens');
      const mikro = services.mikro;
      if (!mikro) throw new Error('Mikro service is not available');
      // What each lens selects over, asked of all of them at once.
      const { data } = await mikro.client.query<GetLensContainersQuery, GetLensContainersQueryVariables>({
        query: GetLensContainersDocument,
        variables: { ids: lenses.map((lens) => lens.id) },
      });
      const kinds = new Map(data.lenses.map((lens) => [lens.id, lens.__typename]));
      try {
        for (const lens of lenses) {
          const kind = kinds.get(lens.id);
          if (kind !== 'ArrayLens' && kind !== 'SparseLens' && kind !== 'TableLens') {
            throw new Error('A grid draws arrays, sparse matrices and tables; this lens selects over none of them');
          }
          await mikro.client.mutate({
            mutation: kind === 'TableLens' ? CreateCellsGridLayerDocument : CreateHeatmapGridLayerDocument,
            variables: { input: { grid: grid.id, lens: lens.id } },
          });
        }
      } finally {
        // The grid once, after every layer it gained (and after a refusal, for those it did).
        await mikro.client.refetchQueries({ include: ['GetGrid'] });
      }
    },
  },
  'delete-mikro-grid': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Grid',
    identifier: '@mikro/grid',
    description: 'Delete the grid and its layers. The data they drew and the space it lays out are untouched',
    service: 'mikro',
    typename: 'Grid',
    mutation: DeleteGridDocument,
  }),
  // The three registration entry points. All open the same dialog; they differ
  // only in which of its two slots the entry point can already fill.
  //
  // A partner action's `state.left` is the drop target and `state.right` the
  // dragged payload, so these three read: "drop a dataset ON a system",
  // "register FROM a system's page", "register a dataset INTO something".
  'register-into-coordinatesystem': {
    title: 'Register…',
    description:
      'Author an edge placing a dataset, table or another space into this coordinate system',
    icon: Waypoints,
    pinned: true,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'nopartner' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );
      if (!selected?.id) {
        throw new Error('No coordinate system selected for Register action');
      }
      dialog.openDialog(
        'register',
        { target: selected.id },
      );
    },
  },
  'register-arrayDataset-into-coordinatesystem': {
    title: 'Register Dataset Here',
    description: 'Place this dataset into the coordinate system it was dropped on',
    icon: Waypoints,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'partner', partner: '@mikro/arraydataset' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, dialog }) => {
      const target = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );
      const dataset = state.right?.find(
        (item) => item.identifier === '@mikro/arraydataset',
      );
      if (!target?.id || !dataset?.id) {
        throw new Error('Register needs both a coordinate system and a dataset');
      }
      dialog.openDialog(
        'register',
        {
          target: target.id,
          source: { kind: 'arrayDataset', id: dataset.id },
        }
      );
    },
  },
  'register-tabledataset-into-coordinatesystem': {
    title: 'Register Table Here',
    description: 'Place this table into the coordinate system it was dropped on',
    icon: Waypoints,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'partner', partner: '@mikro/tabledataset' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, dialog }) => {
      const target = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );
      const table = state.right?.find(
        (item) => item.identifier === '@mikro/tabledataset',
      );
      if (!target?.id || !table?.id) {
        throw new Error('Register needs both a coordinate system and a table');
      }
      dialog.openDialog(
        'register',
        {
          target: target.id,
          source: { kind: 'tabledataset', id: table.id },
        }
      );
    },
  },
  'calibrate-arrayDataset': {
    title: 'Calibrate…',
    description:
      "Create a physical space for this dataset's pixels: a pixel size, a unit per axis",
    icon: Ruler,
    conditions: [
      { type: 'identifier', identifier: '@mikro/arraydataset' },
      { type: 'nopartner' },
    ],
    collections: ['arrayDataset'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/arraydataset',
      );
      if (!selected?.id) {
        throw new Error('No dataset selected for Calibrate action');
      }
      dialog.openDialog(
        'calibrate',
        { dataset: selected.id }
      );
    },
  },
  'register-arrayDataset-into': {
    title: 'Register Into…',
    description:
      "Place this dataset into a coordinate system: a scene's world, an atlas hub, or any other space",
    icon: Waypoints,
    conditions: [
      { type: 'identifier', identifier: '@mikro/arraydataset' },
      { type: 'nopartner' },
    ],
    collections: ['arrayDataset'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/arraydataset',
      );
      if (!selected?.id) {
        throw new Error('No dataset selected for Register Into action');
      }
      dialog.openDialog(
        'register',
        { source: { kind: 'arrayDataset', id: selected.id } }
      );
    },
  },
  'add-layer-to-scene': {
    title: 'Add Layer',
    description:
      'Add anything reachable from this scene\'s world coordinate system — images, tables, meshes or annotations — as a new layer',
    icon: Layers,
    conditions: [
      { type: 'identifier', identifier: '@mikro/scene' },
      { type: 'nopartner' },
    ],
    collections: ['scene'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/scene',
      );

      if (!selected?.id) {
        throw new Error('No scene selected for Add Layer action');
      }

      dialog.openDialog(
        'addlayer',
        { scene: selected.id }
      );
    },
  },
  // A lens dropped on a scene: the same dialog, already past the picker. Any
  // kind of lens — the dialog finds it among what the scene's world reaches.
  'add-lens-to-scene': {
    title: 'Add as Layer…',
    description: 'Draw this lens in the scene it was dropped on',
    icon: Layers,
    conditions: [
      { type: 'identifier', identifier: '@mikro/scene' },
      { type: 'pmixture', identifiers: [...LENS_IDENTIFIERS] },
    ],
    collections: ['scene'],
    execute: async ({ state, dialog }) => {
      const scene = state.left.find((item) => item.identifier === '@mikro/scene');
      const lens = (state.right ?? []).find((item) => isLensIdentifier(item.identifier));
      if (!scene?.id || !lens?.id) {
        throw new Error('Add as Layer needs both a scene and a lens');
      }
      dialog.openDialog(
        'addlayer',
        { scene: scene.id, lens: lens.id }
      );
    },
  },
  // Interactive registration is its own PAGE (mikro/pages/
  // SceneRegistrationPage — the workspace in components/registration composed
  // over the viewer), not a dialog and not a mode of the scene page: aligning
  // data means looking at it, and the scene page stays a viewer. This action is
  // the way in. Layers carry no smart identifier of their own, so the entry
  // point is the scene; which layer to move is picked there, next to the reason
  // any layer cannot be.
  'register-scene-interactively': {
    title: 'Align Layers…',
    description:
      'Open the registration page for this scene: overlay a layer on the others, move it into place by hand or with landmark pairs, and save the result as its registration',
    icon: Waypoints,
    conditions: [
      { type: 'identifier', identifier: '@mikro/scene' },
      { type: 'nopartner' },
    ],
    collections: ['scene'],
    execute: async ({ state, navigate }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/scene',
      );

      if (!selected?.id) {
        throw new Error('No scene selected for Align Layers action');
      }

      navigate(sceneRegistrationLink(selected.id));
    },
  },
  // Aligning two coordinate systems nothing connects yet is a page too
  // (mikro/pages/CoordinateRegistrationPage): both are previewed in one
  // picture and nothing is written until Create. Two ways in: from one system
  // (the page asks which other), or by dropping one system on another — the
  // drop target (`state.left`) is held still, the dragged one moves.
  'align-coordinatesystem-interactively': {
    title: 'Align Another Coordinate System…',
    description:
      'Show another coordinate system over this one, move it into place by hand or with landmark pairs, and create the registration between them',
    icon: Waypoints,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'nopartner' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, navigate }) => {
      const selected = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );
      if (!selected?.id) {
        throw new Error('No coordinate system selected for Align action');
      }
      navigate(coordinateRegistrationLink(selected.id));
    },
  },
  'align-coordinatesystem-onto-coordinatesystem': {
    title: 'Align Onto This',
    description:
      'Show the dragged coordinate system over this one and move it into place; nothing is created until you say so',
    icon: Waypoints,
    conditions: [
      { type: 'identifier', identifier: '@mikro/coordinatesystem' },
      { type: 'partner', partner: '@mikro/coordinatesystem' },
    ],
    collections: ['coordinatesystem'],
    execute: async ({ state, navigate }) => {
      const fixed = state.left.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );
      const moving = state.right?.find(
        (item) => item.identifier === '@mikro/coordinatesystem',
      );
      if (!fixed?.id || !moving?.id || fixed.id === moving.id) {
        throw new Error('Aligning needs two different coordinate systems');
      }
      navigate(coordinateRegistrationLink(fixed.id, moving.id));
    },
  },
  'update-mikro-folder': {
    title: 'Rename / Update Folder',
    description: 'Open the update dialog for this folder',
    icon: Pencil,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'nopartner' },
    ],
    collections: ['folder'],
    execute: async ({ state, services, dialog }) => {
      const selectedFolder = state.left.find(
        (item) => item.identifier === '@mikro/folder',
      );

      if (!selectedFolder?.id) {
        throw new Error('No folder selected for Rename / Update Folder action');
      }

      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }

      const { data } = await mikro.client.query<
        GetFolderQuery,
        GetFolderQueryVariables
      >({
        query: GetFolderDocument,
        variables: {
          id: selectedFolder.id,
        },
        fetchPolicy: 'network-only',
      });

      if (!data?.folder) {
        throw new Error('Unable to load folder for update dialog');
      }

      dialog.openDialog('updatefolder', { folder: data.folder });
    },
  },
  'pin-mikro-folder': {
    title: 'Pin / Unpin Folder',
    description: 'Pin this folder for quick access, or unpin it if it already is',
    icon: Pin,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'nopartner' },
    ],
    collections: ['folder'],
    execute: async ({ state, services }) => {
      const folders = state.left.filter(
        (item) => item.identifier === '@mikro/folder',
      );

      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }

      // The menu only knows the structure, not whether it is pinned: one
      // question for all of them, then the lists once at the end.
      const { data } = await mikro.client.query<
        GetFolderPinsQuery,
        GetFolderPinsQueryVariables
      >({
        query: GetFolderPinsDocument,
        variables: { ids: folders.map((folder) => folder.id) },
        fetchPolicy: 'network-only',
      });
      const pinned = new Map(data.folders.map((folder) => [folder.id, folder.pinned]));

      for (const folder of folders) {
        await mikro.client.mutate<
          PinFolderMutation,
          PinFolderMutationVariables
        >({
          mutation: PinFolderDocument,
          variables: { id: folder.id, pin: !pinned.get(folder.id) },
        });
      }
      await mikro.client.refetchQueries({ include: [GetFoldersDocument] });
    },
  },
  // Fixtures: hardware around the sample, one glTF each. Uploaded into a
  // folder, dropped on a scene like any container.
  'upload-fixture': {
    title: 'Upload Fixture…',
    description: 'Upload a binary glTF (.glb) of a coverslip, dish or holder into this folder',
    icon: Upload,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'nopartner' },
    ],
    collections: ['folder'],
    execute: async ({ state, dialog }) => {
      const folder = state.left.find((item) => item.identifier === '@mikro/folder');
      dialog.openDialog('uploadfixture', { folder: folder?.id }, { size: 'small' });
    },
  },
  // The model itself dropped on a scene, as `add-lens-to-scene` takes its lens:
  // the add-layer dialog, already past the picker.
  'add-fixture-to-scene': {
    title: 'Add as Layer…',
    description: 'Place this fixture in the scene it was dropped on',
    icon: Box,
    conditions: [
      { type: 'identifier', identifier: '@mikro/scene' },
      { type: 'pidentifier', identifier: '@mikro/fixture' },
    ],
    collections: ['scene'],
    execute: async ({ state, services, dialog }) => {
      const scene = state.left.find((item) => item.identifier === '@mikro/scene');
      const model = (state.right ?? []).find((item) => item.identifier === '@mikro/fixture');
      if (!scene?.id || !model?.id) {
        throw new Error('Add as Layer needs both a scene and a fixture');
      }
      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }
      // A model nobody registered into this world is not one the dialog would
      // list: say so here, rather than open a picker without it.
      const { data } = await mikro.client.query<FixturePlacementQuery, FixturePlacementQueryVariables>({
        query: FixturePlacementDocument,
        variables: { scene: scene.id, fixture: model.id },
        fetchPolicy: 'network-only',
      });
      const { data: placeable } = await mikro.client.query<
        PlaceableFixtureLensesQuery,
        PlaceableFixtureLensesQueryVariables
      >({
        query: PlaceableFixtureLensesDocument,
        variables: { fixture: model.id, space: data.scene.worldCoordinateSystem.id },
        fetchPolicy: 'network-only',
      });
      const lens = placeable.lenses.at(0)?.id;
      if (!lens) {
        throw new Error(
          `${data.fixture.label} has no placement in this scene's world yet. Register it into the world first: "Register Into…" on the model.`,
        );
      }
      dialog.openDialog('addlayer', { scene: scene.id, lens });
    },
  },
  // Placing a model is registering its space: the edge from the model's own
  // axes (and unit) into a world. The register dialog, with the model's space
  // as the source.
  'register-fixture': {
    title: 'Register Into…',
    description: 'Place this fixture in a coordinate system, such as a scene\'s world or a stage frame',
    icon: Ruler,
    conditions: [
      { type: 'identifier', identifier: '@mikro/fixture' },
      { type: 'nopartner' },
    ],
    collections: ['fixture'],
    execute: async ({ state, services, dialog }) => {
      const model = state.left.find((item) => item.identifier === '@mikro/fixture');
      if (!model?.id) {
        throw new Error('No fixture selected for Register Into… action');
      }
      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }
      const { data } = await mikro.client.query<GetFixtureQuery, GetFixtureQueryVariables>({
        query: GetFixtureDocument,
        variables: { id: model.id },
      });
      dialog.openDialog('register', {
        source: { kind: 'coordinatesystem', id: data.fixture.coordinateSystem.id },
      });
    },
  },
  'delete-fixture': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Fixture',
    identifier: '@mikro/fixture',
    description: 'Delete the fixture. Its layers go with it',
    service: 'mikro',
    typename: 'Fixture',
    mutation: DeleteFixtureDocument,
    preflight: (client, ids) => preflightDeletes(client, "Fixture", ids),
  }),
  'delete-mikro-file': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete File',
    identifier: '@mikro/file',
    description: 'Delete the file',
    service: 'mikro',
    typename: 'File',
    mutation: DeleteFileDocument,
    preflight: (client, ids) => preflightDeletes(client, "File", ids),
  }),
  // The move seen from the thing being moved, rather than from the container it
  // is dropped on: `move_files_to_dataset` below needs a folder page to drag
  // onto, so a file opened on its own had no way to be filed anywhere.
  'move-file-to-folder': {
    title: 'Move to Folder',
    description: 'File this into a folder',
    icon: FolderInput,
    conditions: [
      { type: 'identifier', identifier: '@mikro/file' },
      { type: 'nopartner' },
    ],
    collections: ['file'],
    execute: async ({ state, dialog }) => {
      const ids = state.left
        .filter((item) => item.identifier === '@mikro/file')
        .map((item) => item.id)

      if (ids.length === 0) {
        throw new Error('No files selected for Move to Folder action')
      }

      dialog.openDialog(
        'movetofolder',
        { subject: { kind: 'file', ids } }
      )
    },
  },
  'move-arrayDataset-to-folder': {
    title: 'Move to Folder',
    description: 'File this dataset into a folder',
    icon: FolderInput,
    conditions: [
      { type: 'identifier', identifier: '@mikro/arraydataset' },
      { type: 'nopartner' },
    ],
    collections: ['arrayDataset'],
    execute: async ({ state, dialog }) => {
      const ids = state.left
        .filter((item) => item.identifier === '@mikro/arraydataset')
        .map((item) => item.id)

      if (ids.length === 0) {
        throw new Error('No datasets selected for Move to Folder action')
      }

      dialog.openDialog(
        'movetofolder',
        { subject: { kind: 'arrayDataset', ids } }
      )
    },
  },
  move_folders_to_folder: {
    description: 'File folders into this folder',
    title: 'Move to Folder',
    icon: FolderInput,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'partner', partner: '@mikro/folder' }
    ],
    collections: ['folder'],
    execute: async ({ state, services }) => {
      if (!state.right || state.right.length === 0) {
        throw new Error('No partner provided for Move to Folder action')
      }
      const folders = state.left.filter((item) => item.identifier === '@mikro/folder')
      if (folders.length === 0) {
        throw new Error('No folders selected for Move to Folder action')
      }

      const mikro = services.mikro
      if (!mikro) {
        throw new Error('Mikro service is not available')
      }

      const client = mikro.client

      const inside = state.left.at(0)
      if (!inside) {
        throw new Error('No inside item found for Move to Folder action')
      }
      if (inside.identifier !== '@mikro/folder') {
        throw new Error('Inside item must be a folder for Move to Folder action')
      }


      await client.mutate<PutFoldersInFolderMutation, PutFoldersInFolderMutationVariables>({
        mutation: PutFoldersInFolderDocument,
        variables: {
          selfs: folders.map((i) => i.id),
          other: inside.id
        },
        refetchQueries: getRefetchableQueriesForEntities(client, folders.map((d) => ({ typename: "Folder", id: d.id })))
      })
    }
  },
  move_arrayDatasets_to_folder: {
    description: 'File array datasets into this folder',
    title: 'Move Datasets to Folder',
    icon: Boxes,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'partner', partner: '@mikro/arraydataset' }
    ],
    collections: ['folder'],
    execute: async ({ state, services }) => {
      if (!state.right || state.right.length === 0) {
        throw new Error('No partner provided for Move Datasets to Folder action')
      }
      const datasets = state.right.filter((item) => item.identifier === '@mikro/arraydataset')
      if (datasets.length === 0) {
        throw new Error('No datasets selected for Move Datasets to Folder action')
      }

      const mikro = services.mikro
      if (!mikro) {
        throw new Error('Mikro service is not available')
      }

      const client = mikro.client

      const inside = state.left.at(0)
      if (!inside) {
        throw new Error('No inside item found for Move Datasets to Folder action')
      }
      if (inside.identifier !== '@mikro/folder') {
        throw new Error('Inside item must be a folder for Move Datasets to Folder action')
      }

      await client.mutate<PutArrayDatasetsInFolderMutation, PutArrayDatasetsInFolderMutationVariables>({
        mutation: PutArrayDatasetsInFolderDocument,
        variables: {
          selfs: datasets.map((i) => i.id),
          other: inside.id
        },
        refetchQueries: getRefetchableQueriesForEntities(client, datasets.map((f) => ({ typename: "ArrayDataset", id: f.id })))
     })
    }
  },
  move_tabledatasets_to_folder: {
    description: 'File table datasets into this folder',
    title: 'Move Tables to Folder',
    icon: Table2,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'partner', partner: '@mikro/tabledataset' }
    ],
    collections: ['folder'],
    execute: async ({ state, services }) => {
      if (!state.right || state.right.length === 0) {
        throw new Error('No partner provided for Move Tables to Folder action')
      }
      const tables = state.right.filter((item) => item.identifier === '@mikro/tabledataset')
      if (tables.length === 0) {
        throw new Error('No tables selected for Move Tables to Folder action')
      }

      const mikro = services.mikro
      if (!mikro) {
        throw new Error('Mikro service is not available')
      }

      const client = mikro.client

      const inside = state.left.at(0)
      if (!inside) {
        throw new Error('No inside item found for Move Tables to Folder action')
      }
      if (inside.identifier !== '@mikro/folder') {
        throw new Error('Inside item must be a folder for Move Tables to Folder action')
      }

      await client.mutate<PutTableDatasetsInFolderMutation, PutTableDatasetsInFolderMutationVariables>({
        mutation: PutTableDatasetsInFolderDocument,
        variables: {
          selfs: tables.map((i) => i.id),
          other: inside.id
        },
        refetchQueries: getRefetchableQueriesForEntities(client, tables.map((f) => ({ typename: "TableDataset", id: f.id })))
     })
    }
  },
  // A data tile on the home page is the whole LENS of its container, so that is
  // what lands on a folder there. Filing is the container's: resolve what the
  // dropped lenses select from (one query for the whole drop) and file those.
  move_lenses_to_folder: {
    description: 'File the datasets and tables these lenses select from into this folder',
    title: 'Move Data to Folder',
    icon: Boxes,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'pmixture', identifiers: [...LENS_IDENTIFIERS] }
    ],
    collections: ['folder'],
    execute: async ({ state, services }) => {
      const lenses = (state.right ?? []).filter((item) => isLensIdentifier(item.identifier))
      if (lenses.length === 0) {
        throw new Error('No lenses selected for Move Data to Folder action')
      }

      const mikro = services.mikro
      if (!mikro) {
        throw new Error('Mikro service is not available')
      }

      const client = mikro.client

      const inside = state.left.at(0)
      if (!inside || inside.identifier !== '@mikro/folder') {
        throw new Error('Inside item must be a folder for Move Data to Folder action')
      }

      const { data } = await client.query<GetLensContainersQuery, GetLensContainersQueryVariables>({
        query: GetLensContainersDocument,
        variables: { ids: lenses.map((i) => i.id) },
      })

      const datasets = new Set<string>()
      const tables = new Set<string>()
      for (const lens of data.lenses) {
        if (lens.__typename === 'ArrayLens') datasets.add(lens.dataset.id)
        if (lens.__typename === 'TableLens') tables.add(lens.tableDataset.id)
      }
      // Only array datasets and tables can be filed in a folder at all.
      if (datasets.size === 0 && tables.size === 0) {
        throw new Error('Only array datasets and tables can be filed in a folder')
      }

      if (datasets.size > 0) {
        await client.mutate<PutArrayDatasetsInFolderMutation, PutArrayDatasetsInFolderMutationVariables>({
          mutation: PutArrayDatasetsInFolderDocument,
          variables: { selfs: [...datasets], other: inside.id },
          refetchQueries: getRefetchableQueriesForEntities(client, [...datasets].map((id) => ({ typename: "ArrayDataset", id })))
        })
      }
      if (tables.size > 0) {
        await client.mutate<PutTableDatasetsInFolderMutation, PutTableDatasetsInFolderMutationVariables>({
          mutation: PutTableDatasetsInFolderDocument,
          variables: { selfs: [...tables], other: inside.id },
          refetchQueries: getRefetchableQueriesForEntities(client, [...tables].map((id) => ({ typename: "TableDataset", id })))
        })
      }
    }
  },
  move_files_to_folder: {
    description: 'File files into this folder',
    title: 'Move Files to Folder',
    icon: File,
    conditions: [
      { type: 'identifier', identifier: '@mikro/folder' },
      { type: 'partner', partner: '@mikro/file' }
    ],
    collections: ['folder'],
    execute: async ({ state, services,  }) => {
      if (!state.right || state.right.length === 0) {
        throw new Error('No partner provided for Move Files to Folder action')
      }
      const files = state.right.filter((item) => item.identifier === '@mikro/file')
      if (files.length === 0) {
        throw new Error('No files selected for Move Files to Folder action')
      }

      const mikro = services.mikro
      if (!mikro) {
        throw new Error('Mikro service is not available')
      }

      const client = mikro.client

      const inside = state.left.at(0)
      if (!inside) {
        throw new Error('No inside item found for Move Files to Folder action')
      }
      if (inside.identifier !== '@mikro/folder') {
        throw new Error('Inside item must be a folder for Move Files to Folder action')
      }

      await client.mutate<PutFilesInFolderMutation, PutFilesInFolderMutationVariables>({
        mutation:   PutFilesInFolderDocument,
        variables: {
          selfs: files.map((i) => i.id),
          other: inside.id
        },
        refetchQueries: getRefetchableQueriesForEntities(client, files.map((f) => ({ typename: "File", id: f.id })))
      })
    }
  },
  'delete-mikro-scene': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Scene',
    identifier: '@mikro/scene',
    description: 'Delete the scene',
    service: 'mikro',
    typename: 'Scene',
    mutation: DeleteSceneDocument
  }),
  'add-layer-to-chart': {
    title: 'Add Layer',
    description: 'Draw an array, a table column or annotations in this chart',
    icon: ChartSpline,
    conditions: [
      { type: 'identifier', identifier: '@mikro/chart' },
      { type: 'nopartner' },
    ],
    collections: ['chart'],
    execute: async ({ state, dialog }) => {
      const selected = state.left.find((item) => item.identifier === '@mikro/chart');
      if (!selected?.id) {
        throw new Error('No chart selected for Add Layer action');
      }
      dialog.openDialog('addchartlayer', { chart: selected.id }, { size: 'medium' });
    },
  },
  // What a lens becomes on a chart follows from what it selects over: an array
  // a trace, a table a series (which needs a column chosen, hence the dialog),
  // an annotation collection its marks. The other kinds have no chart layer.
  'add-lens-to-chart': {
    title: 'Draw on Chart',
    description: 'Draw this lens along the axis of the chart it was dropped on: an array as a trace, a table as a series, annotations as marks',
    icon: ChartSpline,
    conditions: [
      { type: 'identifier', identifier: '@mikro/chart' },
      { type: 'pmixture', identifiers: [...LENS_IDENTIFIERS] },
    ],
    collections: ['chart'],
    execute: async ({ state, services, dialog }) => {
      const chart = state.left.find((item) => item.identifier === '@mikro/chart');
      const lenses = (state.right ?? []).filter((item) => isLensIdentifier(item.identifier));
      if (!chart?.id || lenses.length === 0) {
        throw new Error('Draw on Chart needs both a chart and a lens');
      }
      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }
      // No registration is written: the lens must already be laid along the
      // chart's axis, and the server's refusal is what says when it is not.
      // What each lens selects over, asked of all of them at once; the chart
      // is read again once, after every layer it gained.
      const { data } = await mikro.client.query<GetLensContainersQuery, GetLensContainersQueryVariables>({
        query: GetLensContainersDocument,
        variables: { ids: lenses.map((lens) => lens.id) },
      });
      const subjects = new Map(data.lenses.map((subject) => [subject.id, subject]));
      try {
        for (const lens of lenses) {
          const subject = subjects.get(lens.id);
          switch (subject?.__typename) {
            case 'ArrayLens':
              await mikro.client.mutate<
                CreateTraceChartLayerMutation,
                CreateTraceChartLayerMutationVariables
              >({
                mutation: CreateTraceChartLayerDocument,
                variables: { input: { chart: chart.id, lens: lens.id } },
              });
              break;
            case 'AnnotationLens':
              await mikro.client.mutate({
                mutation: CreateAnnotationChartLayerDocument,
                variables: { input: { chart: chart.id, lens: lens.id } },
              });
              break;
            case 'TableLens':
              // One dialog at a time: a series needs its value column chosen.
              dialog.openDialog(
                'addchartlayer',
                { chart: chart.id, table: subject.tableDataset.id, lens: lens.id },
                { size: 'medium' },
              );
              return;
            default:
              throw new Error('A chart draws arrays, tables and annotations; this lens selects over none of them');
          }
        }
      } finally {
        await mikro.client.refetchQueries({ include: ['GetChart'] });
      }
    },
  },
  'add-arraydataset-to-chart': {
    title: 'Draw as Trace',
    description: 'Draw this dataset along the axis of the chart it was dropped on',
    icon: ChartSpline,
    conditions: [
      { type: 'identifier', identifier: '@mikro/chart' },
      { type: 'partner', partner: '@mikro/arraydataset' },
    ],
    collections: ['chart'],
    execute: async ({ state, services }) => {
      const chart = state.left.find((item) => item.identifier === '@mikro/chart');
      const datasets = (state.right ?? []).filter(
        (item) => item.identifier === '@mikro/arraydataset',
      );
      if (!chart?.id || datasets.length === 0) {
        throw new Error('Draw as Trace needs both a chart and a dataset');
      }
      const mikro = services.mikro;
      if (!mikro) {
        throw new Error('Mikro service is not available');
      }
      // A trace reads through a lens, and a dataset dropped whole means its
      // whole lens. Whether that selection IS a trace is the server's call, as
      // is refusing one that is not.
      const lenses = lensRegistry(mikro.client);
      try {
        for (const dataset of datasets) {
          const lens = await lenses.ensureArrayLens(dataset.id, []);
          await mikro.client.mutate<
            CreateTraceChartLayerMutation,
            CreateTraceChartLayerMutationVariables
          >({
            mutation: CreateTraceChartLayerDocument,
            variables: { input: { chart: chart.id, lens } },
          });
        }
      } finally {
        // The chart once, after every trace it gained.
        await mikro.client.refetchQueries({ include: ['GetChart'] });
      }
    },
  },
  'add-tabledataset-to-chart': {
    title: 'Draw as Series…',
    description: 'Draw a column of this table along the axis of the chart it was dropped on',
    icon: ChartSpline,
    conditions: [
      { type: 'identifier', identifier: '@mikro/chart' },
      { type: 'partner', partner: '@mikro/tabledataset' },
    ],
    collections: ['chart'],
    execute: async ({ state, dialog }) => {
      const chart = state.left.find((item) => item.identifier === '@mikro/chart');
      const table = state.right?.find((item) => item.identifier === '@mikro/tabledataset');
      if (!chart?.id || !table?.id) {
        throw new Error('Draw as Series needs both a chart and a table');
      }
      // A series must be told which column is the value, so this opens the
      // picker on that table instead of letting the server guess one.
      dialog.openDialog('addchartlayer', { chart: chart.id, table: table.id }, { size: 'medium' });
    },
  },
  'delete-mikro-chart': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Chart',
    identifier: '@mikro/chart',
    description:
      'Delete the chart and its layers. The data they drew and the space it is laid out along are untouched',
    service: 'mikro',
    typename: 'Chart',
    mutation: DeleteChartDocument
  }),
  'delete-mikro-arrayDataset': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Dataset',
    identifier: '@mikro/arraydataset',
    description:
      'Delete the array dataset, its pyramid levels and the store behind them',
    service: 'mikro',
    typename: 'ArrayDataset',
    mutation: DeleteArrayDatasetDocument,
    preflight: (client, ids) => preflightDeletes(client, "ArrayDataset", ids),
  }),
  'delete-mikro-tableDataset': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Table',
    identifier: '@mikro/tabledataset',
    description: 'Delete the table dataset and the store behind it',
    service: 'mikro',
    typename: 'TableDataset',
    mutation: DeleteTableDatasetDocument,
    preflight: (client, ids) => preflightDeletes(client, "TableDataset", ids),
  }),
  'delete-mikro-lens': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Lens',
    identifier: LENS_IDENTIFIERS,
    description:
      'Delete this selection. What it selects from is untouched. Refused while a layer still draws through it, and for a whole lens, which lives as long as its container',
    service: 'mikro',
    typename: ['ArrayLens', 'TableLens', 'SparseLens', 'MeshLens', 'NetworkLens', 'AnnotationLens'],
    mutation: DeleteLensDocument
  }),
  'delete-mikro-folder': buildDeleteAction<ModuleServices<"mikro">>({
    title: 'Delete Folder',
    identifier: '@mikro/folder',
    description: 'Delete the folder',
    service: 'mikro',
    typename: 'Folder',
    mutation: DeleteFolderDocument
  })
} as const
