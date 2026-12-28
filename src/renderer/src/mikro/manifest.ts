import type { ModuleManifest } from "@/core/modules/spec";

/**
 * Mikro: what this module is, as data (module spec v1). The host reads
 * it; nothing in here may be code. `./module.tsx` holds the builtins the
 * manifest refers to by id.
 */
export const manifest: ModuleManifest = {
  schema: 1,
  namespace: "mikro",
  service: "live.arkitekt.mikro",
  version: "0.0.0",
  label: "Mikro",
  icon: "database",
  // planprotocol plans a protocol as a rekuest task; behaviour suggestions
  // assign and track rekuest suggester actions
  requires: { services: ["rekuest"] },
  models: [
    // Entities and protocols (RFC-13): things, their kinds, what was done to them. Not data:
    // data points at them (mentions), so they carry no Knowledge tab of their own.
    { identifier: "@mikro/entitykind", name: "Kind", datum: false, path: "entitykinds/:id", description: "A kind of thing, such as Animal, Slice, Cell or MAP2. Channels label a kind; shapes and mask labels are classified as one." },
    { identifier: "@mikro/entity", name: "Entity", datum: false, path: "entities/:id", description: "One thing in the world, such as a mouse, a slice or a cell. Data measures or marks it; protocol events happen to it." },
    { identifier: "@mikro/protocol", name: "Protocol", datum: false, path: "protocols/:id", description: "A procedure: the roles its events fill and the parameters they carry, such as an injection or a fixation." },
    // Where things are kept (a room, a freezer, a rack, a box): a tree, never an entity. An
    // entity is in one through its placement.
    { identifier: "@mikro/storage", name: "Storage", datum: false, path: "storages/:id", description: "Where things are kept: a room, a freezer, a rack, a box. One with a layout has slots, like C4, and shows what sits in each." },
    { identifier: "@mikro/project", name: "Project", datum: false, path: "projects/:id", description: "One piece of work, such as a study: the entities added to it, and everything they are made of." },
    { identifier: "@mikro/event", name: "Event", datum: false, path: "events/:id", description: "One thing that happened: a protocol done to entities, data acquired of specimens (a measurement), or something no one did, such as a birth or a death." },
    // The calendar: the machines protocols run on, and what is planned on them.
    { identifier: "@mikro/setup", name: "Setup", datum: false, path: "setups/:id", description: "A physical machine, such as a vibratome or a confocal, whatever its instruments became: its hours, the times it is blocked, and what is booked on it." },
    { identifier: "@mikro/plannedevent", name: "Plan", datum: false, path: "plans/:id", description: "An event still to happen, on the calendar: a protocol to do, to whom, when, and on which setup. Recording the event does it." },
    // Atlases (RFC-14): a shared frame, its volumes and structure tree. Reference, not data.
    { identifier: "@mikro/atlas", name: "Atlas", datum: false, path: "atlases/:id", description: "An atlas such as the Allen mouse brain: a shared frame, its template and annotation volumes, and its structure tree." },
    // A machine by its hardware. Reference, not data: data names the instrument it was acquired on.
    { identifier: "@mikro/instrument", name: "Instrument", datum: false, path: "instruments/:id", description: "A microscope or another machine by its hardware: its light path, every part it has, and which of them are used one at a time. Stored once by content, so the same hardware is always the same instrument." },
    { identifier: "@mikro/part", name: "Part", datum: false, path: "parts/:id", description: "One piece of hardware, such as an objective, a laser or a camera: what it is sold as, the instruments that have it, and what was acquired with it." },
    // One value computed from data, in a space with no axes.
    { identifier: "@mikro/scalardataset", name: "Scalar", datum: true, path: "scalardatasets/:id", description: "One value about one thing, such as a length or a count: a quantity with a unit, or a code, derived from the data it was computed from." },
    { identifier: "@mikro/folder", name: "Folder", datum: true, path: "folders/:id", description: "Folders group your datasets and files together, just like folders in a file system." },
    { identifier: "@mikro/arraydataset", name: "Array Dataset", datum: true, path: "arraydatasets/:id", description: "N-dimensional arrays with named dimensions: images, stacks, volumes and time series, each in its own intrinsic coordinate system, with its pyramid levels." },
    { identifier: "@mikro/coordinatesystem", name: "Coordinate System", datum: false, path: "coordinatesystems/:id", description: "The nodes of the transformation graph: a dataset's pixel grid, the calibrated physical spaces derived from it, a pyramid level's voxel space, and the world space a scene registers its layers into." },
    // One structure per kind of lens, all on the lens page: mikro hosts no
    // structure for "a lens" of any kind, and a port names the kind it takes.
    { identifier: "@mikro/arraylens", name: "Array Lens", datum: false, path: "lenses/:id", description: "Selections cut out of datasets, tables, sparse matrices, meshes, networks and annotation collections, by people and by tasks." },
    { identifier: "@mikro/tablelens", name: "Table Lens", datum: false, path: "lenses/:id", description: "A selection of a table's rows and columns." },
    { identifier: "@mikro/sparselens", name: "Sparse Lens", datum: false, path: "lenses/:id", description: "A selection of a sparse matrix's rows and columns." },
    { identifier: "@mikro/meshlens", name: "Mesh Lens", datum: false, path: "lenses/:id", description: "A selection of the objects of a mesh collection." },
    { identifier: "@mikro/networklens", name: "Network Lens", datum: false, path: "lenses/:id", description: "A selection of the nodes and edges of a network." },
    { identifier: "@mikro/annotationlens", name: "Annotation Lens", datum: false, path: "lenses/:id", description: "A selection of the annotations of a collection." },
    { identifier: "@mikro/fixturelens", name: "Fixture Lens", datum: false, path: "lenses/:id", description: "A selection of a fixture's parts." },
    { identifier: "@mikro/history", name: "History", datum: false, path: "history/:id", description: "One change to an object: who made it, when, and through which task." },
    { identifier: "@mikro/file", name: "File (Mikro)", datum: true, path: "files/:id", description: "Raw files as they were uploaded, before they became datasets." },
    { identifier: "@mikro/scene", name: "Scene", datum: true, path: "scenes/:id", description: "Physical spaces your samples are placed in: look at several datasets at once, each at its physical position." },
    // What a guest of the organization is granted: the objects put in it, and their parts.
    { identifier: "@mikro/collaboration", name: "Collaboration (Mikro)", datum: false, path: "collaborations/:id", description: "What Mikro holds of a collaboration: the objects you put in it, with what they need to be seen. The collaboration itself, and its links, are the Team's." },
    { identifier: "@mikro/chart", name: "Chart", datum: true, path: "charts/:id", description: "How much: data along one axis, such as time or wavelength, or a table's rows at the values of their columns (a scatter, a histogram, a box per group)." },
    { identifier: "@mikro/grid", name: "Grid", datum: true, path: "grids/:id", description: "Members in rows and columns, such as genes against cells or a plate's wells, each cell coloured by a value." },
    { identifier: "@mikro/tabledataset", name: "Table Dataset", datum: true, path: "tabledatasets/:id", description: "Tables that carry their own coordinate system: coordinate columns are the axes their rows live in, measurement columns the values sampled at each position." },
    { identifier: "@mikro/sparsedataset", name: "Sparse Dataset", datum: true, path: "sparsedatasets/:id", description: "Matrices stored by their non-zero cells: one enumeration against another, such as cells against genes." },
    { identifier: "@mikro/meshcollection", name: "Mesh Collection", datum: false, path: "meshcollections/:id", description: "Surfaces in 3D, such as segmented cells or organelles, stored as one collection of meshes." },
    // One object of a mesh collection (a catalog row, id `<collection>:<object>`):
    // what an action takes when it works on one surface. No page of its own.
    { identifier: "@mikro/meshobject", name: "Mesh Object", datum: false, path: "meshobjects/:id", description: "One surface of a mesh collection." },
    // Hardware around the sample (a coverslip, a dish), one glTF in a space of its own.
    { identifier: "@mikro/fixture", name: "Fixture", datum: true, path: "fixtures/:id", description: "Hardware around the sample, such as a coverslip or a dish, as a 3D model in a space of its own." },
    { identifier: "@mikro/annotation", name: "Annotation", datum: true, path: "annotations/:id", description: "Human-drawn shapes. An annotation belongs to its collection, not to a scene, so deleting the scene keeps it." },
  ],
};
