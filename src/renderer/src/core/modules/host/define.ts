import type { BlokComponentDefinition } from "@arkitektio/bsx/renderer/runtime/index";
import type { ComponentType } from "react";

import type { RoleRequirement } from "@/core/connection/roles";
import type { FileDownloader } from "@/core/modules/export/fileDownloaders";
import type { DisplayWidgetProps, ViewerWidgetProps } from "@/core/smart/display/registry";
import type { Action } from "@/core/smart/localactions/LocalActionProvider";
import type {
  ActionDecl,
  ModuleManifest,
  SectionPlacement,
  SurfaceDecl,
} from "@/core/modules/spec";
import type { AuthFlowHandler } from "@/core/authflow/types";
import type { IntentDecl } from "@/core/links/intents";
import type { OperationHandler } from "./operations";
import type { OptionSource } from "./options";
import type { ProfileSection } from "@/core/connection/profile/section";
import type { ProfileFeedSource } from "@/core/connection/profile/feed";
import type { TaskHook } from "@/core/modules/taskhooks/types";
import type { SmartContextSection, SmartMenuWrapperProps } from "@/core/smart/extensions/section";
import type { PassDownProps } from "@/core/smart/extensions/types";
import type { Object } from "@/core/types";

/**
 * A page of the module: a ⌘K palette row, and a tile in the module's popout
 * on the rail. The one list both read — there is no hand-written pane to drift
 * from it.
 */
export type NavLinkDecl = {
  label: string;
  route: string;
  /** Extra words that should find the page but need not be shown. */
  keywords?: string[];
  /** The popout's group heading ("Data", "Admin"); first appearance sets the order. */
  group?: string;
  /**
   * One short line under the label in the popout. A group whose links have
   * none renders them as compact chips instead of tiles.
   */
  description?: string;
  icon?: ComponentType<{ className?: string }>;
  /** The module's landing page: the popout's header links here instead of a tile. */
  home?: boolean;
  /**
   * Only offered (popout tile, palette row) to users with these roles. Hides
   * the link, not the route: guard the route itself with `RoleRoute`.
   */
  roles?: RoleRequirement;
};

/**
 * A trailing action on every entity hit in the ⌘K palette (alpaka's "Talk").
 * `requested` is a counter the row bumps on ⌥⏎, the keyboard's way to the
 * action (the row itself has focus); act once per bump, never on mount.
 */
export type PaletteHitActionProps = {
  identifier: string;
  id: string;
  label: string;
  /** What was typed in the palette. */
  prompt?: string;
  requested: number;
  onDone?: () => void;
};

/**
 * A contribution to ANOTHER model's page (spec: a `section` surface).
 * `slot` names one of the host-drawn sidebars every datum page has; without
 * one, `placement` says where the page puts it.
 */
export type PageSection = {
  /** `"<namespace>.<name>"` */
  id: string;
  /** The tab label / heading the host draws. */
  title: string;
  placement: SectionPlacement;
  /**
   * Host-owned places: the "knowledge" (claims), "comments" (the threads on
   * the object, kept by the service that owns it) and "chat" (conversations)
   * sidebars of every page, the "pagebar" (small buttons in
   * every model page's top bar, right after its breadcrumbs), and the two
   * places of the app's home page (both matched on `@lok/user`, the member):
   * "notifications" (what is waiting for them: compact rows under "Needs
   * you") and "home" (a titled block of the page: what is running, what is
   * new). A section with nothing to show renders nothing.
   */
  slot?: "knowledge" | "comments" | "chat" | "pagebar" | "home" | "notifications";
  /**
   * Where it stands among the sections of its place: lower first, module
   * order within a tie. Default 100.
   */
  priority?: number;
  /** Which pages: by identifier(s), and/or every datum. Empty = every model page. */
  match: { identifiers?: readonly string[]; datum?: boolean };
  /** Only for users with these roles in the organization (`core/connection/roles`). */
  roles?: RoleRequirement;
  /** `onChanged`: the section changed the object; the page should refetch. */
  Component: ComponentType<{ identifier: string; object: Object; onChanged?: () => unknown }>;
};

