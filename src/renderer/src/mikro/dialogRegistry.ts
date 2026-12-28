import { needsRoles, prefersSize } from "@/core/modules/host/dialogNeeds";
import { CURATOR_ROLES } from "./components/entity/features";
import { EditKindFeaturesForm } from "./forms/entity/EditKindFeaturesForm";
import { EditKindContainsForm } from "./forms/entity/EditKindContainsForm";
import { CreateMarkingFeatureForm } from "./forms/entity/CreateMarkingFeatureForm";
import { EditReadoutForm } from "./forms/project/EditReadoutForm";
import { CascadeDeleteDialog } from "./components/deletion/CascadeDeleteDialog";
import { LightPath3DDialog } from "./components/lightpath/LightPath3DDialog";
import { CommitMeshDesignDialog } from "./components/scene/features/meshDesign/ui/CommitMeshDesignDialog";
import { CommitMaskDesignDialog } from "./components/scene/features/maskDesign/ui/CommitMaskDesignDialog";
import { AddChartLayerForm } from "./forms/AddChartLayerForm";
import { AddLayerForm } from "./forms/AddLayerForm";
import { AddDerivedForm } from "./forms/AddDerivedForm";
import { AddToCollaborationForm } from "./forms/AddToCollaborationForm";
import { CalibrateForm } from "./forms/CalibrateForm";
import { CreateChartForm } from "./forms/CreateChartForm";
import { PlotTableForm } from "./forms/PlotTableForm";
import { CreateFolderForm } from "./forms/CreateFolderForm";
import { CreateLensForm } from "./forms/CreateLensForm";
import { MoveToFolderForm } from "./forms/MoveToFolderForm";
import { RegisterForm } from "./forms/RegisterForm";
import { RenameLensForm } from "./forms/RenameLensForm";
import { NameInstrumentForm } from "./forms/NameInstrumentForm";
import { PlaceEntityForm } from "./forms/storage/PlaceEntityForm";
import { CreateStorageForm, CreateStorageTypeForm, EditStorageForm, MoveStorageForm } from "./forms/storage/StorageForms";
import { UpdateFolderForm } from "./forms/UpdateFolderForm";
import { UploadFixtureForm } from "./forms/UploadFixtureForm";
import { AgentUploadFileForm } from "./forms/AgentUploadFileForm";
import { DuplicateUploadForm } from "./forms/DuplicateUploadForm";
import { AddToProjectForm } from "./forms/entity/AddToProjectForm";
import { ClassifyForm } from "./forms/entity/ClassifyForm";
import { AddParticipantForm } from "./forms/entity/AddParticipantForm";
import { AddDnaForm } from "./forms/entity/AddDnaForm";
import { AddBehaviourForm } from "./forms/entity/AddBehaviourForm";
import { AddRelationForm } from "./forms/entity/AddRelationForm";
import { CreateProjectForm } from "./forms/entity/CreateProjectForm";
import { CreateEntityForm } from "./forms/entity/CreateEntityForm";
import { CreateEntityKindForm } from "./forms/entity/CreateEntityKindForm";
import { CreateReagentForm } from "./forms/entity/CreateReagentForm";
import { MentionEntityForm } from "./forms/entity/MentionEntityForm";
import { RecordEventForm } from "./forms/entity/RecordEventForm";
import { RecordEventForEntityForm } from "./forms/entity/RecordEventForEntityForm";
import { RecordMeasurementForm } from "./forms/entity/RecordMeasurementForm";
import { JudgeAnnotationForm } from "./forms/JudgeAnnotationForm";
import { RecordOccurrenceForm } from "./forms/entity/RecordOccurrenceForm";
import { EditEntityKindForm } from "./forms/entity/CreateEntityKindForm";
import { EditEntityAttributesForm } from "./forms/entity/EditEntityAttributesForm";
import { ChangeEventTimeForm } from "./forms/entity/ChangeTimeForm";
import { DeleteEventForm } from "./forms/entity/DeleteEventForm";
import { EditAtlasForm } from "./forms/atlas/EditAtlasForm";
import { RegisterInAtlasForm } from "./forms/atlas/RegisterInAtlasForm";
import { PlanEventForm } from "./forms/schedule/PlanEventForm";
import { BlockSetupForm, CreateSetupForm, EditSetupForm, SetupHoursForm } from "./forms/schedule/SetupForms";
import { PutInSetupForm, SetupInstrumentsForm, SetupPartsForm } from "./forms/schedule/SetupHardwareForms";
import { PlanProtocolDialog } from "./components/protocol/PlanProtocolDialog";

/**
 * mikro's dialogs, by id (a `dialogs` builtin). Its own file, apart from
 * `module.tsx`, so the host can type `openDialog` from it without pulling in
 * the module's actions (whose type refers back to `useDialog`).
 */
