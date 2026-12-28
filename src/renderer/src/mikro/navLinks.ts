import { CircleDot, Cog, TestTube, Axis3d, BrainCircuit, Boxes, Briefcase, ChartSpline, ClipboardList, ScanLine, Shapes, Sigma, Clapperboard, Copy, File, Folder, Grid2x2, Grid3x3, Home, Microscope, PenTool, ScanSearch, Share2, Table2, FlaskConical, Refrigerator, Trash2, MessageSquare, CalendarDays, CalendarCheck, Wrench } from "lucide-react";

import type { NavLinkDecl } from "@/core/modules/host/define";
import { ADATASET_SPECS, arrayDatasetSpecLink } from "./specs";

/**
 * The group holding what there is (specimens, structures, reagents, protocols…): it has a
 * home of its own, the Knowledge page and its rail tile, so mikro's home leaves it out.
 */
export const KNOWLEDGE_GROUP = "Knowledge";

/** mikro's pages, for the ⌘K palette and its rail popout (a `navLinks` builtin). */
export const MIKRO_NAV_LINKS: NavLinkDecl[] = [
  { label: "Dashboard", route: "/mikro/home", keywords: ["images", "home"], group: "Data", icon: Home, home: true },
  // First after the dashboard: a lens is what gets opened, looked at and handed
  // to a task, whatever it selects over. The containers follow.
  { label: "Lenses", route: "/mikro/lenses", keywords: ["slices", "crops", "views", "windows", "selections"], group: "Data", icon: ScanSearch, description: "Selections over datasets, tables, meshes and more" },
  { label: "Array Datasets", route: "/mikro/arraydatasets", keywords: ["images", "stacks"], group: "Data", icon: Grid3x3, description: "Images and volumes" },
  // One page per array-dataset spec, from the same catalogue as the pages.
  ...ADATASET_SPECS.map<NavLinkDecl>((spec) => ({
    label: spec.label,
    route: arrayDatasetSpecLink(spec.slug),
    keywords: ["array datasets", "spec", spec.slug],
    group: "By kind",
    icon: spec.icon,
  })),
  { label: "Coordinate Systems", route: "/mikro/coordinatesystems", group: "Data", icon: Axis3d, description: "Frames and transforms" },
  { label: "Table Datasets", route: "/mikro/tabledatasets", keywords: ["tables"], group: "Data", icon: Table2, description: "Measurements as tables" },
  { label: "Sparse Datasets", route: "/mikro/sparsedatasets", keywords: ["matrices", "sparse", "csr", "anndata"], group: "Data", icon: Grid2x2, description: "Sparse matrices" },
  { label: "Annotations", route: "/mikro/annotations", keywords: ["rois", "labels"], group: "Data", icon: PenTool, description: "ROIs and labels" },
  { label: "Folders", route: "/mikro/folders", group: "Files", icon: Folder, description: "How data is organized" },
  { label: "Files", route: "/mikro/files", group: "Files", icon: File, description: "Uploaded raw files" },
  { label: "Duplicates", route: "/mikro/duplicates", keywords: ["copies", "identical", "same bytes", "storage"], group: "Files", icon: Copy, description: "Files that hold the same bytes" },
  { label: "Scenes", route: "/mikro/scenes", keywords: ["3d", "viewer"], group: "Data", icon: Clapperboard, description: "Composed viewer scenes" },
  { label: "Charts", route: "/mikro/charts", keywords: ["plots", "traces", "series", "curves", "scatter", "histogram"], group: "Data", icon: ChartSpline, description: "How much: along one axis, or values against values" },
  { label: "Grids", route: "/mikro/grids", keywords: ["heatmap", "matrix", "plate", "wells", "cells"], group: "Data", icon: Grid3x3, description: "Which: members in rows and columns" },
  { label: "Projects", route: "/mikro/projects", keywords: ["studies", "experiments", "cohorts"], group: KNOWLEDGE_GROUP, icon: Briefcase, description: "Pieces of work and their entities" },
  { label: "Entities", route: "/mikro/entities", keywords: ["animals", "samples", "specimens", "subjects", "things", "cells"], group: KNOWLEDGE_GROUP, icon: Boxes, description: "The things data is about" },
  { label: "Kinds", route: "/mikro/entitykinds", keywords: ["types", "classes", "markers"], group: KNOWLEDGE_GROUP, icon: Shapes, description: "Kinds of things" },
  { label: "Specimens", route: "/mikro/specimens", keywords: ["animals", "mice", "subjects", "patients", "slices", "sections", "samples", "wells"], group: KNOWLEDGE_GROUP, icon: TestTube, description: "What is measured: animals, slices, wells" },
  { label: "Structures", route: "/mikro/structures", keywords: ["cells", "neurons", "nuclei", "regions", "markers", "organelles"], group: KNOWLEDGE_GROUP, icon: CircleDot, description: "What is found in a specimen: cells, regions, markers" },
  { label: "Reagents", route: "/mikro/reagents", keywords: ["antibodies", "dyes", "stains", "fluorophores", "compounds", "lots"], group: KNOWLEDGE_GROUP, icon: FlaskConical, description: "Antibodies, dyes and compounds" },
  { label: "Storage", route: "/mikro/storages", keywords: ["freezer", "fridge", "box", "rack", "where", "location", "slot", "cryobox"], group: KNOWLEDGE_GROUP, icon: Refrigerator, description: "Where things are kept" },
  { label: "Protocols", route: "/mikro/protocols", keywords: ["procedures", "events", "injection", "fixation", "history"], group: KNOWLEDGE_GROUP, icon: ClipboardList, description: "What was done to them, and when" },
  { label: "Calendar", route: "/mikro/calendar", keywords: ["plans", "schedule", "booking", "book", "agenda", "week", "planned"], group: KNOWLEDGE_GROUP, icon: CalendarDays, description: "What is planned, beside what was done" },
  { label: "Plans", route: "/mikro/plans", keywords: ["planned", "upcoming", "todo", "to do", "agenda", "overdue", "schedule", "bookings"], group: KNOWLEDGE_GROUP, icon: CalendarCheck, description: "Every plan as a list: upcoming, overdue or past" },
  { label: "Setups", route: "/mikro/setups", keywords: ["machines", "devices", "rigs", "booking", "hours", "vibratome", "confocal"], group: KNOWLEDGE_GROUP, icon: Wrench, description: "The machines protocols run on, and their hours" },
  { label: "Events", route: "/mikro/events", keywords: ["measurements", "acquisitions", "sessions", "scans", "imaging", "procedures", "occurrences", "births", "deaths"], group: KNOWLEDGE_GROUP, icon: ScanLine, description: "What happened: procedures, measurements, occurrences" },
  { label: "Atlases", route: "/mikro/atlases", keywords: ["allen", "ccf", "brain", "regions", "structures", "mni", "reference"], group: KNOWLEDGE_GROUP, icon: BrainCircuit, description: "Reference frames and their structure trees" },
  { label: "Instruments", route: "/mikro/instruments", keywords: ["microscopes", "optics", "light path", "objectives", "lasers", "detectors", "hardware"], group: KNOWLEDGE_GROUP, icon: Microscope, description: "Microscopes, by their light path and parts" },
  { label: "Parts", route: "/mikro/parts", keywords: ["hardware", "objectives", "lasers", "cameras", "detectors", "filters", "components", "serial number"], group: KNOWLEDGE_GROUP, icon: Cog, description: "Objectives, lasers, cameras: the hardware instruments are made of" },
  { label: "Scalars", route: "/mikro/scalardatasets", keywords: ["values", "measurements", "metrics", "quantities"], group: "Data", icon: Sigma, description: "One value about one thing" },
  { label: "Comments", route: "/mikro/comments", keywords: ["remarks", "discussion", "threads", "mentions", "notes"], group: KNOWLEDGE_GROUP, icon: MessageSquare, description: "What was said lately, on anything" },
  { label: "Trash", route: "/mikro/trash", keywords: ["deleted", "restore", "undo", "bin"], group: KNOWLEDGE_GROUP, icon: Trash2, description: "Deleted entities and kinds, restorable until purged" },
  { label: "Collaborations", route: "/mikro/collaborations", keywords: ["share", "guests", "invite", "spaces"], group: "Sharing", icon: Share2, description: "What guests are granted" },
];
