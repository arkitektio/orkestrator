import { sameAlias } from "../alias/helpers";
import type { Alias, Instance } from "../fakts/faktsSchema";
import { IDLE, reduceLink, runtimeOf, type Link, type LinkEvent } from "./link";
import { probeService } from "./probe";
import { watchNetwork } from "./reachability";
import { createSupervisor, type Supervisor } from "./supervisor";
import { NO_MESH_GATE, watchMesh, type MeshGate } from "@/core/connection/mesh/meshGate";
import { meshStatusStore } from "@/core/connection/mesh/meshStatusStore";
import { viaMesh } from "./route";
import { requestMeshKey } from "@/core/connection/mesh/meshKey";
import {
  asksForMeshKey,
  demandMesh,
  hintedProfileMesh,
  joinMesh,
  meshAfterGrant,
  previousMeshForGrant,
  releaseMesh,
  releaseOtherMeshes,
} from "@/core/connection/mesh/profileMesh";
import { meshFirewallGate } from "@/core/connection/mesh/firewallNotice";
import { meshNeeded } from "@/core/connection/mesh/meshNeed";
import {
  connectionProgress,
  endServiceCheck,
  endSession,
  recordAttempt,
  sessionStep,
  startServiceCheck,
  startSession,
  waitForMesh,
} from "@/core/connection/progress/store";
import { flow } from "../fakts/flow";
import { grantHintForProfile } from "../fakts/grantHint";
import { Manifest } from "../fakts/manifestSchema";
import { allowSessionHosts } from "../fakts/trustedHosts";
import type { StoredArkitektSession } from "../session/record";
import {
  admitGrantedProfile,
  adoptPersistedBook,
  emptyProfileBook,
  getActiveProfile,
  loadStoredProfileBook,
  markProfileOk,
  markProfileStale,
  findProfileIdByChain,
  reidentifyProfile,
  sameIdentity,
  removeProfile as removeProfileFromBook,
  setActiveProfile,
  setLastEndpoint,
  updateProfileLabel,
  updateProfileMesh,
  updateProfileSession,
  writeStoredProfileBook,
  deriveProfileId,
  type ProfileMesh,
  type StoredProfile,
  type StoredProfileBook,
} from "../fakts/profileStorageSchema";
import { BOOTING, GRANTING, SETTLED, switching } from "../session/state";
import {
  AppContext,
  AppFunctions,
  ConnectedContext,
  EnhancedManifest,
  GetToken,
  ModuleRegistry,
  Service,
  ServiceBuilder,
  ServiceBuilderMap,
  ServiceRuntimeState,
} from "../types";
import { enhanceManifest, report } from "../utils";
import {
  isAbortLikeError,
  normalizeToken,
  RefreshTokenError,
  shouldRefreshToken,
  offerManifestOnRefresh,
} from "../runtime/auth";
import { onTransportPolicyChange, tlsRequired } from "../alias/transportPolicy";
import { disposeConnection, instantiateConnection, type ServiceMap } from "../runtime/connection";
import {
  describeRefreshFailure,
  refreshSession,
} from "../runtime/profileAuth";
import { rotateProfileSession } from "../runtime/sharedRefresh";
import { forgetMediaGrants } from "../runtime/sharedGrant";
import {
  aliasReportsFrom,
  buildConfigurationIssues,
  buildModuleStates,
  buildServiceStates,
  createModuleRegistryFromServices,
} from "../runtime/state";
import { createArkitektStateStore } from "../store";
import { TokenRotation } from "../runtime/tokenRotation";


// Bootstrap/token tracing is noisy and some of it sits on hot paths (e.g. the
// token check runs on every GraphQL request via the Apollo auth link). Keep the
// tracing available for debugging but silent by default so it never floods the
// console or pays serialization cost during normal use.
const DEBUG = false;
const dlog = (...args: unknown[]) => {
  if (DEBUG) console.log(...args);
};

type StoredSession = StoredArkitektSession | null;

/** The same instance, whether or not a refresh re-rendered it into a new object. */
const sameInstance = (a: Instance | undefined, b: Instance | undefined): boolean =>
  a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));
type StorageProvider = () => Promise<Storage>;

/**
 * The profile book, BEFORE the first paint.
 *
 * Everything else here is async — the storage seam, the manifest's IPC
 * round-trip, the token refresh — so without this the first render cannot know
 * whether this computer holds a login, and `AppShell` has no choice but to
 * paint the welcome screen (in its first-run variant, no less) for a frame on
 * every launch, including launches that auto-log straight in.
 *
 * `loadStoredProfileBook` is fully synchronous and never throws, so the only
 * question is WHICH storage. Only the default one can be read here:
 *
 * - A caller that supplied `storageProvider` may not be on `localStorage` at
 *   all, and reading it would bypass the seam its tests depend on.
 * - The load is not a pure read — it drops an unreadable book, which WRITES.
 *   Guessing wrong would mutate a store this provider was never handed.
 *
 * The seed is a snapshot, not the truth: the bootstrap effect composes it with
 * what is actually persisted a microtask later (`adoptPersistedBook`), which is
 * what corrects a profile another window removed in the meantime.
 */
/** How the connecting surfaces name a profile: its deployment and organisation. */
const sessionLabels = (profile: StoredProfile) => ({
  deployment: profile.session.fakts.self?.deployment_name || profile.label.endpointName || undefined,
  profileLabel: profile.label.organizationName || undefined,
  endpointUrl: profile.session.endpoint.base_url,
});

const seedProfileBook = (storageProvider?: StorageProvider): StoredProfileBook => {
  if (storageProvider) return emptyProfileBook();
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return emptyProfileBook();
  }
  try {
    return loadStoredProfileBook(localStorage);
  } catch {
    // Blocked site data, a locked profile directory: signed out is the safe read.
    return emptyProfileBook();
  }
};

/** A mutable cell, for what the closures below share and replace. */
const ref = <V,>(current: V): { current: V } => ({ current });

export type ConnectionControllerOptions<
  T extends ServiceBuilderMap = ServiceBuilderMap,
  S extends ServiceBuilder = ServiceBuilder,
> = {
  manifest: Manifest;
  serviceBuilderMap: T;
  selfServiceBuilder: S;
  moduleRegistry?: ModuleRegistry;
  storageProvider?: StorageProvider;
};

/**
 * The connection, outside React: the store, the profile book, the token
 * rotation, bringing a session up (launch, switch, grant), and each service's
 * check. `ArkitektProvider` creates one and hands its store and actions to the
 * tree; nothing here needs a component to be mounted, or re-rendered, to run.
 *
 * After the first check of a service it keeps watching: `supervisor.ts` says
 * when to check again (the network changed, the mesh came or went, a client
 * keeps failing, a service is down), and the checks it asks for are quiet.
 *
 * One per provider. `mount` / `boot` / `followBook` are the provider's three
 * effects; everything else is reached through `actions`.
 */
