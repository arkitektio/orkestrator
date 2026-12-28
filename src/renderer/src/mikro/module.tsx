import { SetupDisplay } from "./displays/SetupDisplay";
import { MIKRO_BLOKS } from "./bloks";
import { defineModule } from "@/core/modules/host/define";
import { HeldInMikro } from "./components/collaboration/HeldInMikro";
import { shareWorkflowOperation } from "@/core/collaborations/shareWorkflow";
import { ShareWorkflowDocument } from "./api/graphql";
import { MIKRO_ACTIONS } from "./actions";
import { HomeDatasets } from "./dashboard/HomeDatasets";
import { ExpiringNotifications } from "./dashboard/ExpiringNotifications";
import { MentionNotifications } from "./dashboard/MentionNotifications";
import { COMMENT_IDENTIFIERS, MikroComments } from "./components/comments/MikroComments";
import { AnnotationDisplay } from "./displays/AnnotationDisplay";
import { ArrayDatasetDisplay } from "./displays/ArrayDatasetDisplay";
import { ChartDisplay } from "./displays/ChartDisplay";
import { MeshObjectDisplay } from "./displays/MeshObjectDisplay";
import { GridDisplay } from "./displays/GridDisplay";
import { FileDisplay } from "./displays/FileDisplay";
import { FolderDisplay } from "./displays/FolderDisplay";
import { LensDisplay } from "./displays/LensDisplay";
import { SceneDisplay } from "./displays/SceneDisplay";
import { SparseDatasetDisplay } from "./displays/SparseDatasetDisplay";
import { TableDatasetDisplay } from "./displays/TableDatasetDisplay";
import { EntityDisplay, EntityKindDisplay, EventDisplay, ProjectDisplay, ProtocolDisplay, ScalarDatasetDisplay } from "./displays/EntityDisplays";
import { ChannelsSection } from "./components/entity/ChannelsSection";
import { KnowledgeSection } from "./components/entity/KnowledgeSection";
import { AtlasDisplay } from "./displays/AtlasDisplays";
import { InstrumentDisplay } from "./displays/InstrumentDisplay";
import { PartDisplay } from "./displays/PartDisplay";
import { StorageDisplay } from "./displays/StorageDisplay";
import { MENTION_IDENTIFIERS } from "./components/entity/mentionTargets";
import { MIKRO_FILE_DOWNLOADERS } from "./downloads";
import { MIKRO_DIALOGS } from "./dialogRegistry";
import { LENS_IDENTIFIERS } from "./lenses";
import { manifest } from "./manifest";
import { MIKRO_OPTION_SOURCES } from "./options";
import { service } from "./service";
import { MIKRO_NAV_LINKS } from "./navLinks";
import { MIKRO_PROFILE_FEED } from "./profile/feed";
import { MikroEntitySearch } from "./search";
import {
  ArrayDatasetViewer,
  ArrayLensViewer,
  MeshObjectViewer,
  SceneViewer,
  TableDatasetViewer,
  TableLensViewer,
} from "./viewers";

/** The channel cards in the Knowledge tab: the layers say it instead (`LayerLegend`). */
const SHOW_CHANNEL_CARDS = false;

