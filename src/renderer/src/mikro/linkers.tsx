import { smartOf } from "@/core/smart/fromManifest";
import { manifest } from "./manifest";

// Mikro's smart objects (Smart cards, links, pages), built from the models
// its manifest declares.

export const MikroFolder = smartOf(manifest, "@mikro/folder");
export const MikroArrayDataset = smartOf(manifest, "@mikro/arraydataset");
export const MikroCoordinateSystem = smartOf(manifest, "@mikro/coordinatesystem");
// A lens is its kind's structure; every kind opens the one lens page, so a
// link or page that does not care which kind goes through `MikroArrayLens`.
export const MikroArrayLens = smartOf(manifest, "@mikro/arraylens");
export const MikroTableLens = smartOf(manifest, "@mikro/tablelens");
export const MikroSparseLens = smartOf(manifest, "@mikro/sparselens");
export const MikroMeshLens = smartOf(manifest, "@mikro/meshlens");
export const MikroNetworkLens = smartOf(manifest, "@mikro/networklens");
export const MikroAnnotationLens = smartOf(manifest, "@mikro/annotationlens");
export const MikroFixtureLens = smartOf(manifest, "@mikro/fixturelens");

const LENS_SMARTS = {
  ArrayLens: MikroArrayLens,
  TableLens: MikroTableLens,
  SparseLens: MikroSparseLens,
  MeshLens: MikroMeshLens,
  NetworkLens: MikroNetworkLens,
  AnnotationLens: MikroAnnotationLens,
  FixtureLens: MikroFixtureLens,
};

/** The smart object of a lens, by its `__typename`: it hands the lens over as
 *  its kind, which is what an action's port is typed on. */
export const lensSmart = (typename: keyof typeof LENS_SMARTS | undefined) =>
  (typename && LENS_SMARTS[typename]) || MikroArrayLens;
export const MikroHistory = smartOf(manifest, "@mikro/history");
export const MikroFile = smartOf(manifest, "@mikro/file");
export const MikroScene = smartOf(manifest, "@mikro/scene");
export const MikroCollaboration = smartOf(manifest, "@mikro/collaboration");
export const MikroChart = smartOf(manifest, "@mikro/chart");
export const MikroGrid = smartOf(manifest, "@mikro/grid");
export const MikroTableDataset = smartOf(manifest, "@mikro/tabledataset");
export const MikroSparseDataset = smartOf(manifest, "@mikro/sparsedataset");
export const MikroAnnotation = smartOf(manifest, "@mikro/annotation");
export const MikroMeshCollection = smartOf(manifest, "@mikro/meshcollection");
export const MikroMeshObject = smartOf(manifest, "@mikro/meshobject");
export const MikroFixture = smartOf(manifest, "@mikro/fixture");
export const MikroEntityKind = smartOf(manifest, "@mikro/entitykind");
export const MikroAtlas = smartOf(manifest, "@mikro/atlas");
export const MikroInstrument = smartOf(manifest, "@mikro/instrument");
export const MikroPart = smartOf(manifest, "@mikro/part");
export const MikroEntity = smartOf(manifest, "@mikro/entity");
export const MikroProtocol = smartOf(manifest, "@mikro/protocol");
export const MikroEvent = smartOf(manifest, "@mikro/event");
export const MikroScalarDataset = smartOf(manifest, "@mikro/scalardataset");
export const MikroProject = smartOf(manifest, "@mikro/project");
export const MikroStorage = smartOf(manifest, "@mikro/storage");
export const MikroSetup = smartOf(manifest, "@mikro/setup");
export const MikroPlannedEvent = smartOf(manifest, "@mikro/plannedevent");