export const MIKRO_DIALOGS = {
  // the scene's mesh designer commit (features/meshDesign)
  commitmeshdesign: CommitMeshDesignDialog,
  // the scene's mask designer commit (features/maskDesign)
  commitmaskdesign: CommitMaskDesignDialog,
  // the metadata panel's light path, to turn around (components/lightpath)
  lightpath3d: LightPath3DDialog,
  addchartlayer: AddChartLayerForm,
  addlayer: AddLayerForm,
  // Its lineage graph has no width of its own: fitted, it would collapse.
  addderived: prefersSize("large", AddDerivedForm),
  // collaborations: putting objects in one of lok's, by its key (forms/*Collaboration*);
  // making, sharing and deleting a collaboration are lok's dialogs
  addtocollaboration: AddToCollaborationForm,
  // The axis-mapping table needs the room.
  register: prefersSize("large", RegisterForm),
  calibrate: CalibrateForm,
  createchart: CreateChartForm,
  plottable: PlotTableForm,
  createmikrofolder: CreateFolderForm,
  createlens: CreateLensForm,
  renamelens: RenameLensForm,
  nameinstrument: prefersSize("small", NameInstrumentForm),
  // storage: where things are kept (forms/storage)
  createstorage: CreateStorageForm,
  editstorage: EditStorageForm,
  movestorage: MoveStorageForm,
  createstoragetype: CreateStorageTypeForm,
  placeentity: PlaceEntityForm,
  movetofolder: MoveToFolderForm,
  updatefolder: UpdateFolderForm,
  uploadfixture: UploadFixtureForm,
  // a file the Orkestrator agent's `upload_file` asks the person for (awaited)
  agentuploadfile: prefersSize("small", AgentUploadFileForm),
  // asked before an upload when mikro already holds the file (useMikroBigFileUpload, awaited)
  duplicateupload: DuplicateUploadForm,
  // a lineage-safe delete that would take what was made from it along (lib/deletion)
  cascadedelete: prefersSize("small", CascadeDeleteDialog),
  // entities and protocols (forms/entity)
  createentitykind: CreateEntityKindForm,
  createreagent: CreateReagentForm,
  createmikroentity: CreateEntityForm,
  recordevent: prefersSize("large", RecordEventForm),
  recordeventfor: RecordEventForEntityForm,
  deleteevent: prefersSize("small", DeleteEventForm),
  changeeventtime: ChangeEventTimeForm,
  recordmeasurement: RecordMeasurementForm,
  recordoccurrence: prefersSize("large", RecordOccurrenceForm),
  editentitykind: EditEntityKindForm,
  // the parts links name (soma, ais.start): curators only, mikro refuses anyone else too
  editkindfeatures: needsRoles(CURATOR_ROLES, EditKindFeaturesForm),
  // the structure kinds a kind's things may hold: curators only, as its features
  editkindcontains: needsRoles(CURATOR_ROLES, EditKindContainsForm),
  // A feature to mark, with its structure (and kind) made on the fly, in the specimen.
  createmarkingfeature: needsRoles(CURATOR_ROLES, CreateMarkingFeatureForm),
  // a project's readout: its owner's (mikro refuses anyone else); rows of measures, no natural width
  editprojectreadout: prefersSize("large", EditReadoutForm),
  // one more thing a kind does: binds, carries or fluoresces (from its page or its menu)
  addbehaviour: AddBehaviourForm,
  // the DNA one animal, or every one of a kind, has in it, and what is made from that
  adddna: AddDnaForm,
  // one entity related to another, by a relation type its kind takes up (from its Relations panel)
  addrelation: AddRelationForm,
  editentityattributes: EditEntityAttributesForm,
  mentionentity: MentionEntityForm,
  classifyas: ClassifyForm,
  // a person's value about one shape ("5 clusters"): a judged scalar
  judgeannotation: JudgeAnnotationForm,
  addparticipant: AddParticipantForm,
  createmikroproject: prefersSize("small", CreateProjectForm),
  addtoproject: AddToProjectForm,
  // atlases (RFC-14): the region tier, a CONSTANT key into the structure space
  registerinatlas: RegisterInAtlasForm,
  editatlas: EditAtlasForm,
  // The calendar: plans, and the setups they book.
  planevent: prefersSize("large", PlanEventForm),
  createsetup: prefersSize("small", CreateSetupForm),
  editsetup: prefersSize("small", EditSetupForm),
  setsetuphours: SetupHoursForm,
  blocksetup: prefersSize("small", BlockSetupForm),
  // the hardware of a setup: from its page, or from a part's or an instrument's
  setupparts: prefersSize("medium", SetupPartsForm),
  setupinstruments: prefersSize("medium", SetupInstrumentsForm),
  putinsetup: prefersSize("small", PutInSetupForm),
  // a protocol for a person, at a time, on a setup: a rekuest task (needs rekuest)
  planprotocol: prefersSize("medium", PlanProtocolDialog),
};