export const MIKRO_MODULE = defineModule({
  manifest,
  serviceKey: service.key,
  builtins: {
    // A workflow shared from rekuest asks every service for what it made (core/collaborations).
    operations: { "mikro.shareWorkflow": shareWorkflowOperation(service.key, ShareWorkflowDocument) },
    page: () => import("./MikroNextModule"),
    navLinks: MIKRO_NAV_LINKS,
    displays: {
      "@mikro/file": FileDisplay,
      "@mikro/scene": SceneDisplay,
      "@mikro/arraydataset": ArrayDatasetDisplay,
      "@mikro/folder": FolderDisplay,
      "@mikro/tabledataset": TableDatasetDisplay,
      "@mikro/sparsedataset": SparseDatasetDisplay,
      "@mikro/annotation": AnnotationDisplay,
      // One per kind of lens; the line draws whichever kind it is.
      ...Object.fromEntries(LENS_IDENTIFIERS.map((identifier) => [identifier, LensDisplay])),
      "@mikro/chart": ChartDisplay,
      "@mikro/meshobject": MeshObjectDisplay,
      "@mikro/grid": GridDisplay,
      "@mikro/entity": EntityDisplay,
      "@mikro/entitykind": EntityKindDisplay,
      "@mikro/project": ProjectDisplay,
      "@mikro/protocol": ProtocolDisplay,
      "@mikro/event": EventDisplay,
      "@mikro/scalardataset": ScalarDatasetDisplay,
      "@mikro/atlas": AtlasDisplay,
      "@mikro/instrument": InstrumentDisplay,
      "@mikro/part": PartDisplay,
      "@mikro/storage": StorageDisplay,
      "@mikro/setup": SetupDisplay,
    },
    viewers: {
      "@mikro/scene": SceneViewer,
      "@mikro/arraydataset": ArrayDatasetViewer,
      "@mikro/arraylens": ArrayLensViewer,
      "@mikro/meshobject": MeshObjectViewer,
      "@mikro/tabledataset": TableDatasetViewer,
      "@mikro/tablelens": TableLensViewer,
    },
    // The scene as parts an app's blok composes (`mikro/bloks`).
    bloks: MIKRO_BLOKS,
    dialogs: MIKRO_DIALOGS,
    actions: MIKRO_ACTIONS,
    optionSources: MIKRO_OPTION_SOURCES,
    // Their data, in the profile's newest-first feed.
    profileFeed: MIKRO_PROFILE_FEED,
    pageSections: [
      {
        // What the data is about: the sample it (or what it was made from) measures; for a
        // shape, the structure it marks and the sample it lies in.
        id: "mikro.entities",
        title: "Entities",
        placement: "sidebar",
        slot: "knowledge",
        priority: 20,
        match: { identifiers: MENTION_IDENTIFIERS },
        Component: KnowledgeSection,
      },
      // What each channel shows, computed from the sample's stains (RFC-13 labelling). Hidden
      // (2026-12-28): each layer's row says it, and its hover card is where it is confirmed.
      ...(SHOW_CHANNEL_CARDS
        ? [
            {
              id: "mikro.channels",
              title: "Channels",
              placement: "sidebar" as const,
              slot: "knowledge" as const,
              priority: 22,
              match: { identifiers: ["@mikro/arraydataset"] },
              Component: ChannelsSection,
            },
          ]
        : []),
      {
        // The threads on the object, kept by mikro: the page's Comments tab.
        id: "mikro.comments",
        title: "Comments",
        placement: "sidebar",
        slot: "comments",
        match: { identifiers: COMMENT_IDENTIFIERS },
        Component: MikroComments,
      },
      {
        // Open comments mentioning the member, under "Needs you" on the home page.
        id: "mikro.mentions",
        title: "Mentions",
        placement: "main",
        slot: "notifications",
        match: { identifiers: ["@lok/user"] },
        Component: MentionNotifications,
      },
      {
        // What expires within thirty days, under "Needs you" on the home page.
        id: "mikro.expiring",
        title: "Expiring soon",
        placement: "main",
        slot: "notifications",
        match: { identifiers: ["@lok/user"] },
        Component: ExpiringNotifications,
      },
      {
        // The newest datasets on the home page.
        id: "mikro.homedatasets",
        title: "Latest datasets",
        placement: "main",
        slot: "home",
        priority: 40,
        match: { identifiers: ["@lok/user"] },
        Component: HomeDatasets,
      },
      {
        // What mikro holds of a collaboration, on lok's page of it (by its key).
        id: "mikro.collaborationcontents",
        title: "Mikro",
        placement: "main",
        match: { identifiers: ["@lok/collaboration"] },
        Component: HeldInMikro,
      },
    ],
    search: MikroEntitySearch,
    fileDownloaders: MIKRO_FILE_DOWNLOADERS,
  },
});
