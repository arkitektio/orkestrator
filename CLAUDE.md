# Orkestrator — Engineering Conventions

Conventions for working in this codebase. Read before adding UI that touches a
backend, opens a dialog, or adds an action to a model.

## 1. Wrap module-specific functionality in Guards

Anything specific to one backend module — above all **GraphQL queries/mutations
against a particular service** (mikro, rekuest, kraph, kabinet, alpaka,
omeroark, lok, …) — must be wrapped in that module's guard. Each module owns
its binding in `<module>/api/funcs.tsx` (or `hooks.tsx`):
`MikroGuard = serviceGuard("mikro")`, `useMikro = () => useServiceClient("mikro")`,
built on the connection facade `@/core/connection/arkitekt/host`
(`serviceGuard`, `useServiceClient`, `useSelfClient` for lok, the session
service). There is no central `Guard.X` map.

`buildGuard` (`src/renderer/src/core/connection/arkitekt/index.tsx`) renders
`children` only when the service state is `"ready"`; otherwise it renders the
relevant fallback prop (`fallback` for every non-ready state, or
`unavailable` / `unconfigured` / `configuring` / `challenging`, default
`null`). Common form: `<RekuestGuard unavailable={<></>}>…</RekuestGuard>`.

**Why:** the Apollo client for a service only exists when that service is
configured and available. Deployments may omit modules, so a component that
calls `useGet…Query` without its backend will throw. Module UI must degrade
gracefully.

**How:** the guard must wrap the component from the **outside**. React hooks (the
query) fire on mount, so guarding the JSX *inside* the component is too late —
the query already ran. Put `<XGuard>` around the component so it never mounts
until the service is ready.

`fallback` is the prop to reach for. `unavailable` only fires for a service
key the app does not know at all; a service missing from the deployment is
`unconfigured`, so an `unavailable=`-only guard shows nothing when it matters.

Examples in-tree:
- A module's pages are guarded by the host too: `ModuleRoute`
  (`core/modules/ModuleRoute.tsx`) wraps every module root in chunk → role →
  service, from the definition's `roles` and `serviceKey`. A module root
  (`<Module>Module.tsx`) is layout + routes and carries no service guard.
- Builtins the host mounts for a module (displays, palette search,
  background components) are wrapped in that module's guard by the
  host (`moduleGuard` in `core/modules/registries.tsx`, keyed by the
  definition's `serviceKey`); a module does not guard its own builtins.
- `core/smart/extensions/SectionHost.tsx` wraps each menu section's query
  in the section's `Guard` (declared on its descriptor, see §4).
- Each dialog is wrapped in its own module's guard plus the guard of every
  service that dialog declares with `needsServices(["rekuest"], Dialog)`
  (`core/modules/host/dialogNeeds.tsx`, read by `guardedDialog` in
  `core/modules/registries.tsx`); while one is not ready the dialog says which
  service is missing. Declare it per dialog, not per module: kabinet needs
  rekuest to install a release, not to add a repo. A declared service must
  also be in `manifest.requires.services`, or registration refuses the module.

## 2. The dialog system

Dialogs are a central **id registry**, not ad-hoc `<Dialog>` instances.

- **Factory:** `createDialogProvider(registry)` in
  `src/renderer/src/core/dialogs/DialogProvider.tsx` → returns
  `{ DialogProvider, useDialog, registry }`.
- **Registry:** `src/renderer/src/core/dialogs/registry.tsx` derives the
  registry from every module's `<module>/dialogRegistry.ts` (a map of string id →
  component, e.g. `createentity: CreateEntityForm`), passed in as the
  module's `dialogs` builtin. It is type-safe: `openDialog`'s props are
  inferred per id from the component: core declares an empty
  `interface DialogRegistry` (`core/modules/types.ts`) and the app augments
  it by declaration merging (`app/modules/dialogTypes.ts`).
- **Use:**
  ```ts
  const { openDialog, openSheet, closeDialog } = useDialog();
  openDialog("createshortcut", { id: action.id }, { size?: "small"|"medium"|"large", className? });
  ```
  `openSheet(id, props, { side, size })` shows the same component in a side
  `Sheet`. `closeDialog()` dismisses.
