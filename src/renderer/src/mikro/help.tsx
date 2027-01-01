import { PageHelp } from "@/core/layout/help";

/**
 * mikro's page instructions, one per page, shown in the page's Help tab
 * (`help={MIKRO_HELP.folders}`). Each names only what its page really offers:
 * the button labels, menu entries and dialogs are the ones on screen.
 */
export const MIKRO_HELP = {
  home: (
    <PageHelp
      intro="Where to go in Mikro, and what is new. The top lists every Mikro page (the same ones the right-click menu on Mikro's rail icon shows). Below is your recent data, newest first: everything you brought in that was not made from something else. An uploaded file is a card holding the images converted out of it; an image, a table, a mesh or a matrix that came on its own is a card of its own. Your pinned folders follow."
      steps={[
        <>Click a page under <b>Data</b>, <b>By kind</b> or <b>Files</b> to browse, search and sort everything of that kind.</>,
        <>Press <b>Upload Files</b> and pick files, or drop files from your computer anywhere on the page, to upload them. A file shows up under <b>Recent data</b> at once; its images appear in its card when the conversion has finished.</>,
        <>Click an image tile to open the dataset’s page. Click a file’s, table’s or mesh’s name to open it.</>,
        <>A file’s card shows its first five images, the first one largest. When it holds more, click <b>+N more</b> to see all of them on the file’s page.</>,
        <>What was made from an image or a table (masks, measurements, meshes) shows on its card: as names along the bottom of a large image tile, as a count on a small one and on the other cards. Click a name to open it; click the count or <b>+N</b> to open its lineage.</>,
        <>Select one or more image tiles to start a task on them: the selection panel and the right-click menu list what can run on them.</>,
        <>Drag an image or table tile onto a pinned folder to file it there.</>,
        <>Press <b>Show more</b> to load older data.</>,
        <>Type into <b>Search by name…</b> above the cards to find data by its name. A file also shows when one of its images has the name.</>,
        <>Press <b>Anyone</b> above the cards and pick <b>Me</b> or a member to see only what they brought in.</>,
        <>Press <b>Any collaboration</b> and pick one to see only what was put in it. A file shows when it, or an image converted out of it, is in the collaboration.</>,
        <>Press <b>Any spec</b> and tick what kind of image to show: one spatial kind (such as <b>Images</b> or <b>Volumes</b>) and any acquisition kinds with it. A file shows when one of its images matches.</>,
        <>Choose <b>Acquired</b> or <b>Created</b>, then set a date range next to it: <b>Acquired</b> keeps what was recorded at the microscope in that range, <b>Created</b> what was brought in then.</>,
        <>Press <b>Clear filters</b> to see all of your recent data again.</>,
      ]}
      tips={[
        <>Only images and the files they came from have an acquisition time: with <b>Acquired</b> and a date range set, tables, meshes and matrices are not listed.</>,
        <>The filters are part of the page’s address, so a filtered home page can be shared as a link.</>,
        <>The <b>Statistics</b> tab of the sidebar summarizes how much data you have.</>,
        <><b>Recent data</b> lists only what was brought in: data computed from other data (masks, deconvolutions, measurements) is found on the card of what it came from, or on the list pages above.</>,
      ]}
    />
  ),
  peerHome: (
    <PageHelp
      intro="The data of one other user: their datasets, tables and collections (each as the lens that selects all of it), folders and files, as far as you are allowed to see them."
      steps={[
        <>Set a date range in the header to see only what they created in that period.</>,
        <>Press <b>All Data</b> to list top-level folders only. The button then reads <b>No Parent</b>; press it again to see every folder.</>,
        <>Click any dataset, folder or file to open it.</>,
      ]}
      tips={[
        <>The <b>Statistics</b> tab of the sidebar summarizes this user’s data.</>,
      ]}
    />
  ),
  arrayDatasets: (
    <PageHelp
      intro="Every array dataset you can see: images, volumes, time series and other n-dimensional arrays with named axes."
      steps={[
        <>Type into the search field to find a dataset by name.</>,
        <>The filters sit in a row under the title: the origin pill (<b>Acquired only</b> by default, which hides data computed from other data), <b>Any spec</b> to keep one kind of data, the date range, and the sort pill to change the order. <b>Clear filters</b> puts them all back.</>,
        <>Click a dataset to open it in the viewer.</>,
        <>Right-click a dataset and choose <b>Visualize</b> to view it, <b>Calibrate…</b> to give its pixels physical units, or <b>Register Into…</b> to place it in a shared space.</>,
        <>Right-click and choose <b>Move to Folder</b> to file it away.</>,
      ]}
    />
  ),
  arrayDatasetSpec: (
    <PageHelp
      intro="Array datasets of one kind only. The kind is fixed by the page; everything else works like the full dataset list."
      steps={[
        <>Type into the search field to find a dataset by name.</>,
        <>Use the row of filters under the title to narrow the list (origin, further specs, date range) and the sort pill to change the order; <b>Clear filters</b> puts them all back.</>,
        <>Click a dataset to open it, or right-click it for <b>Visualize</b>, <b>Calibrate…</b>, <b>Register Into…</b> and <b>Move to Folder</b>.</>,
      ]}
      tips={[
        <>The other kinds are listed in the module’s navigation under “By kind”.</>,
      ]}
    />
  ),
  arrayDataset: (
    <PageHelp
      intro="One array dataset, in the viewer. The page opens the dataset’s default scene (the one its tile shows), or the first scene it is drawn in."
      steps={[
        <>Press <b>Visualize</b> to draw the dataset, if it is in no scene yet.</>,
        <>Pick a scene in the dropdown under the title, and press <b>Make default</b> to open the dataset on it from now on.</>,
        <>Open the <b>Layers</b> tab to change contrast, channels and visibility, and to see which part of the data each layer draws.</>,
        <>Press <b>+ Add derived</b> under the layers: what the scene's data was made from, and what was computed from it (a mask, a projection, a measurement table, meshes), as a small lineage graph. Click one and pick how to show it: the way its axes suggest comes first, and the layer is added at once.</>,
        <>Unfold a mask’s card to see the objects in it, and click one to zoom to it. Or double-click an object in the picture and choose <b>Zoom to object</b>.</>,
        <>Use the folder button in the header (it shows the current folder, or <b>Unfiled</b>) to move the dataset.</>,
        <>Press <b>Dataset</b> in the header for what can be done to the dataset itself, such as deleting or calibrating it.</>,
      ]}
      tips={[
        <>Drag the sliders at the right and bottom edge to move through Z and the other dimensions.</>,
        <>Pick <b>Quad</b> in the view switch at the bottom right to see the XY, XZ and YZ slices beside the 3D view. Click in a slice to move the crosshair there: the other slices follow, and the 3D view shows where they cut. Zooming one slice zooms all three, and the button next to a panel’s name enlarges it.</>,
        <>To look at a stack from the side, open the view settings (the gear at the bottom right of the canvas) and pick another <b>Plane</b>, e.g. <b>XZ</b>; the Z slider then moves through the axis you now look down. Flat layers show <b>flat in this view</b> until you switch back, and camera tours only play in <b>XY</b>.</>,
        <>The <b>Info</b> tab shows what the dataset is, what it was derived from and what was derived from it.</>,
        <>The <b>Inspect</b> tab shows how each visible layer was acquired, as far as that was recorded, at what is on screen; hold <b>P</b> over the scene and it narrows to that point. A dataset in no scene shows its whole acquisition there: when, the light path and its instrument, how the microscope stood, and the OME metadata and source header in full. Type into a search box there to find a value by its name.</>,
      ]}
    />
  ),
  coordinateSystems: (
    <PageHelp
      intro="Coordinate systems are the spaces your data lives in: a dataset’s own pixel grid, the calibrated physical space derived from it, and the shared world spaces that scenes are built over."
      steps={[
        <>Type in <b>Search coordinate systems…</b> to find one by name. Pick <b>Holds data</b> or <b>Reference frames</b> under <b>Any space</b>, a person under <b>Anyone</b>, or a creation date range to narrow the list; <b>Clear filters</b> shows everything again.</>,
        <>Click a coordinate system to see what is registered into it and what it maps into.</>,
        <>Right-click one and choose <b>Visualize</b> to view what resides in it: as a chart when it has a single measured axis, as a scene otherwise.</>,
        <>Right-click one and choose <b>Register…</b> to place a dataset, a table or another space into it.</>,
        <>Drag an array dataset or a table dataset onto a coordinate system and choose <b>Register Dataset Here</b> or <b>Register Table Here</b>.</>,
      ]}
    />
  ),
  coordinateSystem: (
    <PageHelp
      intro="One coordinate system, drawn as a graph: the spaces that map into it and the spaces it maps into. Each connection is a registration or a calibration."
      steps={[
        <>Pan and zoom the graph to follow how this space connects to others. It opens on this space and the spaces directly linked to it.</>,
        <>Click a space to unfold it: every space one connection away grows out of it and the others move aside. Click it again to fold them back in. The <b>+</b> / <b>−</b> under a space does the same. Click a space’s name to open its page instead.</>,
        <><b>Simplify</b> is on at first: residents are counted inside their space, pyramid levels are hidden and look-alike spaces are drawn as one. Turn it off to see every space and resident as its own node; the <b>+</b> / <b>−</b> then also says how many spaces it would show or hide.</>,
        <>Press <b>Fold all back to …</b> under the graph to return to the neighbourhood the page opened on.</>,
        <>On a space that holds no data of its own, press <b>Register…</b> to place a dataset, a table or another space into it.</>,
        <>On a dataset’s own space, press <b>Calibrate…</b> to give its pixels physical units.</>,
        <>Open the <b>Registrations</b> tab of the sidebar to see every connection as a table, one direction each.</>,
        <>Press <b>Visualize</b> to show what resides in this space as a chart or a scene, whichever fits its axes.</>,
        <>Open the <b>Visualizations</b> tab to find the scenes and charts that use this space as their world.</>,
      ]}
      tips={[
        <>A red badge counts placements that are assumed rather than measured. Check those before trusting distances.</>,
        <>The <b>Provenance</b> tab shows how this space came to be.</>,
      ]}
    />
  ),
  tableDatasets: (
    <PageHelp
      intro="Table datasets hold measurements as rows and columns. Their coordinate columns say where each row sits in space, so a table can be shown next to the images it was measured on."
      steps={[
        <>Narrow the list with the row over it: type a name into <b>Search tables…</b>, pick who made it, pick a <b>kind</b> (how its rows are placed, and whether they are timed, tracked, keyed…), or a date range. <b>Clear filters</b> undoes them; the filters stay in the page’s address, so a narrowed list can be shared.</>,
        <>Use the sort pill to show the oldest first or order by name, and <b>Show more</b> at the foot to load further tables.</>,
        <>Each card shows the table’s first columns, coordinates first; click it to browse its rows.</>,
        <>Drag a table onto a coordinate system and choose <b>Register Table Here</b> to place it in that space.</>,
        <>Drag a table onto a folder and choose <b>Move Tables to Folder</b> to file it away.</>,
      ]}
    />
  ),
  tableDataset: (
    <PageHelp
      intro="The rows of one table dataset. Everything about the table itself (what it describes, how many rows and columns it has, who made it, its columns, axes, joins and where it came from) is in the Info tab of the sidebar."
      steps={[
        <>Open the <b>Info</b> tab and click a source under <b>Describes</b> to open the mask or meshes this table measures.</>,
        <>Scroll the rows to read further; drag the scrollbar to jump anywhere in the table. The line under the rows says which rows are on screen.</>,
        <>Type into <b>Search all columns…</b> to filter the rows.</>,
        <>Click the sort arrow in a column header to order by that column.</>,
        <>Click a column’s name to see its values. On a number column, drag across the bars (or type the bounds) to keep only that range; on any other column, click values to keep only their rows. Each filter shows as a chip next to the search; press its × to remove it.</>,
        <>Right-click a cell to keep only rows with the same value, a similar one (±10%), at least or at most it, or to exclude it. You can also copy the value or select the row from there.</>,
        <>Press <b>All columns</b> to hide the columns you do not need; it then says how many are shown. <b>Clear filters</b> brings the search and every column back.</>,
        <>Press <b>Export as CSV</b> to download the table with the columns currently shown.</>,
        <>Point at a row and tick its checkbox (or right-click a cell and choose <b>Select row</b>) to select it, then press <b>Export … selected</b> to download the selected rows. A selection stays while you scroll.</>,
      ]}
      tips={[
        <>Drag the edge of a column header to resize it; double-click the edge to fit the content.</>,
        <>The <b>Space</b> tab shows the coordinate system this table owns and what it is registered into.</>,
        <><b>Joins</b> in the Info tab lists the tables this one points to, and the tables that point to it.</>,
      ]}
    />
  ),
  meshCollections: (
    <PageHelp
      intro="Mesh collections: surfaces extracted from your data, such as segmented cells, stored together in one place."
      steps={[<>Click a collection to open it and browse its objects.</>]}
    />
  ),
  fixtures: (
    <PageHelp
      intro="Fixtures: hardware around the sample, such as a coverslip, a dish or a holder, each a 3D model in its own units."
      steps={[<>Click a fixture to open its preview.</>]}
    />
  ),
  meshCollection: (
    <PageHelp
      intro="A collection of meshes (surfaces, cells, organelles) in a scene of its own space. Each mesh has a page of its own."
      steps={[
        <>Press <b>Open in a scene</b> when the meshes are in no scene yet.</>,
        <>Open the <b>Meshes</b> tab to list every mesh; click one in the scene to select it.</>,
        <>The <b>Info</b> tab says which coordinate system the meshes are in and what they were made from.</>,
      ]}
    />
  ),
  meshObject: (
    <PageHelp
      intro="One mesh of a collection, shown selected in its collection's scene."
      steps={[
        <>The <b>Info</b> tab lists what was computed from this mesh.</>,
        <>Use the scene picker under the title to look at the mesh in another of its collection's scenes.</>,
      ]}
    />
  ),
  projects: (
    <PageHelp
      intro="Projects are pieces of work, such as a study. A project holds the entities added to it, and everything they are made of: adding a mouse adds its slices and cells."
      steps={[
        <>Press <b>New Project</b>, name it and press <b>Create and design</b>: its design page opens, where you say what may be in it, how it is grouped and who is kept blind.</>,
        <>Select entities and choose <b>Add to Project…</b> in their menu, or drag them onto a project.</>,
        <>Choose <b>Pin / Unpin on Knowledge</b> in a project’s menu to keep it on the Knowledge page; <b>Pinned</b> lists yours.</>,
      ]}
    />
  ),
  project: (
    <PageHelp
      intro="One piece of work: its samples, what was done to them, and the data about them."
      steps={[
        <>Its samples come in one section per slot its design names (Mice, Slices), each saying what it takes and how full it is. Without a design there is one <b>Samples</b> section; turn on <b>with their parts</b> there to list everything they are made of.</>,
        <>Press <b>Pin to Knowledge</b> to keep it on the Knowledge page. Press <b>Add samples</b>, or <b>Add</b> on a section, to add more.</>,
        <>Press × on a card to take a sample out of the project; the sample itself stays. One a rule brought in has none.</>,
        <><b>Events</b> and <b>Measurements</b> list what was done to its samples and their parts.</>,
        <>Press <b>Design</b> (your own projects only) to open its design page.</>,
      ]}
    />
  ),
  protocolEdit: (
    <PageHelp
      intro="A protocol, written on its own page: its steps, who takes part, and what is noted each time it is done."
      steps={[
        <>A new protocol starts with <b>What does it do?</b>: pick <b>Alter</b> (treated, stays what it is), <b>Transform</b> (becomes something else), <b>Create</b> (something new appears), <b>Combine</b> (several in, one out) or <b>End</b> (used up). It sets the participants; <b>Start blank</b> sets none.</>,
        <>Write the <b>Steps</b> as you would in a notebook. Type <b>/</b> on an empty line for any block: numbered steps, a checklist, a <b>Safety</b> or <b>Critical step</b> callout, a toggle, columns, a <b>Picture</b>. Paste or drop a picture to upload it into the protocol (what is recorded at each event goes on that event instead). Markdown works as you type (<b>## </b>, <b>1. </b>, <b>[] </b>, <b>---</b>), and a block moves by the grip left of it.</>,
        <>Name who takes part as you write: type <b>@</b> and a word (“First take the <b>@</b>mouse”). It lists the participants already there; a new word makes a participant of that name, and its chip opens to say how it takes part, which kinds, and how many (click a chip any time to change it). Kinds by name and <b>tags</b> are offered too: <b>Any antibody</b> takes every kind tagged antibody, also ones tagged later. <b>May be unknown</b> lets an event say only the kind, where nobody knows which one it was. Renaming a participant renames its mentions; one the steps never name is marked <b>not mentioned in the steps</b>.</>,
        <>Name what is noted at each event the same way with <b>#</b> (“keep it at <b>#</b>temperature”): a new word adds it under <b>Noted for each event</b>, and its chip opens to say what sort of value it is. On an event's page the chip shows what was noted.</>,
        <>Under <b>Participants</b>, the left side is <b>what goes in</b> and the right side <b>what comes out</b>. Press <b>Add what goes in</b> (or <b>comes out</b>), pick what it is (a subject, a specimen, a reagent…), then which kinds and how many. The pencil on a participant changes it.</>,
        <>Under <b>Noted for each event</b>, press <b>Add</b> for every value to write down: a temperature, a duration. What is noted per participant (a reagent's volume) is set on that participant, under its pencil.</>,
        <>Press <b>Save</b>. Editing a protocol saves its next version; events already recorded keep theirs.</>,
      ]}
    />
  ),
  projectDesign: (
    <PageHelp
      intro="A project's design, one section under the other: what may be in it, how its members sort into groups, who is kept blind, and members to add by hand. Nothing changes until you save."
      steps={[
        <>Under <b>Layout</b>, press <b>Slot</b> to say what kinds it takes and how many. Tick <b>Bring in whatever took part in an event</b> to fill a slot by rule.</>,
        <>Under <b>Groups</b>, press <b>Group</b> and say which recorded event sorts a member into it.</>,
        <>Under <b>Blinding</b>, pick the protocols to keep from blind members and click a member to blind them.</>,
        <>Watch the <b>Preview</b> tab on the right: it shows how many members each slot and group would hold, or why the design is refused.</>,
        <>Press <b>Save Design</b> to save and go back to the project, or <b>Cancel</b> to leave it as it was.</>,
      ]}
    />
  ),
  projectTable: (
    <PageHelp
      intro="A table built from a project. The rows follow a path down each member's data, the way the lineage page walks it; the columns read what the path ends at. Values are worked out whenever the table is read, so new data shows up without re-running anything."
      steps={[
        <>Under <b>Rows</b>, pick the feature whose measured data the path starts at, then press <b>Step</b> for each hop down: a mask made with your segmentation app, then the table your analysis app keyed to it.</>,
        <>Each row of that table is a row here, its member&apos;s own values beside it; a member whose path finds no table keeps one row, with a warning. Summaries per member or group are a view over this one table.</>,
        <>Someone blind to the project reads the same table by code, without groups or columns that give the condition away; the owner sees which data names would.</>,
        <>Under <b>Columns</b>, press <b>Column</b>: it starts where the rows end. Step further down if the value lies elsewhere (a scalar your analysis app made), then pick it from what was actually found there. <b>Attribute</b> adds a member&apos;s own attribute; the <b>…</b> on a column holds its unit, plausible range and what to do with several values.</>,
        <>A value found both computed and judged is listed once for each; pick the one you mean, or set <b>Who says so</b> under <b>…</b>. A step of a path can ask for either too. <b>Leave out anything that rests on a judgement</b>, under <b>Rows</b>, does it for the whole table and says on each row what was left out.</>,
        <>Click a row to see its way down in the <b>Where it comes from</b> tab. When the path ends at several tables, the buttons there narrow the path or say which one to read.</>,
        <>Press <b>Save</b> to keep the rules as the project's next readout version.</>,
      ]}
    />
  ),
  entities: (
    <PageHelp
      intro="Entities are the things your data is about: animals, slices, cells, reagent lots. Data measures or marks them; protocol events happen to them."
      steps={[
        <>Narrow the cards with the filter row: category, kind, project, the protocol they underwent, who made them, when.</>,
        <>Press <b>New</b> to make one; give it a kind and, if it is part of something, what it is part of.</>,
        <>Click an entity to see its timeline, its parts and the data about it.</>,
      ]}
    />
  ),
  entity: (
    <PageHelp
      intro="One thing: what it is part of, what was done to it, and the data about it."
      steps={[
        <>The <b>Timeline</b> tells its story oldest first (flip it to newest first in the heading): its events, each measurement with the data it made, and only its own line: what it is part of counts until it was made from it, and its siblings in an event are left out. Where a step made it into something else (the brain out of the perfusion, the slice out of the sectioning), a row branches off the rail underneath it; the rail is dashed while it tells what it came from and solid from where it was made. Switch off <b>Lineage</b> to see only what happened to it itself. The list of its data is in the Info sidebar.</>,
        <>Press <b>Record Event</b> at the start of the <b>Timeline</b> and pick what was done: each protocol it can take part in is listed with the role it would have. If the protocol is not written down yet, pick <b>New protocol…</b>: it opens on its own page, and once saved you come back here with its first event ready to record.</>,
        <>Press <b>New Part</b>, pick what kind of thing it is by its symbol and name it.</>,
        <>Drag a dataset or a shape onto it to say the data measures or marks it.</>,
      ]}
    />
  ),
  entityKinds: (
    <PageHelp
      intro="Kinds of things: Animal, Slice, Cell, MAP2. Every entity has one; a channel or a shape can show one. Reagents are kinds too, but they have a list of their own under Reagents."
      steps={[
        <>Press <b>New Kind</b> to make a kind: pick what sort of thing it is by its icon and name it. A kind that exists already is kept as it is.</>,
        <>Under <b>What each one of them records</b>, add what every entity of the kind should note: genotype, sex, date of birth.</>,
        <>Click a kind to see its entities and the data that shows it.</>,
      ]}
    />
  ),
  entityKind: (
    <PageHelp
      intro="One kind of thing: its entities, and the channels and shapes that show it."
      steps={[
        <><b>Entities</b> is a table: one row each, one column for everything the kind records. Press the pencil on a row to fill in its values, and <b>New</b> to make one of this kind.</>,
        <>Press <b>Schema</b>, or <b>Edit</b> in a column's menu on the table, to change what its entities record and what the kind does.</>,
        <>Press <b>Data</b> to see the newest data measuring something of this kind.</>,
        <>Press <b>Edit</b> to rename it, or search a database under <b>Listed in</b> to link an entry.</>,
      ]}
    />
  ),
  comments: (
    <PageHelp
      intro="What was said lately anywhere in mikro, newest first: comments and replies on entities, kinds, protocols, projects, datasets and annotations."
      steps={[
        <>Click what a comment is on to open it; its <b>Comments</b> tab holds the whole thread.</>,
        <>Narrow to comments <b>by me</b> or <b>mentioning me</b>, to open or resolved ones, or search their text.</>,
      ]}
    />
  ),
  trash: (
    <PageHelp
      intro="Deleted entities and kinds, each with what went along with it: its parts, the mentions and labels of them, their relations and placements."
      steps={[
        <>Press <b>Restore</b> to bring all of it back at once.</>,
        <>Admins can <b>Purge</b> one: deleted for good, before the trash empties itself.</>,
      ]}
    />
  ),
  kindFeature: (
    <PageHelp
      intro="One feature of a kind: a part a shape, a mask label or data can say it is (a soma, an AIS start), with every place that marks it and the data about it, across all of the kind's entities."
      steps={[
        <>The symbols say which shapes may mark it: the same as the annotate tools'.</>,
        <>Click a row's data to open it, or its entity to see that one thing.</>,
        <>A curator changes the features (and their symbols) with <b>Edit features</b>.</>,
      ]}
    />
  ),
  entityKindData: (
    <PageHelp
      intro="The data measuring something of this kind, newest first: uploads and data that came on its own. What was computed from it is reached from its card."
      steps={[
        <>Click a card to open the file or the image; the images inside a file's card are their own.</>,
        <>Press <b>Show more</b> for older data, and <b>Back</b> to return to the kind.</>,
      ]}
    />
  ),
  entityKindSchema: (
    <PageHelp
      intro="A kind's schema: the columns each of its entities records, in the order its table shows them, and what the kind does. Nothing changes until you press Save schema."
      steps={[
        <>Under <b>Columns</b>, press <b>Add column</b> to record something more (genotype, sex), change a column's sort or unit, or press the cross to archive it. Drag a column by its grip to put it in order, or focus the grip and press ↑ / ↓.</>,
        <>A column marked <b>Behaviour column</b> holds what each one does of its own (its expiry, its peaks): it can't be changed on its own, only moved. Take the behaviour away first.</>,
        <>Under <b>Behaviours</b>, press one of <b>Binds</b>, <b>Carries</b>, <b>Fluoresces</b>, <b>Expires</b>, <b>Relates</b> or <b>Stored</b> to add it, then fill in its fields. <b>Different for each</b> gives it a column each one fills in.</>,
        <><b>Preview</b> shows the table with made-up rows as the schema would draw it. A kind that is <b>Stored</b> gets a <b>Stored in</b> column: where each one is kept.</>,
        <>Press <b>Save schema</b>, or <b>Discard</b> to go back to what is saved. Under <b>Archived</b>, restore a column or relation taken away.</>,
      ]}
    />
  ),
  specimens: (
    <PageHelp
      intro="Specimens: the kinds of thing that are measured. An animal, a patient, a slice, a well. Data measures a specimen; structures are found in it, and reagents are applied to it."
      steps={[
        <>Press <b>New Specimen</b> to make a kind, and add what every one of them records: sex, genotype, date of birth.</>,
        <>Click a kind to see every one of them in a table, and the data that measures them.</>,
      ]}
    />
  ),
  structures: (
    <PageHelp
      intro="Structures: the kinds of thing found in a specimen. A cell, a nucleus, the hippocampus, MAP2. Shapes and mask labels mark them; channels label them."
      steps={[
        <>Press <b>New Structure</b> to make a kind. Under <b>Schema</b>, name its parts a link can point at: a soma, an axon start.</>,
        <>Click a kind to see the ones marked so far, and the data that shows them.</>,
      ]}
    />
  ),
  reagents: (
    <PageHelp
      intro="Reagents: the antibodies, dyes, fluorescent proteins and compounds samples are treated with. Recording which ones touched a sample is how a channel knows what it shows."
      steps={[
        <>Press <b>New Reagent</b> and pick what it is, then type its name into the search box to find it in a public database (Antibody Registry, FPbase, PubChem, UniProt): picking an entry fills in what the database knows.</>,
        <>Nothing found? Fill in <b>Raised in</b>, <b>Against</b> and <b>Carries</b> yourself. Under a field, <b>Find in UniProt</b> or <b>Find it in FPbase</b> looks up that one thing.</>,
        <>Click a reagent to see what it does and its lots.</>,
      ]}
    />
  ),
  reagent: (
    <PageHelp
      intro="One reagent: what it carries, what it binds, the species it was raised in, where it is excited and where it fluoresces, and its lots and preps."
      steps={[
        <>Under <b>What it does</b>, click what it binds or carries to open that kind.</>,
        <>Press <b>New lot</b> beside <b>Lots and preps</b> to add the tube you actually have. <b>Schema</b> records something for every lot: a lot number, an expiry date, a dilution.</>,
        <>Click a database chip under the title (such as <b>RRID:AB_…</b>) to open its entry in your browser.</>,
        <>Press <b>Edit</b> to rename it, change what it binds and carries, or search a database under <b>Listed in</b> to link an entry.</>,
      ]}
    />
  ),
  atlases: (
    <PageHelp
      intro="Atlases are shared reference frames, such as the Allen mouse brain, with a template, an annotation volume and a tree of structures."
      steps={[
        <>Import one with <code>upload_brainglobe_atlas.py</code>.</>,
        <>Click an atlas to browse its structures and the data registered within them.</>,
      ]}
    />
  ),
  atlas: (
    <PageHelp
      intro="One atlas: its frame, its volumes and its structure tree."
      steps={[<>Expand the tree and click a structure to see which datasets are registered within it.</>]}
    />
  ),
  storages: (
    <PageHelp
      intro="Storage is where things are kept: rooms, freezers, racks and boxes, each inside the one that holds it. A box with a layout has slots like C4; a shelf or a drawer just holds things."
      steps={[
        <>Press <b>New Storage</b> to add a freezer or a room. Open it to add the racks and boxes inside.</>,
        <>Type into <b>Search storage…</b> to find one anywhere in the tree.</>,
        <>To put something away, right-click it (a lot, a sample) and pick <b>Put Away…</b>, or drop it onto a storage.</>,
      ]}
    />
  ),
  storage: (
    <PageHelp
      intro="One storage: where it sits, how it is kept, and what is in it. One with a layout is drawn slot by slot."
      steps={[
        <>Click an empty slot to put something there, or another storage (a box) there. <b>New Storage Inside</b> adds one that sits in no slot.</>,
        <>Drop a lot or a sample onto the storage to put it away here.</>,
        <>Right-click what sits in a slot to open it, move it or take it out.</>,
      ]}
    />
  ),
  instruments: (
    <PageHelp
      intro="Instruments are the machines data was acquired on, each stored once by its hardware, newest first. When the hardware changes, it is a new instrument; a setup groups those that are one physical machine."
      steps={[
        <>An instrument is stored when data arrives with the machine it was acquired on. There is nothing to create here.</>,
        <>Type into <b>Search instruments…</b> to find one by its name or reference, or narrow by its sort.</>,
        <>Press <b>In no setup</b> to see those nobody has put in a setup yet. Right-click one and pick <b>Put in Setup…</b>, or drag it onto a setup.</>,
        <>Click an instrument to see its light path, every part it has and what was acquired on it.</>,
        <>Right-click an instrument and pick <b>Name Instrument…</b> to give it the name your facility calls it by.</>,
      ]}
    />
  ),
  instrument: (
    <PageHelp
      intro="One instrument: its light path with every part it has, which of them are used one at a time, and the datasets acquired on it. This is the instrument itself, not how it was set for one acquisition."
      steps={[
        <>Press <b>Put in Setup</b> to say which physical machine it is. Its datasets then count as acquired on that setup.</>,
        <>Press <b>Name</b> (or <b>Rename</b>) to say what your facility calls it. Its hardware and its datasets stay as they are.</>,
        <>Hover a part of the drawing to read what is recorded about it. Click a light path to open it in 3D.</>,
        <>Under <b>Parts</b>, click a part to see every instrument that has it.</>,
        <>To see how it was set for a dataset, open the dataset and its <b>Inspect</b> tab.</>,
      ]}
    />
  ),
  parts: (
    <PageHelp
      intro="Parts are pieces of hardware, such as objectives, lasers and cameras. Each is listed once, whatever instruments have it."
      steps={[
        <>A part is stored when data arrives with the hardware it was acquired on. There is nothing to create here.</>,
        <>Type into <b>Search parts…</b> to find one by its name, model or serial number, or pick its <b>Kind</b>.</>,
        <>Right-click a part and pick <b>Put in Setup…</b> to say which machine it is on.</>,
      ]}
    />
  ),
  part: (
    <PageHelp
      intro="One part: what it is sold as, what it does to light, the instruments that have it and what was acquired with it."
      steps={[
        <>Press <b>Put in Setup</b> to say which machine it is on, and since when. What was acquired with it in that time counts as acquired on the setup.</>,
        <>When it is swapped, open the setup, press <b>Parts</b> and say until when it was there.</>,
      ]}
    />
  ),
  atlasStructure: (
    <PageHelp
      intro="One structure of an atlas: where it sits in the tree, what it contains, and the datasets registered within it."
      steps={[<>Register a dataset here with <b>Register in atlas…</b> in the dataset’s <b>Info</b> tab.</>]}
    />
  ),
  protocols: (
    <PageHelp
      intro="Protocols are procedures done to things: an injection, a fixation, a slicing. Each says who takes part (roles) and what is noted each time (parameters)."
      steps={[
        <>Press <b>New</b> to write one.</>,
        <>Click a protocol to record events of it.</>,
      ]}
    />
  ),
  calendar: (
    <PageHelp
      intro="The calendar: what is planned beside what was done, as a month, a week or a day. Plans are in the brand colour, recorded events are grey. A plan whose protocol runs on a setup, with none booked yet, is dashed amber and flagged To book a setup."
      steps={[
        <>Press <b>Plan</b> to plan an event: pick the protocol, who takes part, its setup and a free slot in the setup’s week.</>,
        <>In <b>Week</b> or <b>Day</b>, drag along a day’s time to plan that stretch, or double-click a time to plan from it for the protocol’s duration. <b>Esc</b> lets go of a drag.</>,
        <>In <b>Month</b>, double-click a day to plan on it from 09:00. Click a date to open that day.</>,
        <>Click <b>To book a setup</b> on a plan to pick its setup and time.</>,
        <>Pick a setup in <b>Every setup</b> to see only what is on it; in a week or a day its closed hours are greyed and its blocks hatched. <b>To book</b> shows only the plans still without a setup.</>,
        <>Click a plan to open it, or right-click it to record, skip or cancel it.</>,
      ]}
      tips={[<>Clashes are warned of, never refused: a plan with a warning shows a triangle and how many.</>]}
    />
  ),
  setups: (
    <PageHelp
      intro="Setups are the machines protocols run on, such as a vibratome or a confocal, whatever instruments they became. A plan of a protocol books one of them."
      steps={[
        <>Press <b>New Setup</b> to add one. Give it a category (vibratome, confocal) so a protocol can ask for any setup of it.</>,
        <>Click a setup to see its week, set its hours and block time.</>,
      ]}
    />
  ),
  setup: (
    <PageHelp
      intro="One setup: its week, the times it is blocked, what is planned on it, the hardware it is made of and what was acquired on it."
      steps={[
        <>Press <b>Parts</b> to say which parts it has or had, and when. You can also drag a part or an instrument onto the setup.</>,
        <>Press <b>Add Instruments</b> to say which instruments are this machine. An instrument is new each time the hardware changes.</>,
        <>In <b>Week</b>, grey is closed, coloured is taken (a plan, a recorded event, a block) and green is free. Click a free stretch to plan there.</>,
        <>Press <b>Hours</b> to say when it can be booked each week, in its own time zone. Without hours it can be booked any time.</>,
        <>Press <b>Block Time</b> for maintenance or a service visit. Hover a block and press × to take it away.</>,
      ]}
      tips={[<>Plans booked outside its hours or into a block are warned, not refused.</>]}
    />
  ),
  plans: (
    <PageHelp
      intro="Every plan as a list, day by day. Upcoming plans are shown soonest first; past ones latest first. The Calendar shows the same plans laid out in time."
      steps={[
        <>Pick <b>When</b> to see what is overdue (still to do, its time past), what is past, or everything.</>,
        <>Narrow by <b>State</b>, <b>Protocol</b>, <b>Setup</b> or <b>Project</b>. <b>To book</b> shows only the plans still without a setup, across every week.</>,
        <>Click <b>To book a setup</b> on a plan to pick its setup and time; right-click a plan to record, skip or cancel it.</>,
      ]}
    />
  ),
  plan: (
    <PageHelp
      intro="One plan: what will be done, when, on which setup and to whom, and what it clashes with."
      steps={[
        <>Press <b>Record</b> once it is done: the event is recorded and the plan set done.</>,
        <>Press <b>Change</b> to move it or book another setup.</>,
        <>Right-click it, or use its menu, to skip or cancel it.</>,
      ]}
    />
  ),
  protocol: (
    <PageHelp
      intro="A procedure, and every time it was done."
      steps={[
        <>Press <b>Record event</b> to note one time it was done: when, to whom, with which parameters. A role the event makes (a slice cut from a brain) can make the new entity right there.</>,
        <>Press <b>Edit</b> to change its steps, roles or parameters. Each save is a version; events already recorded keep the one they followed (see <b>Versions</b> in the Info tab).</>,
        <><b>Events</b> lists every time it was done.</>,
      ]}
    />
  ),
  event: (
    <PageHelp
      intro="One thing that happened: a procedure done, data acquired (a measurement), or something no one did, such as a birth. Edit it in place; its history keeps every version, and who saved it."
      steps={[
        <>Press <b>Edit</b> to fix what happened, <b>Change time</b> to move it.</>,
        <>Press <b>Delete</b> to remove it; it drops out of every timeline. The datasets of a measurement stay.</>,
      ]}
    />
  ),
  events: (
    <PageHelp
      intro="Everything that happened: procedures done to entities, measurements (a Head CT, a confocal session), and occurrences such as a birth or a death."
      steps={[
        <>Select datasets and choose <b>Record Measurement…</b> to record one with its data.</>,
        <>On an entity, record a procedure it underwent, or <b>Record Occurrence…</b> for what happened to it.</>,
      ]}
    />
  ),
  scalarDatasets: (
    <PageHelp
      intro="Scalars are single values computed from data, such as a length or a count: a number with a unit, or a code."
      steps={[<>Type into the search field to find a scalar by name.</>]}
    />
  ),
  scalarDataset: (
    <PageHelp
      intro="One value. What it was computed from is its lineage; what it is about is in the Knowledge tab."
      steps={[<>Open <b>Knowledge</b> and search for the thing it is about to link it.</>]}
    />
  ),
  sparseDatasets: (
    <PageHelp
      intro="Sparse datasets are large matrices stored by their non-zero cells only, for example cells against genes."
      steps={[
        <>Type into the search field to find a sparse dataset by name.</>,
        <>Open <b>Sort</b> to change the order.</>,
        <>Click a dataset to see its axes and stored layouts.</>,
      ]}
    />
  ),
  sparseDataset: (
    <PageHelp
      intro="The structure of one sparse matrix: its two axes and the layouts it is stored in. A matrix this size is mostly zeros, so the page shows its shape rather than its cells."
      steps={[
        <>Read <b>Axes</b> to see what the rows and columns enumerate and which table names them.</>,
        <>Read <b>Layouts</b> to see which axis each stored layout indexes.</>,
        <>Open the <b>Info</b> tab of the sidebar for the facts about the dataset.</>,
        <>Open the <b>Space</b> tab to see what the matrix was computed from.</>,
      ]}
    />
  ),
  fixture: (
    <PageHelp
      intro="A fixture: hardware around the sample, such as a coverslip, a dish or a holder, in its own units. The preview shows the model alone; where it sits relative to the sample is set by registering it, and shows in a scene."
      steps={[
        <>Drag in the preview to turn the model, and scroll to zoom.</>,
        <>Open the <b>Info</b> tab of the sidebar for its file, size and units.</>,
        <>Open the <b>Space</b> tab to see where the model is registered.</>,
        <>Drop the model on a scene to add it as a layer.</>,
      ]}
    />
  ),
  annotations: (
    <PageHelp
      intro="Every shape drawn by hand in a scene: points, lines, rectangles and other regions of interest. An annotation belongs to its collection, so it survives when the scene is deleted."
      steps={[
        <>Type into the search field to find an annotation by name.</>,
        <>Open <b>Kind</b> to keep only one type of shape, and <b>Sort</b> to change the order.</>,
        <>Click an annotation to open the scene it was drawn in, centred on the shape.</>,
      ]}
      tips={[
        <>New annotations are drawn in a scene: hold <b>A</b> over the viewer and draw.</>,
      ]}
    />
  ),
  annotation: (
    <PageHelp
      intro="One annotation, opened in the scene it was drawn in. The viewer selects the shape and moves to it, so you see it in context."
      steps={[
        <>Drag the sliders at the right and bottom edge to move through Z and the other dimensions around the shape.</>,
        <>Open the <b>Info</b> tab of the sidebar for the facts about the shape: who drew it, its collection and the space it is written in.</>,
        <>Open the <b>Annotations</b> tab to see the other shapes of the same scene.</>,
      ]}
      tips={[
        <>An annotation whose collection was not made for a scene shows only its outline. Its drawing space is named in the <b>Info</b> tab.</>,
      ]}
    />
  ),
  folders: (
    <PageHelp
      intro="Folders organize your datasets, tables and files, like folders in a file system. This page lists the top-level folders; everything nested lives inside them."
      steps={[
        <>Press <b>New</b> to create a folder. It appears as “New Folder”.</>,
        <>Right-click the new folder and choose <b>Rename / Update Folder</b> to give it a real name.</>,
        <>Drag a folder onto another one and choose <b>Move to Folder</b> to nest it.</>,
        <>Click a folder to open it and see what is inside.</>,
      ]}
      tips={[
        <>Only folders without a parent show up here. A folder you moved into another one is found by opening its parent.</>,
      ]}
    />
  ),
  folder: (
    <PageHelp
      intro="The contents of one folder: its sub-folders, array datasets, table datasets and files. The Info tab of the sidebar holds everything about the folder itself."
      steps={[
        <>Click an item to select it, <b>Ctrl</b>-click to add or take one away, <b>Shift</b>-click to select a range. Double-click, or press <b>Enter</b>, to open it.</>,
        <>Press <b>New folder</b> (or <b>Ctrl+Shift+N</b>), type the name and press <b>Enter</b>. <b>Escape</b> gives up.</>,
        <>Press <b>F2</b>, or click the name of the selected item once more, to rename a folder, dataset, table or file in place.</>,
        <>Press <b>Delete</b> to delete what is selected. A selection of several kinds is asked about once per kind.</>,
        <>Drop files from your computer anywhere on the list, or right-click empty space and choose <b>Upload files…</b>, to upload them into this folder.</>,
        <>Drag items onto a sub-folder, or onto a folder in the breadcrumbs at the top, to move them there.</>,
        <>Right-click an item for its own actions, for example <b>Visualize</b> on an array dataset. Right-click empty space for <b>New folder</b>, <b>View</b>, <b>Sort by</b> and <b>Refresh</b>.</>,
      ]}
      tips={[
        <>The path above the title leads to every folder this one sits in; the arrow before it, <b>Backspace</b> or <b>Alt+↑</b> go up one.</>,
        <>The arrow keys move through the list, <b>Shift</b>+arrow extends the selection, <b>Ctrl+A</b> selects the whole page, <b>Escape</b> clears it.</>,
        <><b>Alt</b>-click an item to pick it as a partner, for actions that combine two things.</>,
      ]}
    />
  ),
  files: (
    <PageHelp
      intro="Every raw file that was uploaded, exactly as it came in. Converters turn files into array datasets; the file itself is kept."
      steps={[
        <>Click a file to see its details and the datasets derived from it.</>,
        <>Right-click a file and choose <b>Move to Folder</b> to file it away.</>,
        <>Right-click a file and choose <b>Delete File</b> to remove it.</>,
      ]}
      tips={[
        <>To upload new files, use <b>Upload Files</b> on the Dashboard, or drop them onto the Dashboard or an open folder.</>,
        <>When a file you upload is already stored, you are asked whether to <b>Use the stored file</b> or <b>Upload anyway</b>.</>,
      ]}
    />
  ),
  duplicates: (
    <PageHelp
      intro="Files that hold exactly the same bytes, grouped, the most space taken twice first. Nothing here is merged: every copy stays until you delete it."
      steps={[
        <>Click a file to open it; its <b>Info</b> tab lists the other files with the same bytes under <b>Same bytes</b>.</>,
        <>Right-click a copy you do not need and choose <b>Delete File</b>.</>,
      ]}
      tips={[
        <>A file appears here once its <b>Digest</b> is known (shown in its <b>Info</b> tab). New uploads usually have one right away; older ones get theirs when the hub's hashing job has run.</>,
      ]}
    />
  ),
  entityGraph: (
    <PageHelp
      intro="What is around an entity, an event or a project's members, in two separate graphs. Lineage is what happened, on a time axis: the protocol events each thing went through, what it was made from and what was made from it. Relations is timeless: what is part of what, and how things stand to each other whenever you look."
      steps={[
        <>In <b>Lineage</b>, each thing is a column, and time runs downwards: each row is a moment, dated on the left, with how long after the row above. Two events at different times are never in one row.</>,
        <>An event is one step in its row, coloured by its kind (every staining shares a colour, listed at the top left), with its protocol's own symbol, or where it has none one for what it did: a syringe where things were altered and carried on, scissors where something became something else, a blend where several became one, sparkles where something new appeared, a slashed circle where something was used up, a scan for a measurement.</>,
        <>A step's roles are its ports, as the protocol names them: what went in arrives at a port on its top, what carried on or came out leaves from a port on its bottom. Every line runs downwards. A thing that went through a step goes in and on out of the same role; one used up there ends at its port; what the step made hangs under it in a column of its own, and the first thing made from something used up carries straight on in its column.</>,
        <>A dashed port with a flask lists the reagents that filled it (antibodies, a fixative): they meet a sample only at a step, never by a line of their own. A database counts the data a step acquired. Click the step to list them, with each dataset's <b>Lineage</b>.</>,
        <>The picture starts at where you began, one step out, and always ends on steps. A thing with more around it that would end the picture waits on its port as <b>+N</b> instead: click it on a top port to follow what went in back to where it came from, on a bottom port to follow what came out on to what happened next. A plain <b>+</b> asks the step for more in that role; <b>−</b> folds it again. What was there stays put; the rest grows in around it.</>,
        <>Choose <b>Where it came from</b> or <b>What came of it</b> at the top to walk only one way. The ringed column is where you started; it, where it came from and what came of it are drawn full, the rest fainter.</>,
        <>In <b>Relations</b>, each thing is a circle, spread out with no axis and no layers, because nothing in it came before anything else. A solid line joins a whole to each of its parts; a dashed coloured line is a relation, labelled as its source reads it; it has an arrow when it reads differently from the other end (synapses onto), none when it reads the same both ways (littermate of). Nothing made from anything is drawn here: that happened, in an event, so it is in the lineage. The small number on a circle is how much data is about it.</>,
        <>Four or more things of one kind made by one event (or parts of one whole) are one stacked tile (a stack of circles in Relations). Click it to draw each of them.</>,
        <>A tile with a <b>+</b> has more around it than is shown; hover the <b>+</b> to see what. Click it to load that; click it again (now <b>−</b>) to fold it away. Choose how many steps out the picture starts with at the top.</>,
        <>Clicking a tile also shows what it is. From there, its button lists what can be done with it, and <b>Graph from here</b> starts a new picture at it.</>,
      ]}
      tips={[
        <>Shift-click a tile to select it without unfolding it.</>,
        <>An entity page has a button for each graph, <b>Lineage</b> and <b>Relations</b>; the tabs at the top switch between them here.</>,
        <>A name in monospace with a lock is a code: you are blind to a project that thing is in.</>,
        <>An antibody's other uses are not drawn: only what is linked to the start by what was done to it, made from it or made into it.</>,
      ]}
    />
  ),
  lineage: (
    <PageHelp
      intro="How one dataset, file, table or collection came to be and what was made from it. Files and data are tiles. The word on each line between them is the kind of derivation: what happened to the data on the way. Read it left to right: what something was made from is on its left, what was made from it on its right."
      steps={[
        <>The picture opens with what the object was made from and what was made from it, one step each way. Click a tile to unfold it: what it was made from and what was made from it join the picture, and you can keep clicking outwards from there. The picture grows around the tile you clicked.</>,
        <>Click an unfolded tile again to fold it: what it brought in is hidden again, unless another unfolded tile shows it too. <b>Fold all</b>, at the bottom left, goes back to the start.</>,
        <>Going back undoes the last unfold or fold. Open something from here and come back, and the picture is as you left it. A copied link to this page opens the same picture.</>,
        <><b>Measured</b> means measurements were taken from the data, <b>Labelled</b> that the values became labels or classes, <b>Processed</b> that they are the same quantity with new numbers, and <b>Same values</b> that the numbers are unchanged, as in a crop. <b>Derived</b> means nobody recorded what happened to the values.</>,
        <>The small text under that word is the function the task ran, and the app it belongs to. Click a line or its word for the details and the task itself.</>,
        <>Pick a grouping at the top left (by kind, function, app, role, task or person) to give each group of lines its own colour. Lines of one group that join the same objects run together as one, and the word counts them. Point at a group in the list to make everything else step back; click it to keep it that way.</>,
        <>To unfold or fold only one way, press <b>+</b> or <b>−</b> on the left edge of a tile (what it was made from) or on its right edge (what was made from it).</>,
        <>Hover a tile for the buttons in its corner that open its page in a new tab or to the side.</>,
        <>Clicking a tile also shows what it is. From there, its button lists what can be done with it, and <b>Lineage from here</b> makes it the centre of the picture.</>,
        <>Right-click a tile for the same menu as anywhere else in the app.</>,
        <>A tile marked <b>Judged</b> is a person&apos;s work: shapes someone drew, or data they corrected. Shapes drawn on an image hang below it as one tile per collection, and the line says how many. <b>Rests on judged</b> marks what was made from any of it, however far down.</>,
        <>Use <b>Origin</b> in the filter row to show only what was judged, made from judged, computed, or brought in.</>,
        <>Each tile lists its lenses under its name, the whole one first. A line leaves from the lens that step was computed from. Right-click a lens to run a task on just that lens.</>,
      ]}
      tips={[
        <>A step with only an app under its word was done without a task, for example an upload. A person beside the word means someone judged that step.</>,
        <>A shape hangs below an image only if it recorded what it was judged on; older shapes may not have.</>,
        <>A dashed line means the data came from there but cannot be placed through it, for example a table of measurements taken from an image.</>,
        <>The ring marks the object this page was opened for.</>,
        <>A <b>…</b> on a tile's edge means there are too many that way to draw, so some are left out.</>,
        <>A tile with many lenses lists the ones something was made from and a few more, and says how many it left out.</>,
      ]}
    />
  ),
  file: (
    <PageHelp
      intro="One uploaded file: its size and type, who made it and through which task, and everything that was converted out of it."
      steps={[
        <>Press <b>Download</b> to save the original file to your computer.</>,
        <>Use the folder button in the header (it shows the current folder, or <b>Unfiled</b>) to move the file.</>,
        <>Click an entry under <b>What it became</b> to open a dataset or table made from this file.</>,
        <>Open the <b>Info</b> tab of the sidebar for storage details (bucket, key, ids to copy) and the file’s history.</>,
      ]}
      tips={[
        <>No <b>What it became</b> section means nothing has been converted out of the file yet.</>,
      ]}
    />
  ),
  scenes: (
    <PageHelp
      intro="Scenes are composed views: one or more datasets placed in a shared space and drawn as layers, so you can look at several images at once in their true positions."
      steps={[
        <>Click a scene to open it in the viewer.</>,
        <>Right-click a scene and choose <b>Add Layer</b> to bring more data into it.</>,
        <>Right-click a scene and choose <b>Align Layers…</b> to line its layers up by hand.</>,
      ]}
      tips={[
        <>New scenes are made from data: right-click an array dataset, a lens or a coordinate system and choose <b>Visualize</b>.</>,
      ]}
    />
  ),
  scene: (
    <PageHelp
      intro="The viewer for one scene. Each layer draws one piece of data in the scene’s shared space; the sidebar controls how."
      steps={[
        <>Drag to move around, and press <b>F</b> to frame the whole scene.</>,
        <>Open the <b>Layers</b> tab of the sidebar to show or hide layers and change their contrast and channels.</>,
        <>Press <b>+ Add derived</b> under the layers: what the scene's data was made from, and what was computed from it (a mask, a projection, a measurement table, meshes), as a small lineage graph. Click one and pick how to show it: the way its axes suggest comes first, and the layer is added at once.</>,
        <>Unfold a mask’s card to see the objects in it, and click one to zoom to it. Or double-click an object in the picture and choose <b>Zoom to object</b>.</>,
        <>Hold <b>A</b> and draw to annotate; the shapes are listed in the <b>Annotations</b> tab.</>,
        <>Hold <b>P</b> to probe the value under the cursor, and click to pin a probe point; the sidebar switches to its <b>Inspect</b> tab, which shows the readings, compares the pinned points, and says how the data was recorded there. With nothing probed it says how every visible layer was recorded.</>,
        <>In 3D, hold <b>Q</b> to colour the volumes by their distance from the camera (warm is near, cool is far), shaded as relief so their shape shows, to tell structures that only overlap on screen from ones that really touch. Hold <b>Shift+Q</b> for the relief shading over the normal colours.</>,
        <>Press <b>S</b> to crop the scene to a box: click one corner, move to the opposite corner and click, scroll to set its depth, and click again. Only what is inside is loaded and shown; <b>Show all</b> brings the rest back.</>,
        <>Open the menu button at the right end of the page header and choose <b>Add Layer</b> to bring more data in, or <b>Align Layers…</b> to line layers up.</>,
        <>Open the <b>Animations</b> tab to build a camera tour: a sequence of stops the camera travels between.</>,
        <>Pick <b>Quad</b> in the view switch at the bottom right to see the XY, XZ and YZ slices beside the 3D view. Click in a slice to move the crosshair there: the other slices follow, and the 3D view shows where they cut. Zooming one slice zooms all three, and the button next to a panel’s name enlarges it.</>,
        <>To look at a stack from the side, open the view settings (the gear at the bottom right of the canvas) and pick another <b>Plane</b>, e.g. <b>XZ</b>; the Z slider then moves through the axis you now look down. Flat layers show <b>flat in this view</b> until you switch back, and camera tours only play in <b>XY</b>.</>,
      ]}
      tips={[
        <>Press <b>?</b> over the viewer for the full list of keyboard shortcuts.</>,
        <>In 2D, <b>Shift</b> + scroll moves through Z, and <b>Shift</b> + a number key shows or hides that channel.</>,
      ]}
    />
  ),
  coordinateRegistration: (
    <PageHelp
      intro="Line up two coordinate systems that nothing connects yet. One is held still, the other is moved onto it, and the registration is only created when you say so."
      steps={[
        <>Everything that lives in the moving coordinate system is drawn over the one held still. If the two start far apart, the moving one is brought onto the other once, as a starting point.</>,
        <>Under <b>Allow</b>, choose how freely it may move, then drag it in the viewer until it fits.</>,
        <>For a precise fit, click matching points on both sides under <b>Landmarks</b>.</>,
        <>Under <b>Creates</b>, choose whether the moving one is placed in the other, or both are placed in a new shared coordinate system.</>,
        <>Press <b>Create</b>. Leaving the page instead leaves nothing behind.</>,
      ]}
      tips={[
        <>Use the swap button to hold the other one still.</>,
        <>Undo with <b>⌘Z</b>, redo with <b>⇧⌘Z</b>. Switch to the <b>Layers</b> tab to adjust contrast on either side.</>,
      ]}
    />
  ),
  sceneRegistration: (
    <PageHelp
      intro="Line up the layers of a scene by hand. You move one layer until it sits correctly on a reference layer, then save the result as a registration."
      steps={[
        <>In the <b>Registration</b> tab of the sidebar, press <b>Align</b> next to the layer you want to move. It is drawn over the others while you move it.</>,
        <>Under <b>Allow</b>, choose how freely the layer may move, then drag it in the viewer until it fits.</>,
        <>For a precise fit, pick a reference layer as <b>Fixed</b> under <b>Landmarks</b>, then click matching points on both layers to add pairs.</>,
        <>Switch to the <b>Layers</b> tab at any time to adjust contrast so both layers are easy to compare.</>,
        <>Press <b>Save</b> to keep the alignment, or <b>Discard</b> to leave without changing anything.</>,
      ]}
      tips={[
        <>The registration belongs to the shared space, so every scene built over it moves too.</>,
        <>Undo with <b>⌘Z</b>, redo with <b>⇧⌘Z</b>. On heavy scenes set <b>Preview</b> to <b>On release</b>.</>,
        <>Click the scene’s name at the top left to go back to the viewer.</>,
      ]}
    />
  ),
  charts: (
    <PageHelp
      intro="Charts show how much. An axis chart lays data out along one axis, such as time or wavelength, and reads values off it: arrays as traces, table columns as series. A chart of values draws a table's rows at the values of their columns: a scatter of two columns, or the distribution of one."
      steps={[
        <>Click a chart to open it.</>,
        <>Press <b>New</b> to make an empty chart over a new axis or an existing space.</>,
        <>Right-click a coordinate system and choose <b>Create Chart</b> to draw everything already laid along its axis.</>,
      ]}
      tips={[
        <>A chart owns none of its data: deleting one leaves the arrays, tables and the space untouched.</>,
      ]}
    />
  ),
  chart: (
    <PageHelp
      intro="A chart shows how much. Along an axis, each layer reads one source: a trace reads an array, a series reads a table column, an annotation layer shows drawn marks. Of values, each layer draws a table's rows: points at two (or three) columns, or one column's histogram or box per group."
      steps={[
        <>Hover a point, a bar or a box to read its values; pause on a point to see the rest of its row.</>,
        <>Scroll to zoom at the cursor (shift: across only, alt: up only), drag to pan, shift-drag a box to zoom into it, double-click to fit.</>,
        <>Read <b>Laid out along</b> for the axis and its unit, and click the space below it to see what is registered into it.</>,
        <>Under <b>Layers</b>, click a source to open the data a layer reads.</>,
      ]}
      tips={[
        <>Where a layer sits along the axis comes from how its data is registered into the space, not from the chart.</>,
      ]}
    />
  ),
  grids: (
    <PageHelp
      intro="Grids show which: their rows and columns are members -- genes and cells, cells and channels, a plate's wells -- and each cell is coloured by a value."
      steps={[
        <>Click a grid to open it.</>,
        <>Press <b>Visualize</b> on a sparse dataset or a long-form table, or right-click a coordinate system of one or two member axes and choose <b>Show as Grid</b>.</>,
      ]}
      tips={[<>A grid owns none of its data: deleting one leaves the matrices, tables and the space untouched.</>]}
    />
  ),
  grid: (
    <PageHelp
      intro="A grid lays out the members of one or two axes as rows and columns, with no distance between them. A heatmap layer reads an array or a sparse matrix; a cells layer reads a table, coloured by one of its columns."
      steps={[
        <>Hover a cell to read its row, its column and its value.</>,
        <>Under <b>Layers</b>, pick a colour map and a range for each layer; left empty, the range is the data’s own.</>,
        <>Scroll to zoom, drag to pan, double-click to fit.</>,
      ]}
      tips={[<>Past 4096 members along a side, each texel shows the largest value of the members it covers.</>]}
    />
  ),
  lens: (
    <PageHelp
      intro="A lens is a selection of a container (an array dataset, a table, a sparse dataset, a mesh, a network or an annotation collection): the whole of it, or a part cut out of it. This page is the viewer for one lens, shows the scenes that draw it, and is where you hand it to a task."
      steps={[
        <>Press <b>Visualize</b> to draw this lens, if it is in no scene yet.</>,
        <>Pick a scene in the dropdown under the title, and press <b>Make default</b> to open this lens on it from now on.</>,
        <>Press <b>Run on lens</b> in the header to run a task on exactly this selection.</>,
        <>Press <b>+ Add derived</b> under the layers: what the scene's data was made from, and what was computed from it (a mask, a projection, a measurement table, meshes), as a small lineage graph. Click one and pick how to show it: the way its axes suggest comes first, and the layer is added at once.</>,
        <>Unfold a mask’s card to see the objects in it, and click one to zoom to it. Or double-click an object in the picture and choose <b>Zoom to object</b>.</>,
        <>Click the pencil next to the title to name the lens.</>,
        <>Open the <b>Lenses</b> tab to switch to another lens of the same container, or press <b>New lens</b> there to cut a new one.</>,
        <>Click the name above the title to go to the dataset or table the lens was cut from. Mesh, network and annotation collections have no page of their own.</>,
      ]}
      tips={[
        <>Drag the sliders at the right and bottom edge to move through Z and the other dimensions; the <b>Layers</b> tab changes contrast, channels and visibility.</>,
        <>Pick <b>Quad</b> in the view switch at the bottom right to see the XY, XZ and YZ slices beside the 3D view. Click in a slice to move the crosshair there: the other slices follow, and the 3D view shows where they cut. Zooming one slice zooms all three, and the button next to a panel’s name enlarges it.</>,
        <>To look at a stack from the side, open the view settings (the gear at the bottom right of the canvas) and pick another <b>Plane</b>, e.g. <b>XZ</b>; the Z slider then moves through the axis you now look down. Flat layers show <b>flat in this view</b> until you switch back, and camera tours only play in <b>XY</b>.</>,
        <>The <b>Info</b> tab shows the <b>Selection</b>, who created the lens and, for an array, what is <b>Derived from this lens</b>.</>,
        <>Only an array lens lists every scene that draws it; the other kinds list the scene they open on.</>,
      ]}
    />
  ),
};