/**
 * The code half of a first-party module: everything its manifest refers to
 * by id, resolved in-app (module spec: `renderer: "builtin"`,
 * `perform: { kind: "builtin" }`).
 *
 * Keys the manifest can already describe (page, displays, dialogs, actions)
 * are turned into manifest entries by `defineModule`. The rest are marked
 * `EXTENSION`: first-party only today, each one a gap the spec has to close
 * before a remote module could do the same.
 */
export type ModuleBuiltins = {
  /** The module's routes, mounted under `/<namespace>/*`. */
  page: () => Promise<{ default: ComponentType }>;
  /** EXTENSION: its pages, for the palette and the rail popout (spec: could come from `surfaces` of kind page). */
  navLinks?: readonly NavLinkDecl[];
  /** `display` surfaces, by the identifier they render. */
  displays?: Record<string, ComponentType<DisplayWidgetProps>>;
  /** EXTENSION: interactive viewers, by the identifier they open (a scene, an image). */
  viewers?: Record<string, ComponentType<ViewerWidgetProps>>;
  /**
   * EXTENSION: blok components the module adds to the app's catalog (mikro's
   * `MikroScene` parts), so an app's blok can compose what the module renders.
   * Their definitions must import nothing heavy: the catalog is exported offline.
   */
  bloks?: readonly BlokComponentDefinition[];
  /** `dialog` surfaces, by dialog id. */
  dialogs?: Record<string, ComponentType<any>>;
  /** Local actions, by id; become `perform: { kind: "builtin" }` actions. */
  actions?: Record<string, Action<any>>;
  /** `section` surfaces: what this module adds to other models' pages. */
  pageSections?: readonly PageSection[];
  /** EXTENSION: wrappers around the smart menu and palette (rekuest's "Run on"). */
  menuWrappers?: readonly ComponentType<SmartMenuWrapperProps>[];
  /** EXTENSION: whole rows in the ⌘K palette for its query and context (alpaka's "Ask"). */
  paletteSources?: readonly ComponentType<PassDownProps>[];
  /** EXTENSION: a trailing action on every entity hit in the palette. */
  paletteHitActions?: readonly ComponentType<PaletteHitActionProps>[];
  /** EXTENSION: islands in the rail (live status), each behind the module's guard. */
  railIslands?: readonly ComponentType[];
  /**
   * EXTENSION: small glyphs beside the agent in the rail's footer, each behind the module's
   * guard: a state of the module's connection worth seeing everywhere (rekuest: live updates
   * reconnecting). One icon each, rendering null while there is nothing to say.
   */
  footerIndicators?: readonly ComponentType[];
  /**
   * EXTENSION: cards on Settings → Connection (`core/connection/statusPath`), each behind the
   * module's guard: the state of the module's live connection, and why it is down.
   */
  statusCards?: readonly ComponentType[];
  /** Named requests on its own service, by `"<namespace>.<name>"` (spec: `request`). */
  operations?: Record<string, OperationHandler>;
  /**
   * EXTENSION: its side of the external-login contract (`core/authflow`): how
   * a login a user started through this module is finished, read and dropped.
   * One per module; its namespace is the relay's callback path.
   */
  authFlow?: AuthFlowHandler;
  /**
   * EXTENSION: the intent links it answers (`/do/v1/repo.install?…`,
   * `core/links/intents.ts`): stable, versioned verbs for links that are
   * published (README badges) and must outlive its routes.
   */
  intents?: readonly IntentDecl[];
  /** EXTENSION: its models as options for pickers in other modules' UI. */
  optionSources?: readonly OptionSource[];
  /** EXTENSION: sections of the smart context menu. */
  sections?: readonly SmartContextSection<any>[];
  /** EXTENSION: sections of a member's profile page. */
  profileSections?: readonly ProfileSection[];
  /**
   * EXTENSION: what a member made in this module, for their profile's feed
   * (newest first across modules). The host guards each source.
   */
  profileFeed?: readonly ProfileFeedSource[];
  /** EXTENSION: always-mounted components, inside the module's guard (updaters, widget registrars). */
  background?: readonly ComponentType[];
  /** EXTENSION: the palette's entity search (spec: `search`, by operation). */
  search?: ComponentType<{ term: string; onDone?: () => void }>;
  /** EXTENSION: what runs when a task with one of these hooks finishes. */
  taskHooks?: readonly TaskHook[];
  /** EXTENSION: how its file models reach the disk, by identifier. */
  fileDownloaders?: Record<string, FileDownloader>;
};