- **Rendering:** the provider renders the matched component inside one shared
  `DialogContent` / `SheetContent`; the registry has already wrapped it in its
  module's guard (and those of the services it declares with `needsServices`).
  The component receives its props directly and calls `closeDialog()` itself
  (e.g. after a successful mutation).
- **Size fits the content.** With no `size` a dialog is `w-fit` between a floor
  and a cap (like `medium`: 24rem–44rem, never wider than the page); `small` /
  `medium` name the cap. While open it only grows, so a tab switch never makes
  it jump. `large` / `full` are FIXED widths, for what has no natural width (a
  canvas, a flow, an editor, a chat): `fit-content` would collapse it to the
  floor. Declare that once on the dialog, `prefersSize("large", Dialog)` in
  `dialogRegistry.ts`, not at each `openDialog`. A `className` width at the call
  site is a last resort. Sheets take the same names (`SHEET_SIZES`).
- **Anatomy** (`core/ui/dialog.tsx`): `DialogHeader` (`DialogTitle`, required,
  `app/modules/dialogAnatomy.test.ts` checks it; + `DialogDescription`),
  `DialogBody` (the part that scrolls), `DialogFooter` (buttons). The content is
  a flex column capped at 90% of the page: header and footer stay put, the body
  scrolls; never add your own `max-h-[50vh] overflow-y-auto` list. A `<form>`
  around body + footer is a `DialogForm` (it carries the column on); a wrapper
  div between the content and the body needs `flex min-h-0 flex-1 flex-col`.
  Without a `DialogBody` the whole dialog scrolls, as before. A failed submit
  shows above the first `DialogFooter`'s buttons (§8).

**To add a dialog:** build the component (own props, `closeDialog` on success)
as `DialogHeader` → `DialogForm`/`DialogBody` → `DialogFooter`, add it to its
module's `<module>/dialogRegistry.ts` (with `prefersSize` if it has no natural
width), then open it by id from anywhere with `useDialog()`.

## 3. Local actions are the primary way to add model-specific actions

Model-specific actions (open a dialog, navigate, run a mutation) should be
**local actions** — not one-off buttons hand-placed in a card.

- **Definition:** an `Action`
  (`src/renderer/src/core/smart/localactions/LocalActionProvider.tsx`) has `title`,
  `description`, `icon?`, `logo?` (action logo BSX, `<Blok kind="action" context="logo">`, via `actionLogoSource`,
  drawn in the icon's place in menu rows), `pinned?`, `conditions` (readonly), optional
  `collections`, and `execute(params)`. `conditions` decide when it applies, e.g.
  `{ type: "identifier", identifier: "@kraph/graph" }`, `{ type: "nopartner" }`,
  `{ type: "pidentifier", identifier: "@kraph/entitycategory" }` (partner /
  drag-drop), `{ type: "identifiers", identifiers: [...] }`.
- **execute params:** `{ state, dialog, navigate, services, confirm, onProgress,
  abortSignal, modifiers, location }`. `state.left` / `state.right` are the
  selected / partner `Structure[]`. Open a dialog with
  `dialog.openDialog("createX", {...})`.
- **Registration:** each module's action map (`<module>/actions.ts`,
  e.g. `MIKRO_ACTIONS`) is its `actions` builtin in `<module>/module.tsx`;
  `core/smart/localactions/registry.tsx` merges every module's with the host's own via
  `createLocalActionProvider(...)`. Example: `kraph/actions.tsx`
  `NewEntityAction` → `dialog.openDialog("createentity", { category: graph })`.

**Why it must be a local action:** both surfaces consume the same
`useMatchingActionEntries`, so one registered action with the right `conditions`
automatically appears in **both**:
1. the **menu** — `SmartContext` → the `local.actions` section
   (`core/smart/extensions/local/sections.tsx`), shown on right-click /
   in the floating partner panel.
2. the **button** — `ObjectButton` renders `SmartContext` in a popover.

When adding a model-specific action, register it as a local action with the
correct `conditions` and confirm it shows up from **both** the context menu and
the `ObjectButton`. A bespoke button (like the "Create shortcut" button on the
action page) is fine as an extra convenience, but the canonical path is the
local action. Module-specific `execute` bodies still follow convention #1.

## 4. The smart context menu is a section registry