export const createConnectionController = <T extends ServiceBuilderMap, S extends ServiceBuilder>({
  manifest,
  serviceBuilderMap,
  selfServiceBuilder,
  moduleRegistry,
  storageProvider,
}: ConnectionControllerOptions<T, S>) => {
  const resolvedModuleRegistry = moduleRegistry || createModuleRegistryFromServices(serviceBuilderMap);
  // Kept undefined-able on the prop so `seedProfileBook` can tell "the caller
  // supplied a seam" from "we are on plain localStorage"; every async read goes
  // on using the resolved one exactly as before.
  const storageProviderRef = ref<StorageProvider>(storageProvider ?? (async () => localStorage));

  const controllerRef = ref<AbortController | null>(null);
  const validationRunIdsRef = ref<Record<string, number>>({});

  // The single refreshToken function passed to all service builders.
  // Behind an async lock so concurrent callers wait for the same refresh.
  const refreshTokenRef = ref<GetToken>(
    () => { throw new Error("Provider not initialized"); },
  );

  const store = (() => {
    const initialManifest: EnhancedManifest = { ...manifest, node_id: undefined };

    return createArkitektStateStore<T, S>({
      manifest: initialManifest,
      connection: undefined,
      autoLoginError: undefined,
      activity: BOOTING,
      configurationIssues: buildConfigurationIssues(serviceBuilderMap, resolvedModuleRegistry, null),
      serviceStates: buildServiceStates(serviceBuilderMap, null),
      moduleStates: buildModuleStates(
        resolvedModuleRegistry,
        buildServiceStates(serviceBuilderMap, null),
      ),
      storedSession: null,
      // Synchronous, so the very first render already knows whether this window
      // is about to auto-log in — see `seedProfileBook`.
      profileBook: seedProfileBook(storageProvider),
      sessionOnlyProfileId: null,
    });
  })();

  /**
   * The single writer of the profile book.
   *
   * Takes an updater rather than a value so concurrent writers compose off the
   * latest book instead of clobbering each other — a token refresh and a
   * `validateService` alias update routinely land within milliseconds. Note it
   * deliberately does NOT touch `storedSession`: that stays owned by
   * `hydrateConnection` (and the rotation), so the session and the live
   * connection are only ever swapped together.
   */
  const persistBook = async (
      update: (book: StoredProfileBook) => StoredProfileBook,
    ): Promise<StoredProfileBook> => {
      const storage = await storageProviderRef.current();
      // Compose off what is PERSISTED, not off this window's copy. Popouts
      // share the book, and another window may have rotated a token for a
      // profile that is parked here; writing our stale copy over it would
      // hand that profile a spent refresh token on its next launch. Which
      // profile is active stays a per-window notion.
      const persisted = loadStoredProfileBook(storage);
      const base = adoptPersistedBook(persisted, store.getState().profileBook);
      const next = update(base);
      // An update that changed nothing must not hand every book subscriber a
      // new object to re-render for.
      if (JSON.stringify(next) !== JSON.stringify(store.getState().profileBook)) {
        store.setState({ profileBook: next });
      }

      // "Stay signed in" unticked: the profile is live in memory but must not
      // be written back as the active one, or the next launch would auto-log
      // into it anyway. Everything else in the book — above all the rotated
      // refresh token — is written as usual, and whatever was persisted as
      // active (another window's choice, or nothing) is left alone.
      const { sessionOnlyProfileId } = store.getState();
      const toWrite =
        sessionOnlyProfileId && next.activeProfileId === sessionOnlyProfileId
          ? { ...next, activeProfileId: persisted.activeProfileId }
          : next;

      writeStoredProfileBook(toWrite, storage);
      return next;
    };

  /** The session for a profile as it is persisted right now. */
  const readPersistedSession = async (profileId: string): Promise<StoredArkitektSession | null> => {
      const storage = await storageProviderRef.current();
      return loadStoredProfileBook(storage).profiles[profileId]?.session ?? null;
    };

  /**
   * Put a rotated session under the live connection — but only if its chain
   * is still the live one; otherwise it belongs to a parked profile now and
   * has already been written to that profile's slot. Matched by chain
   * (`client_id`), not profile id, because a re-key can rename the live
   * profile while its refresh is in flight.
   */
  const adoptLiveSession = (clientId: string | undefined, nextSession: StoredArkitektSession) => {
      const live = store.getState().storedSession;
      if (!live || live.token.client_id !== clientId) return;
      const connection = store.getState().connection;
      store.setState({
        storedSession: nextSession,
        connection: connection
          ? {
              ...connection,
              token: nextSession.token,
              fakts: nextSession.fakts,
              serviceInstanceMap: nextSession.fakts.instances,
            }
          : connection,
      });
      // A refresh re-renders the fakts: a service whose addresses changed (a
      // hub that just joined the mesh, an alias added) is checked against the
      // new ones now, not at the next launch.
      const changed = Object.keys(serviceBuilderMap).filter(
        (key) => !sameInstance(live.fakts.instances[key], nextSession.fakts.instances[key]),
      );
      if (changed.length === 0) return;
      store.setState(recomputeRef.current());
      void superviseRef.current(changed);
    };

  // Wire up the locked refreshToken now that store exists
  {
    dlog("[arkitekt] Initializing refreshToken function");

    // The coalescing + forced-vs-raced rule lives in TokenRotation
    // (runtime/tokenRotation.ts); this callback is just the round-trip.
    const rotation = new TokenRotation(async () => {
      const session = store.getState().storedSession;

      if (!session) {
        console.error("[arkitekt] No stored session available to refresh");
        throw new Error("No stored session available");
      }

      const currentToken = normalizeToken(session.token);
      if (!currentToken.refresh_token) {
        console.error("[arkitekt] Token expired but no refresh_token available");
        throw new Error("No refresh token available – cannot refresh");
      }

      // The profile is found by its CHAIN at each step, inside the lock — not
      // captured up front. A switch can land while this refresh is in flight
      // (the rotated token belongs to the profile it was minted for, not to
      // whichever is active when it arrives), and a re-key can rename the
      // profile outright; the chain is the one thing neither changes.
      const chain = currentToken.client_id;
      const held = { refreshToken: currentToken.refresh_token, profileId: store.getState().profileBook.activeProfileId };
      const ownerId = (book: StoredProfileBook) =>
        findProfileIdByChain(book, chain, held) ??
        (chain ? undefined : book.activeProfileId ?? undefined);

      // Every refresh response re-renders the fakts envelope, so this is
      // also how instance/alias changes reach us without re-approval.
      // Under the cross-window lock: another window may have rotated this
      // very token, in which case its rotation is adopted instead of ours
      // being replayed (which would revoke the whole chain server-side).
      const { session: nextSession, refreshed } = await rotateProfileSession({
        profileId: session.endpoint.base_url,
        held: { ...session, token: currentToken },
        readPersisted: async () => {
          const storage = await storageProviderRef.current();
          const book = loadStoredProfileBook(storage);
          const id = ownerId(book);
          return id ? (book.profiles[id]?.session ?? null) : null;
        },
        // Not the login's controller: cancelling a grant must not abort a
        // refresh of the session that is live meanwhile.
        refresh: (s) => refreshSession(s),
        persist: async (s) => {
          // `updateProfileSession` drops the write if the profile is gone —
          // the user can remove a profile while its refresh is in flight.
          await persistBook((book) => {
            const id = ownerId(book);
            return id ? updateProfileSession(book, id, s) : book;
          });
        },
      });

      dlog(
        refreshed
          ? "[arkitekt] Token refresh succeeded"
          : "[arkitekt] Adopted a token rotated by another window",
      );

      if (chain) adoptLiveSession(chain, nextSession);
      else store.setState({ storedSession: nextSession });

      return nextSession.token;
    });

    refreshTokenRef.current = async (options = {}) => {
      const forceRefresh = Boolean(options.forceRefresh);

      const session = store.getState().storedSession;
      if (!session) {
        console.error("[arkitekt] getToken called but no stored session available");
        throw new Error("No stored session available");
      }

      // `forceRefresh` deliberately skips this: the caller is here because the
      // server rejected the token, so how fresh the clock says it is tells us
      // nothing. `isForcedInFlight` extends that to everyone else — while some
      // other client is replacing a rejected token, a "still fresh" cached
      // token is the rejected one, so join the rotation instead of handing it
      // out. Twelve Apollo clients share this token; they fail together.
      const currentToken = normalizeToken(session.token);
      if (!forceRefresh && !rotation.isForcedInFlight() && !shouldRefreshToken(currentToken)) {
        dlog("[arkitekt] Token still valid, returning current token");
        return currentToken;
      }

      dlog("[arkitekt] Refreshing token (forced:", forceRefresh, ")");
      return rotation.rotate({ forceRefresh });
    };
  }


  // ── helpers ──

  const deriveRuntimeState = (
      current: AppContext<T, S>,
      overrides: {
      storedSession?: StoredSession;
      connection?: ConnectedContext<T, S>;
      serviceStateOverrides?: Record<string, Partial<ServiceRuntimeState>>;
      /**
       * Drop the previous run's per-service health instead of carrying it
       * forward. `buildServiceStates` inherits `status`, `errors` and
       * `lastCheckedAt` from the states it is handed, which is right for a
       * re-check of the SAME session and wrong across a profile switch: a
       * perfectly healthy organization would otherwise inherit the previous
       * one's "invalid" badges and its stale error strings.
       */
      resetServiceStates?: boolean;
    } = {},
    ) => {
      const session = overrides.storedSession !== undefined ? overrides.storedSession : current.storedSession;
      const connection = overrides.connection !== undefined ? overrides.connection : current.connection;

      const serviceStates = buildServiceStates(
        serviceBuilderMap,
        session,
        connection?.serviceMap as ServiceMap | undefined,
        overrides.resetServiceStates ? undefined : current.serviceStates,
        overrides.serviceStateOverrides,
      );

      return {
        configurationIssues: buildConfigurationIssues(serviceBuilderMap, resolvedModuleRegistry, session),
        serviceStates,
        moduleStates: buildModuleStates(resolvedModuleRegistry, serviceStates),
      };
    };

  const recomputeRef = ref<() => Partial<AppContext<T, S>>>(() => ({}));
  const superviseRef = ref<(serviceKeys: string[]) => Promise<void>>(async () => {});
  const recompute = (overrides: {
      storedSession?: StoredSession;
      connection?: ConnectedContext<T, S>;
      serviceStateOverrides?: Record<string, Partial<ServiceRuntimeState>>;
      resetServiceStates?: boolean;
    } = {}) => deriveRuntimeState(store.getState(), overrides);

  /**
   * Each service's link (`controller/link.ts`), for the session that is live.
   * `runtimeOf` turns one into the service state the guards read.
   */
  const linksRef = ref<Record<string, Link>>({});
  /** Decides when a link is checked again (`supervisor.ts`); there while the window is mounted. */
  const supervisorRef = ref<Supervisor | undefined>(undefined);
  const dispatchLink = (serviceKey: string, event: LinkEvent): Link => {
    const next = reduceLink(linksRef.current[serviceKey] ?? IDLE, event);
    linksRef.current = { ...linksRef.current, [serviceKey]: next };
    supervisorRef.current?.linksChanged();
    return next;
  };

  const hydrateConnection = (
      session: StoredSession,
      manifestOverride?: EnhancedManifest,
      extras: Partial<AppContext<T, S>> = {},
      { resetServiceStates = false }: { resetServiceStates?: boolean } = {},
    ) => {
      dlog("[arkitekt] hydrateConnection called, session:", session ? "present" : "null");
      const activeManifest = manifestOverride ?? store.getState().manifest;
      // The previous connection is fully superseded here (connect / reconnect /
      // disconnect-with-null), so tear down its clients/sockets instead of orphaning them.
      const previousConnection = store.getState().connection;
      // A session going live brings up lok alone: no service is given a
      // client, or called ready, on an address that has not answered in THIS
      // session. Every configured one starts out being checked.
      const connection = session
        ? instantiateConnection(
            session,
            activeManifest,
            serviceBuilderMap,
            selfServiceBuilder,
            (options) => refreshTokenRef.current(options),
            { services: !resetServiceStates },
          )
        : undefined;
      let serviceStateOverrides: Record<string, Partial<ServiceRuntimeState>> | undefined;
      if (resetServiceStates) {
        const at = Date.now();
        const configured = session ? Object.keys(serviceBuilderMap).filter((key) => session.fakts.instances[key]) : [];
        linksRef.current = Object.fromEntries(configured.map((key) => [key, reduceLink(IDLE, { type: "check", at })]));
        serviceStateOverrides = Object.fromEntries(configured.map((key) => [key, runtimeOf(linksRef.current[key])]));
        supervisorRef.current?.linksChanged();
      }
      dlog("[arkitekt] hydrateConnection result, services:", connection ? Object.keys(connection.serviceMap) : "none");

      if (previousConnection) {
        disposeConnection(previousConnection);
      }

      store.setState({
        storedSession: session,
        connection,
        manifest: activeManifest,
        ...recompute({ storedSession: session, connection, resetServiceStates, serviceStateOverrides }),
        ...extras,
      });
    };

  const setBootstrapped = (extras: Partial<AppContext<T, S>> = {}) => {
      store.setState({
        activity: SETTLED,
        ...extras,
      });
    };

  const setBootstrapError = (message: string) => {
      // `profileBook` is deliberately untouched: failing to bring ONE profile up
      // is not a reason to forget the user's other logins, and the switcher
      // renders from the book alone, so they stay one click away.
      store.setState({
        storedSession: null,
        connection: undefined,
        activity: SETTLED,
        autoLoginError: message,
        ...recompute({ storedSession: null, connection: undefined, resetServiceStates: true }),
      });
    };

  /**
   * Bring-ups are numbered. A newer one (a switch, a grant, a launch) or a
   * cancel makes an older one's result stale, and a stale result is dropped
   * instead of hydrated — which is what makes a slow switch cancellable and
   * keeps two racing switches from both landing.
   */
  const bringUpGenerationRef = ref(0);
  /**
   * Cancels the alias probes of the session that is live. Replaced when a
   * new session goes live (`goLive`), not when a bring-up merely starts: a
   * switch keeps the current session — and its checks — until the next one
   * is proven.
   */
  const probeControllerRef = ref(new AbortController());
  const nextBringUp = () => ++bringUpGenerationRef.current;
  const isCurrentBringUp = (generation: number) => bringUpGenerationRef.current === generation;

  const resolveEnhancedManifest = async (): Promise<EnhancedManifest> => {
    const currentManifest = store.getState().manifest;
    if (currentManifest.node_id) {
      return currentManifest;
    }

    const enhancedManifest = await enhanceManifest(manifest);
    // From here on every refresh says what this app is now, so an update is
    // adopted by lok without a new approval (`runtime/auth.ts`).
    // Not without the node id where there should be one (the IPC failed): to
    // lok that would be another device.
    offerManifestOnRefresh(
      () => {
        const current = store.getState().manifest;
        return typeof window !== "undefined" && window.api && !current.node_id ? undefined : current;
      },
      // When lok wants a person to approve the new version: one click starts a
      // fresh grant for the live profile, which stays up until it lands. Only
      // for the live profile; a parked one is approved when it is signed in to.
      (tokenEndpoint) =>
        store.getState().storedSession?.endpoint.token_endpoint === tokenEndpoint
          ? () => void reconnect().catch(() => {})
          : undefined,
    );
    store.setState((state) => ({
      manifest: enhancedManifest,
      connection: state.connection
        ? { ...state.connection, manifest: enhancedManifest }
        : state.connection,
    }));

    return enhancedManifest;
  };

  /**
   * A stored profile's credential, proved and carried forward — the one way a
   * launch and a switch get a usable session. Under the cross-window lock; a
   * token that is still fresh is used as it is (nothing is sent), another
   * window's rotation is adopted rather than replayed, and the outcome is
   * persisted through `persist` BEFORE anything is swapped. The manifest's
   * IPC round trip runs alongside; nothing in the rotation needs it.
   */
  const reviveStoredProfile = async (
      profile: StoredProfile,
      persist: (book: StoredProfileBook, session: StoredArkitektSession) => StoredProfileBook,
    ): Promise<{ manifest: EnhancedManifest; session: StoredArkitektSession }> => {
      const [manifest, { session }] = await Promise.all([
        resolveEnhancedManifest(),
        rotateProfileSession({
          profileId: profile.id,
          held: profile.session,
          readPersisted: () => readPersistedSession(profile.id),
          refresh: (s) => refreshSession(s),
          persist: async (s) => {
            await persistBook((book) => persist(book, s));
          },
          reuseFresh: true,
        }),
      ]);
      return { manifest, session };
    };

  /**
   * The gate for the active profile's mesh — one per mesh, made when the
   * mesh is first DEMANDED (a check reached its mesh addresses), so its clock
   * starts with the claim rather than with the launch; replaced when the
   * profile (or its mesh switch) changes, and when it gave up and a check
   * asks again. When the node comes (back) up, it caches the mesh's MagicDNS
   * suffix on the profile and re-checks every service that failed meanwhile.
   */
  const meshGateRef = ref<MeshGate>(NO_MESH_GATE);
  const meshGateFor = (mesh: ProfileMesh | undefined): MeshGate => {
      const wanted = mesh?.enabled ? mesh : undefined;
      const current = meshGateRef.current;
      const outcome = current.outcome();
      // A gate that gave up is not reused: a retry waits for the node again.
      const spent = (outcome === "timeout" || outcome === "failed") && !current.isRunning();
      if (current.meshId === (wanted?.id ?? null) && !spent) return current;
      current.dispose();

      // The claim waits for Windows' firewall explainer; so does the clock.
      const gate = watchMesh(wanted, { clockStarts: meshFirewallGate(true) ?? Promise.resolve() });
      meshGateRef.current = gate;
      return gate;
    };
  /**
   * Check one service's alias and bring its runtime state in line. Resolves
   * to the alias change the book still needs, if any — the caller persists
   * all of them at once (`validateServices`), so a login is one alias write,
   * not one per service.
   *
   * A service that is up stays ready while it is re-checked, and keeps its
   * client when the alias it answers on has not changed: flipping it to
   * `checking` would unmount every guarded subtree, and rebuilding the client
   * would throw away its cache for nothing. One that has not answered in this
   * session has no client yet and reads `checking` until an address does.
   */
  type AliasChange = { profileId: string; serviceKey: string; alias: Alias };
  type CheckOptions = {
    /** Nobody asked for this check: a service that is down stays down, not "checking", while it runs. */
    quiet?: boolean;
  };
  const checkServiceRef = ref<(serviceKey: string, options?: CheckOptions) => Promise<AliasChange | undefined>>(
    async () => undefined,
  );
  const checkService = async (serviceKey: string, { quiet = false }: CheckOptions = {}): Promise<AliasChange | undefined> => {
      dlog("[arkitekt] checkService started:", serviceKey);
      const runId = (validationRunIdsRef.current[serviceKey] || 0) + 1;
      validationRunIdsRef.current[serviceKey] = runId;

      const state = store.getState();
      const session = state.storedSession;
      // Captured up front, like the token rotation: a switchProfile can land
      // mid-validation, and a resolved alias belongs to the profile whose
      // instance it was probed against.
      const profileId = state.profileBook.activeProfileId;
      const serviceState = state.serviceStates[serviceKey];
      const instance = session?.fakts.instances[serviceKey];

      if (!session || !serviceState || !instance) {
        dlog("[arkitekt] checkService skipped (missing data):", serviceKey);
        return undefined;
      }

      const controller = probeControllerRef.current;
      startServiceCheck(serviceKey, runId);
      // Up stays up while it is re-checked (and keeps its client); anything
      // else is being checked, with nothing mounted on it meanwhile.
      const checking = dispatchLink(serviceKey, { type: "check", at: Date.now(), quiet });
      store.setState((current) => ({
        ...deriveRuntimeState(current, { serviceStateOverrides: { [serviceKey]: runtimeOf(checking) } }),
      }));

      /** Still the newest check of this service, in the profile it started in. */
      const newest = (current: AppContext<T, S>) =>
        validationRunIdsRef.current[serviceKey] === runId && current.profileBook.activeProfileId === profileId;
      /** Our result, unless a newer check, profile or fakts has taken over. */
      const stillOurs = (current: AppContext<T, S>) =>
        newest(current) && sameInstance(current.storedSession?.fakts.instances[serviceKey], instance);
      /**
       * The instance itself changed under the check (a refresh brought other
       * addresses): this result is void, and nothing else would check the new
       * ones — the service used to be left "checking" for good. Check again.
       */
      let outdated = false;
      const drop = (current: AppContext<T, S>) => {
        outdated = newest(current) && !!current.storedSession?.fakts.instances[serviceKey];
        return current;
      };

      try {
        // A race (`controller/probe.ts`): the last alias first, then every
        // direct one at once, and the mesh asked for (`demandMesh`) as soon
        // as no direct one has answered. Which alias is behind the mesh is
        // `viaMesh`'s call (`controller/route.ts`), from what lok says of it.
        const profileMesh = profileId ? state.profileBook.profiles[profileId]?.mesh : undefined;
        const mesh = meshNeeded(session.fakts, profileMesh) ? profileMesh : undefined;
        const routed = (alias: Alias) => viaMesh(alias, mesh);
        await allowSessionHosts(session);
        const resolved = await probeService({
          instance,
          cached: session.aliasMap.aliasMap[serviceKey],
          timeout: serviceBuilderMap[serviceKey]?.timeout ?? 5000,
          controller,
          routed,
          // The user's "Require TLS": plain aliases are not candidates at all.
          requireTls: tlsRequired(),
          meshUp: () => {
            if (!mesh?.enabled) return Promise.resolve();
            demandMesh(mesh.id, serviceKey);
            const gate = meshGateFor(mesh);
            return gate.isRunning() ? Promise.resolve() : gate.ready.then(() => undefined);
          },
          onAttempt: ({ alias, route, state: attempt, ...rest }) =>
            recordAttempt(serviceKey, runId, {
              host: alias.host,
              route,
              state: attempt,
              failure: "failure" in rest ? rest.failure : undefined,
            }),
          onMeshWait: (waiting) => waitForMesh(serviceKey, runId, waiting),
        });

        let changed = false;
        let supersededService: Service | undefined;

        store.setState((current) => {
          if (!stillOurs(current) || !current.storedSession) return drop(current);
          const currentSession = current.storedSession;
          const liveService = current.connection?.serviceMap[serviceKey] as Service | undefined;
          const up = runtimeOf(dispatchLink(serviceKey, { type: "answered", alias: resolved, at: Date.now() }));

          // Same place as before and a client already talking to it: nothing
          // to rebuild, nothing to write — just say it is healthy.
          if (liveService && sameAlias(currentSession.aliasMap.aliasMap[serviceKey], resolved)) {
            return deriveRuntimeState(current, {
              serviceStateOverrides: {
                [serviceKey]: up,
              },
            });
          }

          changed = true;
          const nextSession: StoredArkitektSession = {
            ...currentSession,
            aliasMap: { aliasMap: { ...currentSession.aliasMap.aliasMap, [serviceKey]: resolved } },
          };

          // Rebuild only this service, keeping every other one (and
          // selfService) intact; the superseded client is disposed after the
          // commit below.
          const base =
            current.connection ??
            instantiateConnection(
              nextSession,
              current.manifest,
              serviceBuilderMap,
              selfServiceBuilder,
              (options) => refreshTokenRef.current(options),
              { services: false },
            );
          // The one place a service gets its client: on an address that just answered.
          const newService = serviceBuilderMap[serviceKey].builder({
            manifest: current.manifest,
            alias: resolved,
            fakts: nextSession.fakts,
            getToken: (options) => refreshTokenRef.current(options),
            onNetworkError: () => noteNetworkError(serviceKey),
          });
          supersededService = liveService;
          const nextConnection: ConnectedContext<T, S> = {
            ...base,
            serviceMap: {
              ...base.serviceMap,
              [serviceKey]: newService,
            } as ConnectedContext<T, S>["serviceMap"],
            aliasMap: {
              ...base.aliasMap,
              [serviceKey]: resolved,
            } as ConnectedContext<T, S>["aliasMap"],
          };

          return {
            storedSession: nextSession,
            connection: nextConnection,
            ...deriveRuntimeState(current, {
              storedSession: nextSession,
              connection: nextConnection,
              serviceStateOverrides: {
                [serviceKey]: {
                  ...up,
                  alias: resolved,
                  service: nextConnection.serviceMap[serviceKey] as Service | undefined,
                },
              },
            }),
          };
        });

        supersededService?.dispose?.();
        if (outdated) return checkServiceRef.current(serviceKey, { quiet });
        // Answered directly: this service no longer needs the mesh. One that
        // lives on the mesh keeps its demand, and so keeps the mesh up.
        if (mesh && !routed(resolved) && validationRunIdsRef.current[serviceKey] === runId) {
          releaseMesh(mesh.id, serviceKey);
        }
        // Done and healthy: nothing left to narrate. A failed check keeps its
        // attempts, so the page that says so can list what was tried.
        endServiceCheck(serviceKey, runId);
        dlog("[arkitekt] checkService succeeded:", serviceKey, "alias changed:", changed);
        return changed && profileId ? { profileId, serviceKey, alias: resolved } : undefined;
      } catch (error) {
        // Its session was replaced mid-walk: nothing to report, a newer check owns the service.
        if (controller.signal.aborted) return undefined;
        const message = error instanceof Error ? error.message : "Unable to validate service";
        console.error("[arkitekt] checkService failed:", serviceKey, message, error);

        let removedService: Service | undefined;

        store.setState((current) => {
          if (!stillOurs(current)) return drop(current);

          removedService = current.connection?.serviceMap[serviceKey] as Service | undefined;
          const down = runtimeOf(dispatchLink(serviceKey, { type: "unanswered", reason: message, at: Date.now() }));

          const patchedConn = current.connection
            ? {
                ...current.connection,
                serviceMap: Object.fromEntries(
                  Object.entries(current.connection.serviceMap).filter(([key]) => key !== serviceKey),
                ) as ConnectedContext<T, S>["serviceMap"],
              }
            : undefined;

          return {
            connection: patchedConn,
            ...deriveRuntimeState(current, {
              connection: patchedConn,
              serviceStateOverrides: {
                [serviceKey]: { ...down, service: undefined },
              },
            }),
          };
        });

        // Tear down the client/socket of the service we dropped from the map.
        removedService?.dispose?.();
        if (outdated) return checkServiceRef.current(serviceKey, { quiet });
        return undefined;
      }
    };
  checkServiceRef.current = checkService;

  /**
   * Check services in parallel, then write every alias that moved in ONE
   * book write. The alias map is patched onto whatever is PERSISTED rather
   * than our in-memory session: only the rotation paths may write a token,
   * or an alias fix landing after another window's refresh would put the
   * spent token back.
   */
  const validateServices = async (serviceKeys: string[], options?: CheckOptions) => {
      const changes = (await Promise.all(serviceKeys.map((key) => checkService(key, options)))).filter(
        (change): change is NonNullable<typeof change> => !!change,
      );
      if (changes.length === 0) return;

      await persistBook((book) =>
        changes.reduce((next, { profileId, serviceKey, alias }) => {
          const persisted = next.profiles[profileId]?.session;
          if (!persisted) return next;
          return updateProfileSession(next, profileId, {
            ...persisted,
            aliasMap: { aliasMap: { ...persisted.aliasMap.aliasMap, [serviceKey]: alias } },
          });
        }, book),
      );
    };

  const validateService = (serviceKey: string) => validateServices([serviceKey]);

  // ── supervision: checking again when there is a reason to ──

  const activeMesh = (): ProfileMesh | undefined => {
    const book = store.getState().profileBook;
    const mesh = book.activeProfileId ? book.profiles[book.activeProfileId]?.mesh : undefined;
    return mesh?.enabled ? mesh : undefined;
  };

  /** How long a service must have been down before lok is asked for fresh fakts on its account. */
  const FAKTS_STALE_AFTER_MS = 2 * 60_000;
  const FAKTS_REFRESH_EVERY_MS = 5 * 60_000;
  const lastFaktsRefreshRef = ref(0);

  /**
   * lok leaves a mesh address out of the fakts while it cannot resolve the
   * hub's node, and nothing brings it back before the next token refresh, up
   * to an hour later. So a service that stays down in a profile with a mesh,
   * with no mesh address to try, asks for fresh fakts — rarely. What they
   * change is checked through `adoptLiveSession`.
   */
  const refreshStaleFakts = async (serviceKeys: string[]) => {
    const mesh = activeMesh();
    const session = store.getState().storedSession;
    const now = Date.now();
    if (!mesh || !session || now - lastFaktsRefreshRef.current < FAKTS_REFRESH_EVERY_MS) return;
    const stuck = serviceKeys.some((key) => {
      const link = linksRef.current[key];
      const aliases = session.fakts.instances[key]?.aliases ?? [];
      return link?.phase === "down" && now - link.since >= FAKTS_STALE_AFTER_MS && !aliases.some((alias) => viaMesh(alias, mesh));
    });
    if (!stuck) return;
    lastFaktsRefreshRef.current = now;
    await refreshTokenRef.current({ forceRefresh: true }).catch((error) =>
      console.warn("[arkitekt] could not refresh the fakts of a service that stays down:", error),
    );
  };

  /** A check the supervisor asked for: quiet, and only of a session that is live. */
  const supervise = async (serviceKeys: string[]) => {
    if (!store.getState().storedSession) return;
    await refreshStaleFakts(serviceKeys);
    await validateServices(serviceKeys, { quiet: true });
  };
  superviseRef.current = supervise;
  recomputeRef.current = () => recompute();

  /** A service's client could not reach it: count it, and check the service once it keeps happening. */
  const noteNetworkError = (serviceKey: string) => {
    dispatchLink(serviceKey, { type: "network-error" });
    supervisorRef.current?.networkError(serviceKey);
  };

  /**
   * Follow the active profile's mesh node. When it comes up, its MagicDNS
   * suffix is cached on the profile (so its names are known before the node
   * runs next time) and whatever was down is checked again; when it stops,
   * whatever was reached through it is.
   */
  const watchActiveMesh = (supervisor: Supervisor): (() => void) => {
    const meshes = meshStatusStore();
    if (!meshes.available) return () => {};
    let seen: { id: string; running: boolean } | undefined;
    const look = () => {
      const payload = meshes.getSnapshot().payload;
      const mesh = activeMesh();
      if (!payload || !mesh) return;
      const status = payload.meshes.find((snapshot) => snapshot.config.id === mesh.id)?.status;
      const running = status?.state === "running" && !!status.proxyPort;
      const suffix = running ? status?.magicDnsSuffix : undefined;
      if (suffix && suffix !== mesh.magicDnsSuffix) {
        void persistBook((book) => {
          const owner = Object.values(book.profiles).find((profile) => profile.mesh?.id === mesh.id);
          return owner ? updateProfileMesh(book, owner.id, (m) => (m ? { ...m, magicDnsSuffix: suffix } : m)) : book;
        });
      }
      const before = seen?.id === mesh.id ? seen.running : false;
      seen = { id: mesh.id, running };
      if (before === running) return;
      if (running) supervisor.meshUp();
      else supervisor.meshDown();
    };
    const unsubscribe = meshes.subscribe(look);
    look();
    return unsubscribe;
  };

  /**
   * Make a session the live one: hydrate every client, settle, and start the
   * service checks — the tail every bring-up (launch, switch, grant) shares.
   * Resolves when the checks have run.
   */
  const goLive = (session: StoredArkitektSession, manifest: EnhancedManifest): Promise<void> => {
      // Another profile's mesh is not wanted by this session. Nothing asks
      // for this one's here: the coordination server (lok, the token
      // endpoint) is never on the mesh it coordinates, so only a service
      // check can need it.
      const book = store.getState().profileBook;
      const profileMesh = book.activeProfileId ? book.profiles[book.activeProfileId]?.mesh : undefined;
      const mesh = meshNeeded(session.fakts, profileMesh) ? profileMesh : undefined;
      releaseOtherMeshes(mesh?.id);
      if (meshGateRef.current.meshId && meshGateRef.current.meshId !== mesh?.id) {
        meshGateRef.current.dispose();
        meshGateRef.current = NO_MESH_GATE;
      }
      // The previous session's probes have nobody left to answer to.
      probeControllerRef.current.abort();
      probeControllerRef.current = new AbortController();

      hydrateConnection(
        session,
        manifest,
        { activity: SETTLED, autoLoginError: undefined },
        // A different login than whatever was live: nothing the previous one
        // learned about service health applies to it.
        { resetServiceStates: true },
      );
      return validateServices(Object.keys(serviceBuilderMap));
    };

  /** Nothing live: tear the connection down and settle. */
  const park = () => {
    hydrateConnection(
      null,
      store.getState().manifest,
      { activity: SETTLED, autoLoginError: undefined },
      { resetServiceStates: true },
    );
  };

  // ── actions ──

  /**
   * Tell the coordination server which aliases worked, from the checks that
   * just ran. Best-effort and never awaited by anything the user waits on.
   */
  const reportChecks = async (baseUrl: string) => {
      const state = store.getState();
      const reports = aliasReportsFrom(state.manifest.requirements, state.serviceStates);
      const { access_token } = await refreshTokenRef.current();
      const ok = await report(baseUrl, access_token, reports);
      return { ok, ...reports };
    };

  /**
   * A fresh grant, start to finish. The order is the point:
   *
   *  1. the grant — tokens, fakts, the mesh key and (from `self`) who it is for;
   *  2. the mesh is claimed AT ONCE, so a node behind it is joining while the
   *     rest runs, instead of after every alias has already timed out on it;
   *  3. ONE book write admits the profile under its final id;
   *  4. hydrate — lok is usable from here, the services follow as their
   *     checks land;
   *  5. the checks, then `/report/` from their results — neither awaited.
   *
   * Nothing live is touched before (4), so a failure (or a cancel, after
   * minutes in the browser) leaves the current connection exactly as it is —
   * including any token rotated meanwhile — says why in `autoLoginError`,
   * and rejects, so the caller can show it where the user clicked.
   */
  const connect : AppFunctions["connect"] = async ({ endpoint, controller, hint, onVerificationUri }) => {
      dlog("[arkitekt] connect called, endpoint:", endpoint);
      controllerRef.current = controller;
      // A fresh grant is always remembered: the user just approved this app in
      // a browser, so the profile it produces is the one to come back to.
      const generation = nextBringUp();
      store.setState({
        activity: GRANTING,
        autoLoginError: undefined,
        sessionOnlyProfileId: null,
      });
      // The caller may already have narrated finding the deployment.
      const labels = { deployment: endpoint.name, endpointUrl: endpoint.base_url };
      if (connectionProgress.getSnapshot().session?.kind === "granting") sessionStep("register", labels);
      else startSession("granting", "register", labels);

      try {
        const enhancedManifest = await resolveEnhancedManifest();
        // Recorded before the grant so a half-finished connect still leaves
        // `reconnect()` somewhere to point.
        await persistBook((book) => setLastEndpoint(book, endpoint));

        // Whether to ask for a mesh key at all: not for a profile whose mesh
        // the user switched off.
        const hintedMesh = hintedProfileMesh(store.getState().profileBook, endpoint, hint);

        const { fakts, token: grantToken, mesh: grantedMesh, identity } = await flow({
          endpoint,
          controller,
          manifest: enhancedManifest,
          hint,
          requestMeshKey: hintedMesh?.enabled !== false,
          onVerificationUri,
          onStep: (step) => sessionStep(step),
        });
        dlog("[arkitekt] connect: granted, services:", Object.keys(fakts.instances || {}));

        // The profile the grant names exactly knows its mesh best: its node
        // id is the one to re-authenticate, its switch and pins the user's.
        const finalId = identity
          ? deriveProfileId({
              baseUrl: endpoint.base_url,
              userId: identity.userId,
              organizationId: identity.orgId,
              hubId: identity.hubId,
            })
          : undefined;
        const previousMesh = previousMeshForGrant(store.getState().profileBook, finalId, hintedMesh);
        const mesh = meshAfterGrant(endpoint, grantedMesh, previousMesh, {
          asked: asksForMeshKey(endpoint, hintedMesh?.enabled !== false),
        });
        // The key is one-shot and goes straight to main, which keeps the node
        // up until it is in (its identity lands on disk) and parks it after
        // unless something claims it. A service check that needs the mesh
        // demands it meanwhile, which keeps it running past the park.
        if (mesh?.enabled && grantedMesh) {
          joinMesh(mesh, grantedMesh.authKey).catch((error) =>
            console.warn("[arkitekt] could not hand the mesh key to main:", error),
          );
        }

        // No aliases yet: the checks below resolve them, once, instead of a
        // probe here and a second one straight after hydrating.
        const nextSession: StoredArkitektSession = {
          endpoint,
          fakts,
          token: normalizeToken(grantToken),
          aliasMap: { aliasMap: {} },
        };
        await persistBook(
          (book) => admitGrantedProfile(book, nextSession, identity, mesh).book,
        );
        // The grant is admitted either way (the user approved it); only a
        // newer bring-up decides what is live.
        if (!isCurrentBringUp(generation)) return;

        sessionStep("open");
        goLive(nextSession, enhancedManifest)
          .then(() => reportChecks(endpoint.base_url))
          .catch((error) => console.warn("[arkitekt] could not report alias checks:", error));
      } catch (error) {
        console.error("[arkitekt] connect failed:", error);
        if (!isCurrentBringUp(generation)) return;
        store.setState({
          activity: SETTLED,
          // A cancel is the user's choice, not a failure: nothing to report
          // (and nothing for the welcome screen to open its help for).
          autoLoginError: isAbortLikeError(error)
            ? undefined
            : error instanceof Error
              ? error.message
              : "Connection failed",
        });
        // The caller started this grant and shows its own failure; the shared
        // `autoLoginError` is for the surfaces that did not.
        throw error;
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    };

  /**
   * Sign out of the CURRENT profile, keeping it in the book.
   *
   * This used to wipe the credentials outright. Now that the app can hold
   * several logins, "sign out" means "stop acting as this one" — the profile
   * stays one click away in the switcher, and `forgetAllProfiles` is the
   * destructive door, worded as such.
   */
  const disconnect : AppFunctions["disconnect"] = async () => {
    dlog("[arkitekt] disconnect called (parking active profile)");
    controllerRef.current = null;
    await persistBook((book) => setActiveProfile(book, null));
    park();
  };

  const reconnect : AppFunctions["reconnect"] = async () => {
    dlog("[arkitekt] reconnect called");
    const state = store.getState();
    const endpoint = state.storedSession?.endpoint || state.profileBook.lastEndpoint;
    if (!endpoint) {
      console.error("[arkitekt] reconnect failed: no endpoint found");
      throw new Error("No endpoint found in local storage");
    }
    // Reconnecting is by definition a re-approval of the profile we are on, so
    // the configure page can be told which account and hub to preselect.
    const active = getActiveProfile(state.profileBook);
    await connect({
      endpoint,
      controller: new AbortController(),
      hint: active ? grantHintForProfile(active) : undefined,
    });
  };

  /**
   * Make an already-approved profile the live one.
   *
   * The ordering here is load-bearing, in two places:
   *
   *  1. The parked credential is PROVEN before anything is torn down. A parked
   *     refresh token can have expired, been revoked, or already been rotated
   *     away, and the deployment can simply be unreachable — tearing the live
   *     connection down first would leave the user with a dead app and a browser
   *     round-trip to get back. So the current profile keeps running (only the
   *     switcher row spins) until the new token is in hand.
   *  2. The rotated refresh token is PERSISTED before the connection is swapped.
   *     Refresh tokens rotate on every use, so if the hydrate threw after a
   *     successful refresh and we had not written, the parked profile would have
   *     just lost its only refresh token and be permanently dead.
   */
  const switchProfile : AppFunctions["switchProfile"] = async (profileId, options) => {
      const state = store.getState();
      const remember = options?.remember ?? true;

      if (state.activity.kind === "switching") {
        dlog("[arkitekt] switchProfile ignored, a switch is already running");
        return;
      }
      if (state.profileBook.activeProfileId === profileId && state.connection) {
        return;
      }

      const profile = state.profileBook.profiles[profileId];
      if (!profile) {
        throw new Error(`Unknown profile ${profileId}`);
      }

      dlog("[arkitekt] switchProfile:", profileId, { remember });
      // Set BEFORE the first persist: `persistBook` reads this to decide what
      // to leave out of the write, and the rotation below writes.
      const generation = nextBringUp();
      startSession("switching", "refresh", sessionLabels(profile));
      store.setState({
        activity: switching(profileId),
        autoLoginError: undefined,
        sessionOnlyProfileId: remember ? null : profileId,
      });

      try {
        // (2) — the rotation is persisted (inside `rotateProfileSession`,
        // under the cross-window lock) before the swap can throw.
        const { manifest, session: nextSession } = await reviveStoredProfile(profile, (book, s) =>
          updateProfileSession(markProfileOk(book, profileId), profileId, s),
        );

        // Cancelled or overtaken — or the profile was removed while its
        // refresh was in flight. The rotation is persisted regardless; only
        // a switch that is still wanted makes the profile the active one.
        if (!isCurrentBringUp(generation)) return;
        if (!store.getState().profileBook.profiles[profileId]) {
          store.setState({ activity: SETTLED, sessionOnlyProfileId: null });
          return;
        }
        await persistBook((book) => setActiveProfile(book, profileId));
        if (!isCurrentBringUp(generation)) {
          // Cancelled during that very write: put back what is still live.
          const previousId = state.profileBook.activeProfileId;
          await persistBook((book) =>
            book.activeProfileId === profileId ? setActiveProfile(book, previousId) : book,
          );
          return;
        }

        sessionStep("open");
        void goLive(nextSession, manifest);
      } catch (error) {
        const { kind, message } = describeRefreshFailure(error, profile);
        console.error("[arkitekt] switchProfile failed:", kind, error);

        // Only an answer from the token endpoint marks a profile stale. A
        // network blip says nothing about the credential, and marking on one
        // would greet a user coming back from a tunnel with a list of
        // organizations all claiming to be signed out.
        if (kind === "expired") {
          await persistBook((book) => markProfileStale(book, profileId, message));
        }

        // The switch never happened, so nothing is signed in for this run only.
        if (isCurrentBringUp(generation)) {
          store.setState({
            activity: SETTLED,
            autoLoginError: message,
            sessionOnlyProfileId: null,
          });
        }
        throw error;
      }
    };

  const signOutProfile : AppFunctions["signOutProfile"] = async (profileId) => {
      dlog("[arkitekt] signOutProfile:", profileId);
      const wasActive = store.getState().profileBook.activeProfileId === profileId;

      // `stale` is exactly this state — "the credential here will not get you
      // in, ask for a grant" — so signing out reuses it rather than inventing
      // a second way for a row to mean the same thing.
      await persistBook((book) => {
        const marked = markProfileStale(book, profileId, "Signed out on this computer");
        return wasActive ? setActiveProfile(marked, null) : marked;
      });
      forgetMediaGrants(profileId);

      if (wasActive) park();
    };

  const removeProfile : AppFunctions["removeProfile"] = async (profileId) => {
      dlog("[arkitekt] removeProfile:", profileId);
      const wasActive = store.getState().profileBook.activeProfileId === profileId;

      // Local only: the fakts discovery document has no `revocation_endpoint`,
      // so the refresh token stays valid server-side until it expires.
      const book = await persistBook((current) => removeProfileFromBook(current, profileId));
      forgetMediaGrants(profileId);

      if (wasActive) park();

      return void book;
    };

  const forgetAllProfiles : AppFunctions["forgetAllProfiles"] = async () => {
    dlog("[arkitekt] forgetAllProfiles called");
    controllerRef.current = null;
    // Keep the last endpoint: forgetting the logins should not also forget
    // which deployment this machine talks to.
    const lastEndpoint = store.getState().profileBook.lastEndpoint;
    await persistBook(() => setLastEndpoint(emptyProfileBook(), lastEndpoint));
    forgetMediaGrants();
    park();
  };

  /**
   * Attach lok's answer to a profile.
   *
   * Generic on purpose: `lib/arkitekt` is a deployment-agnostic fakts client and
   * must not import lok's generated GraphQL, so the caller
   * (`ProfileIdentitySync`) lives in the app layer and hands the identity down.
   * When the derived id differs from the current one — the normal case, since a
   * grant starts provisional — the entry is re-keyed, which is also what
   * collapses a re-approved organization onto the row it already had.
   */
  const setProfileIdentity : AppFunctions["setProfileIdentity"] = (profileId, patch) => {
      void persistBook((book) => {
        const profile = book.profiles[profileId];
        if (!profile) {
          return book;
        }

        const identity = patch.identity ?? profile.identity;
        const nextId = deriveProfileId(identity);

        if (nextId !== profileId) {
          return reidentifyProfile(book, profileId, identity, patch.label);
        }
        // Same key, different identity: the row's identity drifted from its
        // id (a stale answer written before `answerFitsProfile` existed).
        // The id is what the row is, so the identity follows it again.
        if (patch.identity && !sameIdentity(profile.identity, patch.identity)) {
          return reidentifyProfile(book, profileId, identity, patch.label);
        }

        if (!patch.label) return book;
        // lok answers the same thing on every launch; only a real change is
        // worth a write (and a `storage` event in every other window). The
        // `refreshedAt` stamp alone is not one.
        const { refreshedAt: _stamp, ...incoming } = patch.label;
        const { refreshedAt: _held, ...held } = profile.label;
        // Arrays (roles, scope) arrive as fresh instances on every answer.
        const same = (a: unknown, b: unknown) =>
          Array.isArray(a) && Array.isArray(b)
            ? a.length === b.length && a.every((item, index) => item === b[index])
            : a === b;
        const unchanged = Object.entries(incoming).every(([key, value]) =>
          same((held as Record<string, unknown>)[key], value),
        );
        return unchanged ? book : updateProfileLabel(book, profileId, patch.label);
      });
    };

  const setProfileMesh : AppFunctions["setProfileMesh"] = async (profileId, update) => {
      await persistBook((book) => updateProfileMesh(book, profileId, update));
    };

  const renewMeshKey : AppFunctions["renewMeshKey"] = async (profileId) => {
      const { storedSession: session, profileBook } = store.getState();
      const mesh = profileBook.profiles[profileId]?.mesh;
      if (!session || profileBook.activeProfileId !== profileId || !mesh?.enabled) {
        return { kind: "failed", error: "This window is not live in that profile, or its mesh is off" };
      }
      let accessToken: string;
      try {
        accessToken = (await refreshTokenRef.current()).access_token;
      } catch (error) {
        return { kind: "failed", error: error instanceof Error ? error.message : String(error) };
      }
      const outcome = await requestMeshKey(session.endpoint.base_url, accessToken);
      if (outcome.kind === "key") {
        await joinMesh(mesh, outcome.mesh.authKey);
        if (mesh.keyMissingAt) {
          await persistBook((book) =>
            updateProfileMesh(book, profileId, (current) => {
              if (!current) return current;
              const { keyMissingAt: _cleared, ...rest } = current;
              return rest;
            }),
          );
        }
      } else if (outcome.kind === "not-enrolled") {
        await persistBook((book) =>
          updateProfileMesh(book, profileId, (current) => (current ? { ...current, keyMissingAt: Date.now() } : current)),
        );
      }
      return outcome;
    };

  const cancelConnection : AppFunctions["cancelConnection"] = () => {
    dlog("[arkitekt] cancelConnection called");
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
    // Whatever is in flight — a grant or a switch — is overtaken by this.
    nextBringUp();
    store.setState({ activity: SETTLED, autoLoginError: undefined });
  };

  const retryService : AppFunctions["retryService"] = async (serviceKey) => {
      await validateService(serviceKey);
    };

  const retryModule : AppFunctions["retryModule"] = async (moduleKey) => {
      const def = resolvedModuleRegistry[moduleKey];
      if (!def) return;
      // Single requirement per module
      const primaryKey = def.requirement.serviceKey;
      if (primaryKey) await validateService(primaryKey);
    };

  const clearServiceCache : AppFunctions["clearServiceCache"] = async (serviceKey) => {
      const svc = store.getState().connection?.serviceMap[serviceKey] as Service | undefined;
      if (svc?.clearCache) await svc.clearCache();
    };

  const clearAllServiceCaches : AppFunctions["clearAllServiceCaches"] = async () => {
    const services = Object.values(store.getState().connection?.serviceMap || {}) as Service[];
    for (const svc of services) {
      if (svc.clearCache) await svc.clearCache();
    }
  };

  // Re-check the connected services (which also heals the live connection)
  // and report what they found — the same path a fresh grant takes.
  const reportStatus : AppFunctions["reportStatus"] = async () => {
    const conn = store.getState().connection;
    if (!conn) return null;
    await validateServices(Object.keys(serviceBuilderMap));
    return reportChecks(conn.endpoint.base_url);
  };

  const actions: AppFunctions = {
      connect,
      disconnect,
      reconnect,
      cancelConnection,
      retryService,
      retryModule,
      clearServiceCache,
      clearAllServiceCaches,
      reportStatus,
      switchProfile,
      signOutProfile,
      removeProfile,
      forgetAllProfiles,
      setProfileIdentity,
      setProfileMesh,
      renewMeshKey,
  };


  // ── the provider's effects ──

  /**
   * The window is up: narrate bring-ups to their end, and on the way out
   * cancel what is in flight. Returns the cleanup.
   */
  const mount = (): (() => void) => {
    // A StrictMode re-mount comes back after the cleanup below ran.
    if (probeControllerRef.current.signal.aborted) probeControllerRef.current = new AbortController();
    // A bring-up's narration ends however it ends — live, failed or cancelled:
    // every one of those settles the activity.
    const unsubscribe = store.subscribe((next, previous) => {
      if (next.activity.kind === "settled" && previous.activity.kind !== "settled") endSession();
    });
    const supervisor = createSupervisor({
      links: () => linksRef.current,
      check: (serviceKeys) => void supervise(serviceKeys),
      onMesh: (serviceKey) => {
        const link = linksRef.current[serviceKey];
        return link?.phase === "up" && viaMesh(link.alias, activeMesh());
      },
    });
    supervisorRef.current = supervisor;
    supervisor.linksChanged();
    const stopNetwork = watchNetwork(() => supervisor.networkChanged());
    const stopMesh = watchActiveMesh(supervisor);
    // "Require TLS" switched: which aliases are candidates changed, so every
    // service is checked again (and moves to another alias, or goes down).
    const stopPolicy = onTransportPolicyChange(() => {
      if (store.getState().connection) void validateServices(Object.keys(serviceBuilderMap));
    });
    return () => {
      unsubscribe();
      stopPolicy();
      stopNetwork();
      stopMesh();
      supervisor.dispose();
      if (supervisorRef.current === supervisor) supervisorRef.current = undefined;
      // Cancel first: disposing the gate releases every check waiting on it.
      probeControllerRef.current.abort();
      meshGateRef.current.dispose();
    };
  };

  /** Load the profile book, bring the active profile up, check its services. */
  const boot = async (): Promise<void> => {
    try {
      const storage = await storageProviderRef.current();
      // Validates profiles one at a time so a single corrupt entry cannot
      // sign the user out of the rest. Never throws.
      // COMPOSED with the seeded book, not written over it: the seed is this
      // window's snapshot from a microtask ago, and `adoptPersistedBook` keeps
      // its choice of active profile only while that profile still exists in
      // what is actually persisted. That is exactly the case where another
      // window removed the profile we optimistically opened into — we fall
      // through to "nothing active" and the welcome screen, rather than
      // resurrecting a login that is gone.
      const persisted = loadStoredProfileBook(storage);
      store.setState((state) => ({
        profileBook: adoptPersistedBook(persisted, state.profileBook),
      }));
      const book = store.getState().profileBook;

      const active = getActiveProfile(book);

      dlog("[arkitekt]: Bootstrapping with profile:", active?.id ?? "none");

      if (!active) {
        dlog("[arkitekt] Bootstrap: nothing active, marking bootstrapped");
        setBootstrapped({ manifest: await resolveEnhancedManifest() });
        return;
      }

      // The same path a switch takes — prove the credential, persist the
      // rotation, then hydrate — so there is one implementation of "bring a
      // profile up" rather than two that drift. A token that is still fresh
      // is used as it is (nothing is sent), and a popout starting next to
      // the main window adopts the main window's rotation rather than
      // spending the same refresh token a second time. The manifest's IPC
      // round trip runs alongside; nothing in the rotation needs it.
      const generation = nextBringUp();
      startSession("booting", "refresh", sessionLabels(active));
      const { manifest: enhancedManifest, session: nextSession } = await reviveStoredProfile(
        active,
        (current, s) => updateProfileSession(markProfileOk(current, active.id), active.id, s),
      );
      // A grant or a switch the user started meanwhile wins.
      if (!isCurrentBringUp(generation)) return;

      sessionStep("open");
      void goLive(nextSession, enhancedManifest);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Auto-login failed";

      console.error(
        "[arkitekt] Bootstrap error:",
        error,
        // The OAuth2 `error` member is what tells a dead refresh chain
        // (`invalid_grant`) apart from a misconfigured client.
        error instanceof RefreshTokenError ? { status: error.status, code: error.code } : "",
      );

      // Mark the profile stale only if the server actually refused its
      // credential, so an offline start does not present every login as
      // signed out. `setBootstrapError` leaves the book itself alone.
      const activeId = store.getState().profileBook.activeProfileId;
      const activeProfile = activeId
        ? store.getState().profileBook.profiles[activeId]
        : null;
      if (activeProfile) {
        const { kind, message: described } = describeRefreshFailure(error, activeProfile);
        if (kind === "expired") {
          await persistBook((book) => markProfileStale(book, activeProfile.id, described));
        }
      }

      setBootstrapError(message);
    }
  };

  /**
   * Another window wrote the book. When it rotated the token of the profile
   * live here, our in-memory copy became a spent credential; adopt theirs so
   * nothing here ever replays it.
   */
  const followBook = async (): Promise<void> => {
    const storage = await storageProviderRef.current();
    const persisted = loadStoredProfileBook(storage);
    const merged = adoptPersistedBook(persisted, store.getState().profileBook);
    store.setState({ profileBook: merged });

    const activeId = merged.activeProfileId;
    const live = store.getState().storedSession;
    const theirs = activeId ? merged.profiles[activeId]?.session : undefined;
    if (
      activeId &&
      live &&
      theirs &&
      theirs.token.refresh_token &&
      theirs.token.refresh_token !== live.token.refresh_token
    ) {
      dlog("[arkitekt] Adopting a session rotated by another window");
      adoptLiveSession(live.token.client_id, { ...live, token: theirs.token, fakts: theirs.fakts });
    }
  };

  return {
    store,
    actions,
    mount,
    boot,
    followBook,
    /** The provider's storage seam can change between renders. */
    setStorageProvider: (provider: StorageProvider | undefined) => {
      storageProviderRef.current = provider ?? (async () => localStorage);
    },
  };
};