export type ModuleDefinition<B extends ModuleBuiltins = ModuleBuiltins> = {
  manifest: ModuleManifest;
  /**
   * How the host reaches the module's service: its fakts requirement key
   * (`"omero_ark"`), or `"self"` for the session's own service (lok). The
   * host guards the module's builtins on it.
   */
  serviceKey: string;
  /**
   * The whole module only for users with these roles: its rail tile, palette
   * rows and routes (a deep link shows "not permitted"). Its other builtins
   * each gate on their own `roles`.
   */
  roles?: RoleRequirement;
  builtins: B;
};

const actionDecl = (id: string, action: Action<any>): ActionDecl => ({
  id,
  title: action.title,
  ...(action.icon?.displayName ? { icon: action.icon.displayName } : {}),
  conditions: [...action.conditions],
  perform: { kind: "builtin", handler: id },
});

/**
 * What the builtins contribute that the manifest can express, as manifest
 * entries. Makes a first-party module's manifest look like a remote one's —
 * the host reads the same shape either way.
 */
export const describeBuiltins = (manifest: ModuleManifest, builtins: ModuleBuiltins): ModuleManifest => {
  const own = (id: string) => `${manifest.namespace}.${id}`;
  const surfaces: SurfaceDecl[] = [
    { id: "page", kind: "page", render: { renderer: "builtin", component: own("page") } },
    ...Object.keys(builtins.displays ?? {}).map(
      (identifier): SurfaceDecl => ({
        id: `display:${identifier}`,
        kind: "display",
        match: { identifier },
        render: { renderer: "builtin", component: own(`display:${identifier}`) },
      }),
    ),
    ...(builtins.pageSections ?? []).flatMap((section): SurfaceDecl[] => {
      const identifiers: (string | undefined)[] = section.match.identifiers?.length
        ? [...section.match.identifiers]
        : [undefined];
      return identifiers.map(
        (identifier): SurfaceDecl => ({
          id: identifiers.length > 1 ? `section:${section.id}:${identifier}` : `section:${section.id}`,
          kind: "section",
          match: { ...(identifier ? { identifier } : {}), ...(section.match.datum ? { datum: true } : {}) },
          placement: section.placement,
          title: section.title,
          render: { renderer: "builtin", component: own(`section:${section.id}`) },
        }),
      );
    }),
    ...Object.keys(builtins.dialogs ?? {}).map(
      (id): SurfaceDecl => ({
        id: `dialog:${id}`,
        kind: "dialog",
        render: { renderer: "builtin", component: own(`dialog:${id}`) },
      }),
    ),
  ];
  return {
    ...manifest,
    actions: [
      ...(manifest.actions ?? []),
      ...Object.entries(builtins.actions ?? {}).map(([id, action]) => actionDecl(id, action)),
    ],
    surfaces: [...(manifest.surfaces ?? []), ...surfaces],
  };
};

/**
 * A first-party module: its manifest (data) and the builtins it refers to.
 * `const` keeps each builtin map's exact keys and component types, so the
 * host's merged registries stay typed (dialog props per id, ...).
 */
export const defineModule = <const B extends ModuleBuiltins>(definition: {
  manifest: ModuleManifest;
  serviceKey: string;
  roles?: RoleRequirement;
  builtins: B;
}): ModuleDefinition<B> => ({
  manifest: describeBuiltins(definition.manifest, definition.builtins),
  serviceKey: definition.serviceKey,
  ...(definition.roles !== undefined ? { roles: definition.roles } : {}),
  builtins: definition.builtins,
});