The right-click menu / `ObjectButton` popover (`SmartContext` in
`core/smart/extensions/context.tsx`) renders **section descriptors**, not
a hardcoded list. A `SmartContextSection` (`extensions/section.ts`) has `id`
(`"<module>.<name>"`), `priority`, `tier` (`instant` = synchronous, painted in
the open frame; `remote` = mounts one frame later), `Guard`, `applies(props)`,
`useItems(ctx)` → `{ items, status }`, `itemKey`, `searchParts?`, `Row`.

- Each module exports its descriptors from `<module>/smart/sections.tsx` and
  passes them as its `sections` builtin; `core/smart/smartcontext.tsx` merges them
  with the host's local-actions section.
- `SectionHost` owns the guard, heading, empty rule, error line, stale-row
  narrowing and the status report; a section is just a query + a row.
- Remote `useItems` go through the module's own demand/variable builders
  (rekuest: `rekuest/smart/demands.ts` + `queries.ts`) and `useStableData`
  (keep rows while a search refetch runs). A section warms its cache by
  declaring `prefetch(target)` → `{ service, name, query, variables }[]`,
  built with the SAME builders, or the warmed entry is never hit; the host
  prefetcher (`extensions/prefetch.ts`) owns TTL, dedupe and the client.
- Pins are the host's: `SectionHost` tells every row its pin through
  `RowPinContext` and moves pinned rows into the "Pinned" group at the start
  of the menu; `CommandActionRow` draws the toggle, so a row built on it
  needs nothing. The host keeps pins per profile in localStorage
  (`extensions/pins.ts`); a section with its own pin store answers through
  `usePins` (local actions). A pin never decides whether a row exists.
- Callers narrow the menu with `sections={{ only | exclude | palette }}`,
  never with a new `disableX` prop.
- The look is a **skin**, the layout is **parts**. `SmartContext` is one
  composition of `useSmartMenu(props)` + `SmartMenu.Root / Body / Header /
  Search / Progress / List / Pinned / Sections / Empty`
  (`extensions/menu.tsx`) drawn with `LIST_SKIN`; a view with a look of its
  own composes the parts it wants and passes a skin (`extensions/skin.tsx`:
  `Row`, `Group`, list/pinned classes; `TILE_SKIN` is the scene card's).
  So every row is a `CommandActionRow` (never a raw `CommandItem`) and says
  its run state as `running` / `failure` / `flash`, not as classes — a
  custom skin's row renders through `SmartRowItem` to keep Enter, the arrow
  keys and right-click. A section opts into the ⌘K palette with
  `palette: true` (the palette renders them through `PaletteSections`).
- Per-row Radix roots are out: machinery that must wrap the whole menu
  (rekuest's single "Run on" picker, outside `<Command>`) is a module
  `menuWrappers` builtin, rendered by `SmartMenuWrappers`. Shortcut keys go
  through `bindShortcutKey`. `core/smart` and `core/command/Menu` import no
  module code.

## 5. Module boundaries

The source root holds only the entry files (`main.tsx`, `App.tsx`,
`index.css`), `app/`, `core/` and one folder per module.

- **`app/` is the composition root:** `App`, `AppProvider`, `AppShell`,
  `AppRoutes`, the concrete Arkitekt instance (`app/Arkitekt.tsx`), module
  install (`app/modules/`), the rail/navigation, shell pages and the settings
  pages. Nothing else imports it.
- **`core/` is what the app composes**, one package per concern:
  `connection` (arkitekt, mesh, profile, graphql, livekit, doctor UI),
  `modules` (host, spec, registries, export, taskhooks, download), `smart`
  (smart objects, menu sections, local actions, displays, `structure.ts`),
  `ports` (engine, widgets), `command` (palette), `tabs` (+ sharing), `dnd`
  (+ selection), `dialogs`, `ui` (shadcn + generic primitives), `forms`,
  `layout` (page layouts, fallbacks, routes, `PageSections`), `graphlayout`
  (where React Flow nodes go: layered, force and radial layouts on d3-force,
  warm-started from what is on screen; there is no ELK), `data` (zarr,
  parquet, sparse, arrays, s3, scene, color, `plot`: the one-axis plot engine
  under elektro's experiment timeline and mikro's chart), `datalayer`, `settings` (store,
  theme), `debug`, `dashboard`, `updates`, `agent`, `blok`, `voice`, `util`,
  plus the shared `core/types.tsx` / `core/linkers.tsx` / `core/constants.tsx`.
  Core never imports `app/` (the boundary test enforces it); what core needs
  from the app is inverted (module host, declaration merging, the installed
  connection store). Do not re-create `lib/`, `components/`, `providers/`
  or `hooks/` grab-bags: put new code in the package it belongs to, and code
  only one module uses in that module.

Every module (a backend service: mikro, kraph, rekuest, …) is one folder
named after its identifier namespace (`@kraph/*` lives in `kraph/`, routes
under `/kraph`). Its public face is these files; the host imports nothing
else from it:

- `manifest.ts` — **data only** (module spec v1, `core/modules/spec`):
  namespace, fakts service, label, and its models (identifier, name, route,
  datum). The single source for a model's route and name.
- `linkers.tsx` — its smart objects, built from the manifest's models
  (`smartOf(manifest, "@kraph/graph")`). The root `@/core/linkers` is a barrel.
- `service.ts` — its client binding (fakts requirement key + Apollo builder).
- `module.tsx` — its **builtins**: `defineModule({ manifest, serviceKey, builtins })`
  with `page`, `navLinks` (palette rows + the rail popout), `displays`,
  `dialogs`, `actions`, `pageSections`, `sections`, `menuWrappers`, `profileSections`,
  `background`, `railIslands`, `search`, `paletteSources`,
  `paletteHitActions`, `optionSources`, `operations`, `taskHooks`,
  `fileDownloaders`, `authFlow` (see `core/modules/host/define.ts`).
- `dialogRegistry.ts` — its dialogs, read type-only by the app to type
  `openDialog`.

The app lists the modules (`app/modules/`): `index.ts` (manifests +
services, data only — `app/Arkitekt.tsx` reads it) and `install.tsx`
(registers every first-party `module.tsx` with the module host, imported once
by `AppProvider`). Core derives every registry from the module host
(`core/modules/registries.tsx`, a leaf over `core/modules/host/host.ts`).
Rules:

- **Modules register.** `registerModule(definition)` validates the manifest,
  refuses a taken namespace or a builtin id another module claims, and
  returns `unregister`. First-party modules go through `registerModules`,
  which throws on refusal. A module can arrive or leave at runtime.
- **Registries are derived, never built at import.** A file a module
  component imports for a hook (`core/dialogs/registry`, `core/smart/localactions/registry`, …) must
  never import module code or read a registry while being evaluated. Use
  `derived` / `derivedRecord` (`core/modules/host/lazy.ts`): built on use,
  rebuilt when the host's version moves. A component that LISTS modules
  (routes, palette, page sections) calls `useModuleHostVersion()` so it
  re-renders when one arrives. `app/modules/modules.test.tsx` checks every
  entry order.
- **Only Structures cross.** `Structure = { identifier, id, descriptors?,
  label? }`, compared by value (`core/smart/structure.ts`). A module never imports
  another module's components or GraphQL; `moduleBoundaries.allowlist.ts`
  records the edges that do cross, with their reasons (no test enforces it
  since mikro builds on rekuest's bloks). Cross-module UI goes through host
  slots:
  - **Displays:** `<StructureDisplay identifier="@lok/user" id={sub}
    variant="inline" | "avatar" | "chip" | "card" />` renders another
    module's object; the owner registers it in `displays`.
  - **Page sections:** a module adds to another model's page with a
    `pageSections` builtin (`placement: sidebar | main | actions`, matched by
    identifier or `datum`), or a host slot (`knowledge`, `comments`, `chat`, `pagebar`,
    `home`, `notifications`). The page names the place with
    `<PageSections placement=… identifier object />`; the host-drawn Knowledge
    and Chat sidebars are the `knowledge` / `chat` slots (`<SlotSections>`);
    `comments` is a "Comments" tab on any model page a module fills it for:
    comments are stored ON each service (arkitekt-service's `commentsFor`,
    `createComment`, …), so the owning module binds its own queries to
    `core/comments`' `CommentThread` (bodies are Plate values, `core/comments/body.ts`),
    and `pagebar` is every model page's top bar (`ModelPageLayout`: small
    buttons right after the breadcrumbs, `PageLayout`'s `besideTitle`).
    The app's home page (`app/pages/HomePage.tsx`) is made of two slots on
    `@lok/user`: `notifications` (rows under "Needs you", each reporting its
    count with `useReportNotificationCount`) and `home` (a titled
    `HomeSection`, ordered by `priority`); a module puts nothing on home any
    other way, and a section with nothing to show renders null.
    A page passes only what the section needs (`{ id, clientId }`), not its
    whole fragment.
    When the caller holds a foreign key instead of the model's id, say which
    (`by="clientId"`, `by="nodeId"`); `fallback` shows when nothing can
    display it.
  - **Pickers** over another module's models use
    `useStructureOptions("@lok/user")` / `useStructureOptionList(…)`
    (`core/modules/hooks/useStructureOptions`); the owner answers through an
    `optionSources` builtin with its own client.
  - **Asking another module to do something** that returns data (create a
    room, …) is a named operation: its `operations` builtin
    (`"alpaka.startRoom"`), called with `useOperation(name)`.
  - **Logging in at an external provider** (a bank, a mailbox: OAuth consent
    or a device code the backend started) is the host's flow, `core/authflow`
    (contract: `core/authflow/AUTH_FLOWS.md`). The module keeps its own start
    mutation and declares an `authFlow` builtin (complete / read / cancel on
    its own client); its dialog renders `<AuthFlow flow="bank" open=… />` (or
    `useAuthFlow` + `AuthFlowPanel` inline). The redirect comes back at the
    host's unguarded `/auth/callback/:namespace`; a module adds no callback
    page, no paste field, no countdown.
  - **Links into the app** (`orkestrator://…`, and the https forms that are
    copied) are the host's: `core/links/LINKS.md`. An object is linked by its
    Structure (a smartlink, landing on `/smart/*`), so a module adds no link
    code; `smart`, `auth` and `open` are reserved namespaces.
  - **The signed-in user** is the host's: `useSelf()` (`core/connection/useSelf`),
    never a lok `me` query.
  - A module that genuinely builds on another service declares it
    (`manifest.requires.services`, e.g. fluss and kabinet on rekuest); that
    edge is then "kept" in the allowlist, never silently tolerated.
- `core/smart` reads the menu registries through
  `core/smart/hostRegistries.ts` (provided by `core/smart/smartcontext.tsx`).

## 6. Role gates

UI that only some users should see (by their roles in the active
organization, lok `mycontext.roles`) is **declared**, never checked by hand.
`core/connection/roles.tsx` owns it: `RoleRequirement` (`"admin"`, a list =
any of, `{ allOf }` / `{ anyOf }`), `useRoles()` / `useHasRoles(req)`,
`<RoleGuard require fallback pending>`, and the session-only developer
"view as" override (Settings → Developer, shown as a rail island).

- **Declare `roles` on the builtin** and the host filters it:
  `defineModule({ roles })` (rail tile, routes → "not permitted", palette
  pages, rail islands), `NavLinkDecl.roles`, `PageSection.roles`,
  `Action.roles` (not a `Condition`: conditions are about the selection),
  `SmartContextSection.roles`, `SettingsSection.roles`, and
  `needsRoles("admin", Dialog)` in `dialogRegistry.ts` (composes with
  `needsServices`).
- A module's own sub-route: `<RoleRoute roles="admin">` from
  `core/layout/fallbacks/NotPermitted`. Give its nav link the same `roles`.
- Like service guards, `RoleGuard` wraps a component **from the outside**, so
  its queries never run for someone who may not see it.
- **`admin` passes every requirement** (`ADMIN_ROLE`); gate admin-only UI
  with `roles: ADMIN_ROLE`. The "view as" override can drop it to preview.
- Roles are cached on the profile label (warm boot gates without lok) and
  unknown roles meet no requirement (gated UI stays hidden until known).
- **Cosmetic only.** The backend enforces permissions; a hidden page must
  never be the only protection.

## 7. Fallback pages

Every screen shown INSTEAD of a page has one look: `StatusPage`
(`core/layout/fallbacks/StatusPage.tsx`: icon tile, eyebrow, headline,
actions, "What you can try", "Details" with copy and a technical block, the
code as a faint numeral behind). It knows no router or store; the pages next
to it gather the context (`useStatusContext`, the buttons in
`statusActions.tsx`).

| Case | Page |
|---|---|
| no route matches | `NotFound` (404) |
| role missing | `NotPermitted` (403), via `RoleRoute` / `ModuleRoute` |
| the server refused or hid the object | `AccessDenied` (403) |
| service not installed / connecting / unreachable | `ServiceUnavailable`, via `ModuleRoute` |
| a page query failed | `QueryError` picks by `classifyError` (denied, signed out, network, unknown) |
| a render threw | `UnexpectedError`, via `BackNavigationErrorCatcher` |

- **The host owns the cascade.** Shell (`AppShell`: profile, session) →
  `ModuleRoute` (chunk, role, service) → the page's query. Do not add a
  session guard, a service guard or a `Suspense` to a module root or a page.
- **Page queries go through the route builders** (`asDetailQueryRoute`,
  `asParamlessRoute`, kraph's graph routes), which share one ladder
  (`core/layout/routes/queryState.tsx`). A page that runs its own query
  returns `<QueryError error={error} onRetry={() => refetch()} />`, never a
  bare `error.message`, and never a loader that ignores `error`.
- A fallback for a PART of a page is `<StatusPage variant="compact">`, or
  nothing (sections with nothing to show render null).
- Like role gates, these are cosmetic: "denied" is read off the server's
  answer, it does not decide anything.

## 8. Feedback: toasts and errors

There is one toast surface: the toast island (`core/notify`), in the rail
of a signed-in window, lower-left on the welcome screen, under the quick
bar's palette. No sonner, no other toaster. `import { toast } from
"@/core/notify"`.

- **The caller owns its errors.** The module `useMutation` wrappers set no
  `onError`, so a failed mutation REJECTS and nothing is shown for it. Every
  call site handles it: in a dialog through `useDialogSubmit`, elsewhere
  `.catch(reportErrorAs("Couldn't move the folder"))` or a try/catch with
  `reportError(e, title)`. In a local action's `execute`, just let it throw —
  the local-action island reports it. (An uncaught ApolloError still reaches
  the island through `UnhandledErrorNet`, with a console warning: that is a
  bug net, not a pattern.)
- **Errors read as sentences.** `describeError` (`core/notify`) turns any
  error into one human sentence plus the raw text; `reportError` shows the
  sentence with a "Copy details" action. Never put `e.message`,
  `String(e)` or codes/paths into a toast or a label.
- **A dialog shows its own failure.** Every registry dialog/sheet is in a
  `DialogErrorScope` (`core/dialogs/DialogError.tsx`). Submit with
  `useDialogSubmit(fn, { errorTitle, successMessage?, close? })` (or
  `useGraphQLDialog` for one mutation): on a throw the dialog stays open with
  the reason above its `DialogFooter`'s buttons (at its foot when it has no
  footer); render `<DialogError />` to place it elsewhere.
  Never `closeDialog()` in a `finally`. Port-form validation reports the
  same way (`useReportValidation`). Inline errors outside dialogs use
  `ErrorNote` (`core/ui/error-note.tsx`).
- **Success toasts only for what the user cannot see**: sent, invited,
  queued, exported, or a toast carrying Undo. Not when the dialog navigates
  to the result, the result appears in place, or a toggle/inline edit shows
  it. Never a generic "Success".
- **Copy confirms on the button**: `CopyButton` / `useCopyToClipboard`
  (`core/ui/copy-button.tsx`) flip to a check. A toast only where no button
  remains (a menu item, a local action).
- **Bug reports draw on a record** (`core/diagnostics`). Each window keeps
  its last errors, failed requests, console warnings and steps in bounded,
  redacted rings (`recorder.ts`); nothing leaves until the user files a
  report. `reportError`, a dialog's error scope, `QueryError` and the Apollo
  link feed it, so reporting through the paths above is what puts a failure
  into a report. Ask for the report dialog with `useReport({ error? })`
  (`core/debug/use-report`) or `requestReport` where no hook fits; never
  call `window.api.reportIssue` yourself. The dialog previews every part
  with a tick box, sends through the `lok.fileBugReport` operation (lok ties
  it to the calling client and its release; admins read it under
  `/lok/bugreports` and on the app, release and client pages), and falls
  back to a saved file or a GitHub issue when lok cannot be reached.
- No toasts in loops (one summary), for routine state ("Loading…",
  "Connected"), for developer invariants (`console.error` + throw), or for
  background effects (console).
