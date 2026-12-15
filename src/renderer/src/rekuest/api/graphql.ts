import { AssignWidgetKind } from '@arkitektio/bsx/ports/rekuest';
import { DescriptorOperator } from '@arkitektio/bsx/ports/rekuest';
import { EffectKind } from '@arkitektio/bsx/ports/rekuest';
import { OptionKey } from '@arkitektio/bsx/ports/rekuest';
import { PortKind } from '@arkitektio/bsx/ports/rekuest';
import { ReturnWidgetKind } from '@arkitektio/bsx/ports/rekuest';
import { gql } from '@/core/connection/graphql/lazyGql';
import * as Apollo from '@apollo/client';
import * as ApolloReactHooks from '@/rekuest/api/hooks';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
const defaultOptions = {} as const;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  /** The `ActionHash` scalar is the sha256 identity hash of an action definition (key, version, ports, ...) */
  ActionHash: { input: any; output: any; }
  /** The `AnyDefault` scalar is any JSON value used as a port default or a choice value; the server checks it against the port's kind */
  AnyDefault: { input: any; output: any; }
  /** The `Arg` scalar type represents a an Argument in a Action assignment */
  Arg: { input: any; output: any; }
  /** The `Args` scalar type represents a Dictionary of arguments */
  Args: { input: any; output: any; }
  /** A number of bytes. 64-bit, unlike Int: serialized as a JSON number, and accepted as a number or a numeric string. */
  ByteCount: { input: number; output: number; }
  /** Date with time (isoformat) */
  DateTime: { input: any; output: any; }
  /** A stored vector, as `<model id>:<comma-separated floats>` -- e.g. `potion-base-8M:0.0123,-0.0456,...`. The model id is part of the value because vectors from different models are not comparable. Null when the row has no vector (it carries no text, or the model could not be loaded when it was saved). */
  Embedding: { input: any; output: any; }
  /** The `Identifier` scalar is a structure identifier of the form `@package/key` (e.g. `@mikro/image`) that types STRUCTURE, MEMORY_STRUCTURE and INTERFACE ports */
  Identifier: { input: any; output: any; }
  /** The `JSON` scalar type represents JSON values as specified by [ECMA-404](https://ecma-international.org/wp-content/uploads/ECMA-404_2nd_edition_december_2017.pdf). */
  JSON: { input: any; output: any; }
  /** The `JSONSerializable` scalar type represents a JSON-serializable value. */
  JSONSerializable: { input: any; output: any; }
  /** A reference to a media store: the id its finished upload returned. */
  MediaLike: { input: any; output: any; }
  /** The `SearchQuery` scalar is a GraphQL query string a search widget executes against its ward to populate its choices */
  SearchQuery: { input: any; output: any; }
  _Any: { input: any; output: any; }
};

/** Represents an executable action in the system. */
export type Action = {
  __typename?: 'Action';
  /** Whether the action may be invoked as a probe (zero persistence, no history/replay/recovery). Declared by the action author. */
  allowProbe: Scalars['Boolean']['output'];
  /** The app this action belongs to. */
  app: App;
  /** Input arguments (ports) for the action. */
  args: Array<ArgPort>;
  /** The action's own bloks for starting a run of it, at most one per context (phase ASSIGN): shown before there is a task, with the arguments being filled in as `args` and the agents a run would get as `deps`. */
  assignBloks: Array<ActionBlok>;
  /** Whether an agent that can take this action is connected (or is a webhook agent) right now: `liveImplementations > 0`. */
  assignable: Scalars['Boolean']['output'];
  /** Whether it can run: RUNNABLE now, RECENT (an implementing agent seen in the last 24 hours), OFFLINE, or NONE (no implementation). The same rank `ActionOrder.availability` orders and `ActionFilter.availability` filters by. */
  availability: ActionAvailability;
  /** The action's own bloks, at most one per context (PANEL for a task panel, SCENE a 3D view, as a `Space` placing the run's dependencies): declared with the action, the latest registration's. Not part of its hash. */
  bloks: Array<ActionBlok>;
  /** Collections to which this action belongs. */
  collections: Array<Collection>;
  /** Timestamp when the action was defined. */
  definedAt: Scalars['DateTime']['output'];
  /** Optional description of the action. */
  description?: Maybe<Scalars['String']['output']>;
  /** This action's stored vector, as `<model id>:<floats>`. Null until it has been indexed. */
  embedding?: Maybe<Scalars['Embedding']['output']>;
  /** The estimate in seconds for the object named in the `estimatedRuntime` filter: its fastest live implementation that fits. Null without that filter, or when it cannot be computed for this object. */
  estimatedRuntimeSeconds?: Maybe<Scalars['Float']['output']>;
  /** Whether any implementation states a `Fits`, so which agent takes a task can matter. */
  hasFits: Scalars['Boolean']['output'];
  /** Unique hash identifying the action definition. */
  hash: Scalars['ActionHash']['output'];
  /** Unique ID of the action. */
  id: Scalars['ID']['output'];
  /** Whether the action is idempotent: safe to re-run with the same args — re-dispatchable on ambiguous executor loss. */
  idempotent: Scalars['Boolean']['output'];
  /** List of implementations for this action. */
  implementations: Array<Implementation>;
  /** Marks whether the action is in development. */
  isDev: Scalars['Boolean']['output'];
  /** Actions for which this is a test. */
  isTestFor: Array<Action>;
  /** Key of the action, used for grouping and identification. */
  key: Scalars['String']['output'];
  /** The kind or category of the action. */
  kind: ActionKind;
  /** Get the latest completed task for this action. */
  latestTask?: Maybe<Task>;
  /** How many of its implementations sit on an agent that can take work now (connected, or a webhook agent) — one per agent. Kept by the database as agents connect and leave, a moment behind (takt recomputes it on commit); a crashed agent counts until takt's stale sweep notices (seconds). */
  liveImplementations: Scalars['Int']['output'];
  /** The action logo that draws this action: that of the implementation most recently registered with one (`Action.latest_logo`, kept by takt). Each implementation has its own (`Implementation.logo`); an action without one is drawn by its agent's default logo. */
  logo?: Maybe<Blok>;
  /** Name of the action. */
  name: Scalars['String']['output'];
  /** The organization that owns this action. */
  organization: Organization;
  /** Port groups used in the action for organizing ports. */
  portGroups: Array<PortGroup>;
  /** Protocols associated with the action. */
  protocols: Array<Protocol>;
  /** Whether the action is pure: same args always produce the same result, no side effects — replayable. */
  pure: Scalars['Boolean']['output'];
  /** Output values (ports) returned by the action. */
  returns: Array<ReturnPort>;
  /** Retrieve tasks where this action has run. */
  runs?: Maybe<Array<Task>>;
  /** The schedules that run this action. */
  schedules: Array<Schedule>;
  /** Scope of the action, e.g., user or system. */
  scope: ActionScope;
  /** Actions whose name and description mean roughly what this one's do, nearest first (cosine distance between embeddings, this action excluded). `filters` narrows the candidates like `actions` does; `maxDistance` (0 identical, 1 unrelated) cuts the tail, otherwise the nearest `limit` come back. Empty while this action has no vector yet or embeddings are off. */
  similarActions: Array<Action>;
  /** Indicates whether the action maintains state. */
  stateful: Scalars['Boolean']['output'];
  /** Tasks created for this action. */
  tasks: Array<Task>;
  /** Test cases for this action. */
  testCases?: Maybe<Array<TestCase>>;
  /** List of tests associated with the action. */
  tests: Array<Action>;
  /** The triggers that run this action. */
  triggers: Array<Trigger>;
  /** Version string of the action. */
  version: Scalars['String']['output'];
};


/** Represents an executable action in the system. */
export type ActionImplementationsArgs = {
  filters?: InputMaybe<ImplementationFilter>;
  ordering?: Array<ImplementationOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionIsTestForArgs = {
  filters?: InputMaybe<ActionFilter>;
  ordering?: Array<ActionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionProtocolsArgs = {
  filters?: InputMaybe<ProtocolFilter>;
  ordering?: Array<ProtocolOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionSchedulesArgs = {
  filters?: InputMaybe<ScheduleFilter>;
  ordering?: Array<ScheduleOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionSimilarActionsArgs = {
  filters?: InputMaybe<ActionFilter>;
  limit?: Scalars['Int']['input'];
  maxDistance?: InputMaybe<Scalars['Float']['input']>;
};


/** Represents an executable action in the system. */
export type ActionTasksArgs = {
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionTestCasesArgs = {
  filters?: InputMaybe<TestCaseFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionTestsArgs = {
  filters?: InputMaybe<ActionFilter>;
  ordering?: Array<ActionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents an executable action in the system. */
export type ActionTriggersArgs = {
  filters?: InputMaybe<TriggerFilter>;
  ordering?: Array<TriggerOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** An entry of a user's auto list: an action that runs under their runs without asking them. It names the action by app and key, so every version of it; optionally the action that may ask for it; and optionally the one run it holds under. */
export type ActionAllowance = {
  __typename?: 'ActionAllowance';
  /** The action that runs without asking: its newest version. Null once no version of it is registered. */
  action?: Maybe<Action>;
  /** The app of the action that runs without asking. */
  app: App;
  /** The action that may ask for it: its newest version. Null for whoever asks. */
  asker?: Maybe<Action>;
  /** The app of the action that may ask for it; null for whoever asks. */
  askerApp?: Maybe<App>;
  /** The key of the action that may ask for it; null for whoever asks. */
  askerKey?: Maybe<Scalars['String']['output']>;
  /** When it was allowed. */
  createdAt: Scalars['DateTime']['output'];
  /** Allowance ID. */
  id: Scalars['ID']['output'];
  /** The key of the action that runs without asking, in its app. */
  key: Scalars['String']['output'];
  /** The root task it holds under; null for every run of the user. */
  run?: Maybe<Task>;
};

/** A JSON-serializable argument entry for a multi-agent action trigger. */
export type ActionArgument = {
  __typename?: 'ActionArgument';
  agentCall?: Maybe<AgentCall>;
  key?: Maybe<Scalars['String']['output']>;
  utilCall?: Maybe<UtilCall>;
  valueDict?: Maybe<Array<ActionArgument>>;
  valueList?: Maybe<Array<ActionArgument>>;
  valueLiteral?: Maybe<Scalars['JSONSerializable']['output']>;
  valuePath?: Maybe<Scalars['String']['output']>;
};

/** An argument of a call: a literal, a path, a nested call, a list or an object; null when it sets none. */
export type ActionArgumentInput = {
  /** Defines a nested agent call if this argument should trigger an agent interaction. */
  agentCall?: InputMaybe<AgentProbeInput>;
  /** The argument property name. */
  key?: InputMaybe<Scalars['String']['input']>;
  /** A nested function call. */
  utilCall?: InputMaybe<UtilCallInput>;
  /** Defines a list of key-value pairs if this argument should be a dictionary. */
  valueDict?: InputMaybe<Array<ActionArgumentInput>>;
  /** Defines a list of values if this argument should be an array. */
  valueList?: InputMaybe<Array<ActionArgumentInput>>;
  /** A JSON literal. */
  valueLiteral?: InputMaybe<Scalars['JSONSerializable']['input']>;
  /** A path the argument reads, as a prop's dynamic_value does. */
  valuePath?: InputMaybe<Scalars['String']['input']>;
};

/** Whether an action can run, as a list groups it: RUNNABLE now (`Action.assignable`), RECENT (an implementing agent was seen in the last 24 hours), OFFLINE (implemented, but no agent seen for longer), NONE (no implementation). In that order, which is `ActionOrder.availability` ascending. */
export enum ActionAvailability {
  None = 'NONE',
  Offline = 'OFFLINE',
  Recent = 'RECENT',
  Runnable = 'RUNNABLE'
}

/** An action's own blok for one context: how a client shows a run of the action there. It names devices only by the action's dependency keys: a run binds them through `Task.dependencyAgents`, a preview through the `dependencyTree` dry run. */
export type ActionBlok = {
  __typename?: 'ActionBlok';
  /** The action whose runs it shows. */
  action: Action;
  /** What it draws: a blok held by its actions only (`heldByAction`), shared by every action of the app declaring the same. */
  blok: Blok;
  /** Where a client shows a run with it: PANEL in a task panel, SCENE as a 3D view (a `Space` places the run's dependencies in a room whose layout is shared). */
  context: ComponentContext;
  id: Scalars['ID']['output'];
  /** When a client shows it: RUN for a run of the action, ASSIGN before one, to start it. */
  phase: ActionBlokPhase;
};

/** An action's own blok (blok language v2): how a client shows a run of it in one context, naming devices by the action's dependency keys. */
export type ActionBlokInput = {
  /** The catalog the blok is written for: the address it is published at (`https://arkitekt.live/catalogs/orkestrator/v1`), or the name of one registered in the organization. The base catalog, which every renderer draws, when absent. It is what `module` named before: one of the two is sent, and `module` is kept for an agent on an older spec. */
  catalog?: InputMaybe<Scalars['String']['input']>;
  /** The minor of its catalog the blok needs: the newest `since` among the components and props it uses. */
  catalogMinor?: InputMaybe<Scalars['Int']['input']>;
  /** The catalogs it needs, as name@version. */
  catalogs?: Array<Scalars['String']['input']>;
  /** The UI component tree, unless the blok is sent as its `source`. */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /** Where a client shows the run with it, as its `<Blok context=...>` says: PANEL in a task panel, SCENE as a 3D view (a `Scene`, or a `Space` placing the run's dependencies in a room whose layout is shared). */
  context?: ComponentContext;
  /** What a preview renders it with. */
  demo?: InputMaybe<BlokDemoInput>;
  /** What the blok shows of a run. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The module the blok renders against besides its catalogs; the Orkestrator's when absent. */
  module?: InputMaybe<Scalars['String']['input']>;
  /** When a client shows it, as its `<Blok kind=...>` says: RUN for a run of the action (kind action), ASSIGN before one, to start it (kind assign). One blok per context and phase. */
  phase?: ActionBlokPhase;
  /** The blok as v2 BSX, parsed by the server into its component tree. Exactly one of `components` and `source` is sent. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** The blok language version the blok speaks; 2 is the only one. */
  vocab: Scalars['Int']['input'];
};

/** When a client shows an action's own blok: RUN for a run of the action (it reads the run as `task`), ASSIGN before one, to start it (no `task`; `<args />` places the argument form, `assign.start()` starts the run). */
export enum ActionBlokPhase {
  Assign = 'ASSIGN',
  Run = 'RUN'
}

/** Pure matching criteria for an action (app/key preferred; matches loosen). */
export type ActionDemand = {
  __typename?: 'ActionDemand';
  /** The identifier of the app providing the action, e.g. 'imagej'. */
  app?: Maybe<Scalars['String']['output']>;
  /** The matches the action's arg ports must satisfy. */
  argMatches?: Maybe<Array<PortMatch>>;
  /** Require that the action has exactly this number of root args. */
  forceArgLength?: Maybe<Scalars['Int']['output']>;
  /** Require that the action has exactly this number of root returns. */
  forceReturnLength?: Maybe<Scalars['Int']['output']>;
  /** The exact hash of the action. When set, matching short-circuits on the hash. */
  hash?: Maybe<Scalars['ActionHash']['output']>;
  /** Require the action to be (or not be) idempotent. */
  idempotent?: Maybe<Scalars['Boolean']['output']>;
  /** The action's key within its app, e.g. 'open_image'. */
  key?: Maybe<Scalars['String']['output']>;
  /** The display name of the action to match. */
  name?: Maybe<Scalars['String']['output']>;
  /** Protocols (by name) the action must implement. */
  protocols?: Maybe<Array<Scalars['String']['output']>>;
  /** Require the action to be (or not be) pure. */
  pure?: Maybe<Scalars['Boolean']['output']>;
  /** The matches the action's return ports must satisfy. */
  returnMatches?: Maybe<Array<PortMatch>>;
  /** Require the action to be (or not be) stateful. */
  stateful?: Maybe<Scalars['Boolean']['output']>;
  /** The exact version of the action. */
  version?: Maybe<Scalars['String']['output']>;
};

/**
 * Pure matching criteria for an action: hash or name short-circuits, arg/return
 *     port matches, protocols and forced port counts. Used directly by query filters and, wrapped
 *     in an ActionDependencyInput, by dependency declarations.
 */
export type ActionDemandInput = {
  /** The identifier of the app providing the action, e.g. 'imagej'. Omit (or drop when loosening) to allow equivalent actions from any app. */
  app?: InputMaybe<Scalars['String']['input']>;
  /** The matches the action's arg ports must satisfy. */
  argMatches?: InputMaybe<Array<PortMatchInput>>;
  /** Require that the action has exactly this number of root args. */
  forceArgLength?: InputMaybe<Scalars['Int']['input']>;
  /** Require that the action has exactly this number of root returns. */
  forceReturnLength?: InputMaybe<Scalars['Int']['input']>;
  /** The exact hash of the action. When set, matching short-circuits on the hash and everything else is ignored. */
  hash?: InputMaybe<Scalars['String']['input']>;
  /** Require the action to be (or not be) idempotent. Omit to match either. */
  idempotent?: InputMaybe<Scalars['Boolean']['input']>;
  /** The action's key within its app, e.g. 'open_image'. Together with `app` this is the preferred identification of the demanded action. */
  key?: InputMaybe<Scalars['String']['input']>;
  /** The display name of the action to match. */
  name?: InputMaybe<Scalars['String']['input']>;
  /** Protocols (by name) the action must implement, e.g. 'predicate'. */
  protocols?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Require the action to be (or not be) pure. Omit to match either. */
  pure?: InputMaybe<Scalars['Boolean']['input']>;
  /** The matches the action's return ports must satisfy. */
  returnMatches?: InputMaybe<Array<PortMatchInput>>;
  /** Require the action to be (or not be) stateful. Omit to match either. */
  stateful?: InputMaybe<Scalars['Boolean']['input']>;
  /** The exact version of the action. */
  version?: InputMaybe<Scalars['String']['input']>;
};

/** A named action requirement of a dependency: a local slot key mapped to the demand the resolved action must satisfy. */
export type ActionDependency = {
  __typename?: 'ActionDependency';
  /** The matching criteria the resolved action must satisfy. */
  demand?: Maybe<ActionDemand>;
  /** A description of the dependency. */
  description?: Maybe<Scalars['String']['output']>;
  /** The local slot key of this action requirement. */
  key: Scalars['String']['output'];
  /** Whether the dependency is optional. */
  optional: Scalars['Boolean']['output'];
};

/**
 * A named action requirement of a dependency: a slot key plus the demand the
 *     resolved action must satisfy, and resolution-lifecycle filters.
 */
export type ActionDependencyInput = {
  /** Allow inactive nodes, defaults to true */
  allowInactive?: InputMaybe<Scalars['Boolean']['input']>;
  /** The demanded action in full, so a person can take it on ("Do it myself"). */
  definition?: InputMaybe<DefinitionInput>;
  /** The matching criteria the resolved action must satisfy (app/key preferred; matches loosen). */
  demand?: InputMaybe<ActionDemandInput>;
  /** The description of the dependency, why it is needed and what it is used for. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The local slot key of this action requirement — callers reference it when assigning. */
  key: Scalars['String']['input'];
  /** Whether the dependency is optional or not. If the dependency is optional, the agent doesn't have to provide it to be potentially callable */
  optional?: Scalars['Boolean']['input'];
};

/** Numeric/aggregatable fields of Action */
export enum ActionField {
  CreatedAt = 'CREATED_AT'
}

export type ActionFilter = {
  AND?: InputMaybe<ActionFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ActionFilter>;
  OR?: InputMaybe<ActionFilter>;
  /** Any of these demand sets: the rows that satisfy every demand of at least one set (each set as `demands`). One statement, so prefer it to `OR`-ing `demands`, which tests every row of the organization. An empty list is ignored; an empty set is an error. */
  anyDemands?: InputMaybe<Array<Array<PortDemandInput>>>;
  /** Filter using app identifier */
  appIdentifier?: InputMaybe<Scalars['String']['input']>;
  /** Whether any of its implementations may ask a person (a declared ask, or `dynamicAsks`). False: none ever asks. */
  asks?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether an agent that can take the action is connected now (`Action.assignable`). */
  assignable?: InputMaybe<Scalars['Boolean']['input']>;
  /** Only actions of these availabilities (`Action.availability`). An empty list is ignored. */
  availability?: InputMaybe<Array<ActionAvailability>>;
  /** Whether any of its implementations may call other actions (a declared dependency, or `dynamicCalls`). False: none ever calls. */
  calls?: InputMaybe<Scalars['Boolean']['input']>;
  demands?: InputMaybe<Array<PortDemandInput>>;
  /** Whether any of its implementations declares `dynamicAsks`. */
  dynamicAsks?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether any of its implementations declares `dynamicCalls`. */
  dynamicCalls?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether any of its implementations declares `dynamicInforms`. */
  dynamicInforms?: InputMaybe<Scalars['Boolean']['input']>;
  /** The estimate for one object, for `ActionOrder.estimatedRuntime` and `Action.estimatedRuntimeSeconds`. With `lte`, leaves out actions known to take longer: one with no estimate for this object stays. */
  estimatedRuntime?: InputMaybe<EstimatedRuntimeFilterInput>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  inCollection?: InputMaybe<Scalars['String']['input']>;
  /** Whether any of its implementations may show a person a blok (a declared inform, or `dynamicInforms`). False: none ever informs. */
  informs?: InputMaybe<Scalars['Boolean']['input']>;
  kind?: InputMaybe<ActionKind>;
  name?: InputMaybe<StrFilterLookup>;
  objectDemands?: InputMaybe<Array<PortDemandInput>>;
  protocols?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Search by name: a case-insensitive substring, or semantic similarity of the query to the action's name and description. Ranked: an exact match, then a prefix, then other textual matches by trigram similarity, then by meaning; an explicit `ordering` replaces that ranking. */
  search?: InputMaybe<Scalars['String']['input']>;
  stateful?: InputMaybe<Scalars['Boolean']['input']>;
  usedAfter?: InputMaybe<Scalars['DateTime']['input']>;
  usedBefore?: InputMaybe<Scalars['DateTime']['input']>;
};

/** The kind of action. */
export enum ActionKind {
  Function = 'FUNCTION',
  Generator = 'GENERATOR'
}

export type ActionOrder =
  /** By the identifier of the app the action belongs to, so one app's actions stay together across pages. */
  { appIdentifier: Ordering; assignable?: never; availability?: never; collection?: never; definedAt?: never; estimatedRuntime?: never; kind?: never; usedAt?: never; }
  |  /** Runnable first (DESC) or last (ASC) by `Action.assignable`. The order the filters set (a `search`'s ranking) is kept as the tie-break, so `search` with this ordering lists runnable matches first, each group still ranked by relevance. */
  { appIdentifier?: never; assignable: Ordering; availability?: never; collection?: never; definedAt?: never; estimatedRuntime?: never; kind?: never; usedAt?: never; }
  |  /** By `Action.availability`: runnable now first (ASC), then recently active, offline, and without an implementation; DESC reverses it. Keeps each availability group together across pages. */
  { appIdentifier?: never; assignable?: never; availability: Ordering; collection?: never; definedAt?: never; estimatedRuntime?: never; kind?: never; usedAt?: never; }
  |  /** By the name of the action's first collection (alphabetically): the collection a grouped list files it under. Actions in no collection come last. */
  { appIdentifier?: never; assignable?: never; availability?: never; collection: Ordering; definedAt?: never; estimatedRuntime?: never; kind?: never; usedAt?: never; }
  |  { appIdentifier?: never; assignable?: never; availability?: never; collection?: never; definedAt: Ordering; estimatedRuntime?: never; kind?: never; usedAt?: never; }
  |  /** Runnable first, then by the estimate for the object named in the `estimatedRuntime` filter, with no estimate last. Does nothing without that filter. */
  { appIdentifier?: never; assignable?: never; availability?: never; collection?: never; definedAt?: never; estimatedRuntime: Ordering; kind?: never; usedAt?: never; }
  |  { appIdentifier?: never; assignable?: never; availability?: never; collection?: never; definedAt?: never; estimatedRuntime?: never; kind: Ordering; usedAt?: never; }
  |  { appIdentifier?: never; assignable?: never; availability?: never; collection?: never; definedAt?: never; estimatedRuntime?: never; kind?: never; usedAt: Ordering; };

export enum ActionScope {
  BridgeGlobalToLocal = 'BRIDGE_GLOBAL_TO_LOCAL',
  BridgeLocalToGlobal = 'BRIDGE_LOCAL_TO_GLOBAL',
  Global = 'GLOBAL',
  Local = 'LOCAL'
}

export type ActionStats = {
  __typename?: 'ActionStats';
  /** Average */
  avg?: Maybe<Scalars['Float']['output']>;
  /** Total number of items in the selection */
  count: Scalars['Int']['output'];
  /** Number of distinct values for the field */
  distinctCount: Scalars['Int']['output'];
  /** Maximum */
  max?: Maybe<Scalars['Float']['output']>;
  /** Minimum */
  min?: Maybe<Scalars['Float']['output']>;
  /** Time-bucketed stats over a datetime field. */
  series: Array<TimeBucket>;
  /** Sum */
  sum?: Maybe<Scalars['Float']['output']>;
};


export type ActionStatsAvgArgs = {
  field: ActionField;
};


export type ActionStatsDistinctCountArgs = {
  field: ActionField;
};


export type ActionStatsMaxArgs = {
  field: ActionField;
};


export type ActionStatsMinArgs = {
  field: ActionField;
};


export type ActionStatsSeriesArgs = {
  by: Granularity;
  field: ActionField;
  timestampField: ActionTimestampField;
};


export type ActionStatsSumArgs = {
  field: ActionField;
};

/** Datetime fields of Action for bucketing */
export enum ActionTimestampField {
  CreatedAt = 'CREATED_AT'
}

/** Objects to put in a collaboration at once: all of them, or none */
export type AddManyToCollaborationInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** The collaboration's name, kept here when these are the first things put in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** What to put in; a whole before its parts */
  objects: Array<CollaborationObjectRef>;
};

/** Add a trigger to a task. */
export type AddTaskTriggerInput = {
  /** The task */
  task: Scalars['ID']['input'];
  trigger: TaskTriggerInput;
};

/** Represents a compute agent that can execute implementations. */
export type Agent = {
  __typename?: 'Agent';
  /** Determine if the agent is currently active based on last seen timestamp. */
  active: Scalars['Boolean']['output'];
  /** Blok mappings associated with this agent. */
  agentMappings: Array<BlokAgentMapping>;
  /** The app this agent belongs to. */
  app: App;
  /** The files the agent brings, by the name its bloks call them. */
  assets: Array<AgentAsset>;
  /** Get the count of implementations available on this agent. */
  blocked: Scalars['Boolean']['output'];
  /** Whether the current user may cancel or interrupt all of this agent's tasks: its owner or an organization admin. */
  canStopTasks: Scalars['Boolean']['output'];
  /** The client (app instance) this agent runs as. */
  client: Client;
  /** Is the agent currently connected. */
  connected: Scalars['Boolean']['output'];
  /** The name the agent declares for itself, whatever a user calls it. */
  declaredName: Scalars['String']['output'];
  /** The blok this agent declared as its default for a context, if any: its panel, its scene or its logo. */
  defaultBlok?: Maybe<MaterializedBlok>;
  /** What this agent is, in a sentence. Client-declared at registration; null for an agent that never declared one. */
  description?: Maybe<Scalars['String']['output']>;
  /** Device associated with the agent, via its client (if any). */
  device?: Maybe<Device>;
  /** What this agent's machine has, as stated on its last registration; null for an agent that never said. */
  hardware?: Maybe<AgentHardware>;
  /** Hash representing the agent's definition for change detection. */
  hash: Scalars['String']['output'];
  /** Webhook URL for this Agent (only if webhook) */
  hookUrl?: Maybe<Scalars['String']['output']>;
  /** Webhook URL secret for this Agent (only if webhook) */
  hookUrlSecret?: Maybe<Scalars['String']['output']>;
  /** Unique ID of the agent. */
  id: Scalars['ID']['output'];
  /** Fetch a specific implementation by interface. */
  implementation?: Maybe<Implementation>;
  /** Implementations the agent can run. */
  implementations: Array<Implementation>;
  /** When this agent first registered. */
  installedAt: Scalars['DateTime']['output'];
  /** Kind of the agent. */
  kind: AgentKind;
  /** Last timestamp this agent was seen. */
  lastSeen?: Maybe<Scalars['DateTime']['output']>;
  /** The agent's locks, and which task holds each. */
  locks: Array<Lock>;
  /** Agent's associated memory shelve. */
  memoryShelve?: Maybe<MemoryShelve>;
  /** Agent name: the one a user gave it (updateAgent), else the one it declares. */
  name: Scalars['String']['output'];
  /** The organization this agent belongs to. */
  organization: Organization;
  /** Check if this agent is pinned by the current user. */
  pinned: Scalars['Boolean']['output'];
  /** Placements associated with this agent. */
  placements: Array<Placement>;
  /** The release this agent belongs to. */
  release: Release;
  /** The schedules whose runs are pinned to this agent. */
  schedules: Array<Schedule>;
  /** Sessions associated with this agent. */
  sessions: Array<Session>;
  /** The arkitekt-spec this agent said on its last registration it runs (e.g. '8.0.0'). Null for an agent that sends no REGISTER, such as a hook agent. What may be sent to it is decided by its features, not by this. */
  specVersion?: Maybe<Scalars['String']['output']>;
  /** Current and historical states associated with the agent. */
  states: Array<State>;
  /** The app that provisioned this agent's client (e.g. 'plugin_engine'), as lok signed it into the token of its last registration. Null for an agent whose client nobody provisioned. Pickers match it as the descriptor @rekuest/supervisor. */
  supervisor?: Maybe<Scalars['String']['output']>;
  /** Tasks executed by this agent. */
  tasks: Array<Task>;
  /** The triggers whose runs are pinned to this agent. */
  triggers: Array<Trigger>;
  /** The user this agent belongs to. */
  user: User;
};


/** Represents a compute agent that can execute implementations. */
export type AgentDefaultBlokArgs = {
  context: ComponentContext;
};


/** Represents a compute agent that can execute implementations. */
export type AgentImplementationArgs = {
  interface: Scalars['String']['input'];
};


/** Represents a compute agent that can execute implementations. */
export type AgentImplementationsArgs = {
  filters?: InputMaybe<ImplementationFilter>;
  ordering?: Array<ImplementationOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a compute agent that can execute implementations. */
export type AgentPlacementsArgs = {
  filters?: InputMaybe<PlacementFilter>;
  ordering?: Array<PlacementOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a compute agent that can execute implementations. */
export type AgentSchedulesArgs = {
  filters?: InputMaybe<ScheduleFilter>;
  ordering?: Array<ScheduleOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a compute agent that can execute implementations. */
export type AgentSessionsArgs = {
  filters?: InputMaybe<SessionFilter>;
  ordering?: Array<SessionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a compute agent that can execute implementations. */
export type AgentStatesArgs = {
  filters?: InputMaybe<StateFilter>;
  ordering?: Array<StateOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a compute agent that can execute implementations. */
export type AgentTasksArgs = {
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a compute agent that can execute implementations. */
export type AgentTriggersArgs = {
  filters?: InputMaybe<TriggerFilter>;
  ordering?: Array<TriggerOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A file an agent brings, under the name its bloks call it by (`@<dependency>.assets.<name>`). */
export type AgentAsset = {
  __typename?: 'AgentAsset';
  /** The stored file, once it was uploaded; null until then. */
  asset?: Maybe<Asset>;
  id: Scalars['ID']['output'];
  /** What the agent says the file is. */
  kind: AssetKind;
  /** The name bloks refer to the asset by. */
  name: Scalars['String']['output'];
  /** 'sha256:' and the hex SHA-256 of the file's exact bytes, as the agent declares it. */
  ref: Scalars['String']['output'];
  /** The size of the file in bytes, as the agent declares it; null for a file it does not hold. */
  size?: Maybe<Scalars['Int']['output']>;
  /** The https URL the file can be fetched from, for a file the agent does not hold: an admin's client fetches and uploads it. */
  source?: Maybe<Scalars['String']['output']>;
};

/** Defines a callback that routes user interactions directly to an Arkitekt Agent via Rekuest. */
export type AgentCall = {
  __typename?: 'AgentCall';
  arguments?: Maybe<Array<ActionArgument>>;
  dependency: Scalars['String']['output'];
  operation: Scalars['String']['output'];
};

/** Slim, non-traversable snapshot of an agent for change feeds. */
export type AgentChange = {
  __typename?: 'AgentChange';
  app: Scalars['ID']['output'];
  blocked: Scalars['Boolean']['output'];
  client: Scalars['ID']['output'];
  connected: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  kind: AgentKind;
  lastSeen?: Maybe<Scalars['DateTime']['output']>;
  name: Scalars['String']['output'];
  organization: Scalars['ID']['output'];
  release: Scalars['ID']['output'];
  user: Scalars['ID']['output'];
};

export type AgentChangeEvent = {
  __typename?: 'AgentChangeEvent';
  create?: Maybe<AgentChange>;
  delete?: Maybe<Scalars['ID']['output']>;
  update?: Maybe<AgentChange>;
};

/**
 * A dependency for a implementation. By defining dependencies, you can
 *     create a dependency graph for your implementations and actions
 */
export type AgentDependencyInput = {
  /** The named action requirements of the agent — each a slot key plus the demand the resolved action must satisfy. */
  actionDependencies?: InputMaybe<Array<ActionDependencyInput>>;
  /** Which app this dependency corresponds to (i.e. do you want to use a stardist agent for that or imagej agents needs to be a world unique classsifier (reverse domain notation) that identifies the type of agent you want to use, and then we can have multiple agents of the same type running in the system, e.g. startdist could be the app for all agents that correpsond to a startdist instance) */
  app?: InputMaybe<Scalars['String']['input']>;
  /** Whether this dependency is auto resolvable or not. If so we will try to automatically resolve it based on the demands specified in the dependency and the capabilities of the available agents in the system. This is used to identify the demand in the system. Attention if any of the dependencies of this agent dependency is not auto resolvable, this dependency will also not be auto resolvable */
  autoResolvable?: Scalars['Boolean']['input'];
  /** A description of the dependency, why it is needed and what it is used for. This can be used to provide more context to users when assigning dependencies. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The key of this dependency, when assigning you can reference this key to specify which agent_dependency you are assigning to. */
  key: Scalars['String']['input'];
  /** False: never done by a person. Unset allows it. */
  manual?: InputMaybe<Scalars['Boolean']['input']>;
  /** The maximum amount of viable instances for the agent. This is used to identify the demand in the system. */
  maxViableInstances?: InputMaybe<Scalars['Int']['input']>;
  /** The minimum amount of viable instances for the agent. This is used to identify the demand in the system. */
  minViableInstances?: InputMaybe<Scalars['Int']['input']>;
  /** A list of keys of other agent dependencies that are mutually exclusive with this one. This means two agent dependencies with mutually exclusive keys cannot be assigned to the same implementing agent. This is used to identify the demand in the system. */
  mutuallyExclusiveKeys?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The name of the agent. This is used to identify the agent in the system. */
  name?: InputMaybe<Scalars['String']['input']>;
  /** Whether the dependency is optional or not. If the dependency is optional, users can choose to not provide it */
  optional?: Scalars['Boolean']['input'];
  /** The prefered amount of instances for the agent. This is used to identify the demand in the system. */
  preferedInstances?: InputMaybe<Scalars['Int']['input']>;
  /** The named state requirements of the agent — each a slot key plus the demand the agent's state must satisfy. */
  stateDependencies?: InputMaybe<Array<StateDependencyInput>>;
  /** The version of the app this dependency corresponds to. */
  version?: InputMaybe<Scalars['String']['input']>;
};

/** Numeric/aggregatable fields of Agent */
export enum AgentField {
  InstalledAt = 'INSTALLED_AT',
  LastSeen = 'LAST_SEEN'
}

/** A way to filter agents */
export type AgentFilter = {
  AND?: InputMaybe<AgentFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<AgentFilter>;
  OR?: InputMaybe<AgentFilter>;
  actionDemands?: InputMaybe<Array<ActionDemandInput>>;
  /** Filter using app identifier */
  appIdentifier?: InputMaybe<Scalars['ID']['input']>;
  /** Agents that can receive work now: a webhook agent, or a connected one with a fresh heartbeat (takt's rule). */
  available?: InputMaybe<Scalars['Boolean']['input']>;
  blokDependency?: InputMaybe<Scalars['ID']['input']>;
  /** The agents that called this task, nearest first: its ancestors' agents, then the agent of the app its run was started from. Never the task's own agent. How an app finds what its caller offers (with actionDemands) and calls it. */
  callerOf?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by client ID of the app the agent is registered to */
  clientId?: InputMaybe<Scalars['String']['input']>;
  /** Agents with a live connection (true): connected, with a fresh heartbeat. False keeps every other agent, webhook agents included. Unlike `available`, a webhook agent is never connected. */
  connected?: InputMaybe<Scalars['Boolean']['input']>;
  dependency?: InputMaybe<Scalars['ID']['input']>;
  /** Filter based on device */
  deviceId?: InputMaybe<Scalars['ID']['input']>;
  distinct?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by implementations of the agents */
  hasImplementations?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by states of the agents */
  hasStates?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by IDs of the agents */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** The agents with at least one implementation listed under any of these protocols, declared as a hint (`on_scene_annotation`) or inferred. Each agent once, however many of its actions match. */
  implementsProtocols?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by the kind of agent (websocket, webhook, ...) */
  kind?: InputMaybe<AgentKind>;
  /** Filter by pinned agents */
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  /** Agents meeting a port's descriptor constraints (a picker hands them in as $requires). The only descriptor of @rekuest/agent is @rekuest/supervisor; any other key is refused. */
  requires?: InputMaybe<Array<RequiresInput>>;
  /** Filter by name of the agents */
  search?: InputMaybe<Scalars['String']['input']>;
  stateDemands?: InputMaybe<Array<StateDemandInput>>;
  /** Agents whose client an app provisioned (true), or nobody (false), as of their last registration. */
  supervised?: InputMaybe<Scalars['Boolean']['input']>;
  /** Agents whose client this app provisioned (e.g. 'plugin_engine'), as lok signed it into their token. */
  supervisor?: InputMaybe<Scalars['String']['input']>;
  /** Filter by user ID */
  user?: InputMaybe<Scalars['ID']['input']>;
  /** Filter based on version string */
  versionNumber?: InputMaybe<Scalars['String']['input']>;
};

/** One GPU of an agent's machine. */
export type AgentGpu = {
  __typename?: 'AgentGpu';
  /** Its memory in MiB, if known. */
  memoryMib?: Maybe<Scalars['Int']['output']>;
  /** The GPU's name. */
  name: Scalars['String']['output'];
};

/** What an agent's machine has. Self-declared; unknown is null. */
export type AgentHardware = {
  __typename?: 'AgentHardware';
  /** The CPUs its process may use: a container's limit counts. */
  cpuCount?: Maybe<Scalars['Int']['output']>;
  /** Its GPUs. */
  gpus: Array<AgentGpu>;
  /** The memory its process may use, in MiB: a container's limit counts. */
  memoryMib?: Maybe<Scalars['Int']['output']>;
};

export type AgentInput = {
  /** What this agent is, in a sentence. Omitting it leaves whatever the agent already has: a name is what identifies it, a description is what tells two of them apart. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** For a WEBHOOK agent: the URL the backend POSTs messages (Assign, Cancel, Caller* events) to. */
  hookUrl?: InputMaybe<Scalars['String']['input']>;
  /** For a WEBHOOK agent: the shared secret used to HMAC-sign messages in both directions (outbound delivery and POST intake). */
  hookUrlSecret?: InputMaybe<Scalars['String']['input']>;
  /** The transport kind of the agent: WEBSOCKET (default) or WEBHOOK (a HookAgent the backend POSTs to). */
  kind?: InputMaybe<AgentKind>;
  /** The name of the agent. This is used to identify the agent in the system. */
  name?: InputMaybe<Scalars['String']['input']>;
};

export enum AgentKind {
  Human = 'HUMAN',
  Webhook = 'WEBHOOK',
  Websocket = 'WEBSOCKET'
}

export type AgentMapping = {
  __typename?: 'AgentMapping';
  /** Get the agent's name from the mapping. */
  agent: Agent;
  /** Get the agent's ID from the mapping. */
  agentId: Scalars['String']['output'];
  /** Get a specific argument by key. */
  mappedImplementations: Array<ImplementationMapping>;
};

export type AgentOrder =
  { installedAt: Ordering; lastSeen?: never; }
  |  { installedAt?: never; lastSeen: Ordering; };

/** Defines a callback that routes user interactions directly to an Arkitekt Agent via Rekuest. */
export type AgentProbeInput = {
  /** Its arguments, each named. */
  arguments?: InputMaybe<Array<ActionArgumentInput>>;
  /** `self`, or the dependency key the task goes to (`deps.<key>`). */
  dependency: Scalars['String']['input'];
  /** The action called, by its key in the dependency's action demands. */
  operation: Scalars['String']['input'];
};

/** A plain snapshot of a state's current value. */
export type AgentSnapshotEvent = {
  __typename?: 'AgentSnapshotEvent';
  agentId: Scalars['ID']['output'];
  globalRevision: Scalars['Int']['output'];
  sessionId?: Maybe<Scalars['String']['output']>;
  timestamp?: Maybe<Scalars['DateTime']['output']>;
  values: Scalars['Args']['output'];
};

export type AgentSnapshotEventStatePatchEvent = AgentSnapshotEvent | StatePatchEvent;

export type AgentStats = {
  __typename?: 'AgentStats';
  /** Average */
  avg?: Maybe<Scalars['Float']['output']>;
  /** Total number of agents in the selection. Ask once with `filters: {connected: true}` (aliased) for how many are online. */
  count: Scalars['Int']['output'];
  /** Number of distinct values for the field */
  distinctCount: Scalars['Int']['output'];
  /** Maximum */
  max?: Maybe<Scalars['Float']['output']>;
  /** Minimum */
  min?: Maybe<Scalars['Float']['output']>;
  /** Time-bucketed stats over a datetime field. */
  series: Array<TimeBucket>;
  /** Sum */
  sum?: Maybe<Scalars['Float']['output']>;
};


export type AgentStatsAvgArgs = {
  field: AgentField;
};


export type AgentStatsDistinctCountArgs = {
  field: AgentField;
};


export type AgentStatsMaxArgs = {
  field: AgentField;
};


export type AgentStatsMinArgs = {
  field: AgentField;
};


export type AgentStatsSeriesArgs = {
  by: Granularity;
  field: AgentField;
  timestampField: AgentTimestampField;
};


export type AgentStatsSumArgs = {
  field: AgentField;
};

export type AgentTaskUpdate = {
  __typename?: 'AgentTaskUpdate';
  create?: Maybe<TaskChange>;
  update?: Maybe<TaskChange>;
};

/** The agent whose unfinished tasks to stop. */
export type AgentTasksInput = {
  /** The agent whose tasks to stop. */
  agent: Scalars['ID']['input'];
};

/** Datetime fields of Agent for bucketing */
export enum AgentTimestampField {
  InstalledAt = 'INSTALLED_AT',
  LastSeen = 'LAST_SEEN'
}

export type AgentWithValues = {
  __typename?: 'AgentWithValues';
  /** The ID of the agent this state belongs to */
  agentId: Scalars['ID']['output'];
  /** The patches to move backward */
  backwardPatches: Array<Patch>;
  /** The patches to move forward */
  forwardPatches: Array<Patch>;
  /** The maximum global revision across these states */
  globalRevision: Scalars['Int']['output'];
  /** The state value, indexed by state_interface */
  values: Scalars['JSON']['output'];
};

/** Put an action on your auto list: under your runs an agent that asks for it gets it without a hold. */
export type AllowActionInput = {
  /** The action that runs without asking, in every version of it */
  action: Scalars['ID']['input'];
  /** The action that may ask for it, in every version of it; none for whoever asks */
  asker?: InputMaybe<Scalars['ID']['input']>;
};

/** Profile information for a user. */
export type App = {
  __typename?: 'App';
  /** Unique ID of the app. */
  id: Scalars['ID']['output'];
  /** Name of the app. */
  identifier: Scalars['String']['output'];
};

export type ArgPort = {
  __typename?: 'ArgPort';
  children?: Maybe<Array<ArgPort>>;
  choices?: Maybe<Array<Choice>>;
  default?: Maybe<Scalars['AnyDefault']['output']>;
  description?: Maybe<Scalars['String']['output']>;
  dimension?: Maybe<Scalars['String']['output']>;
  effects?: Maybe<Array<Effect>>;
  identifier?: Maybe<Scalars['Identifier']['output']>;
  key: Scalars['String']['output'];
  kind: PortKind;
  label?: Maybe<Scalars['String']['output']>;
  nullable: Scalars['Boolean']['output'];
  proposedUnits?: Maybe<Array<Scalars['String']['output']>>;
  referenceUnit?: Maybe<Scalars['String']['output']>;
  requires?: Maybe<Array<Requires>>;
  validators?: Maybe<Array<Validator>>;
  widget?: Maybe<AssignWidget>;
};

/**
 * A Port is a single input or output of an action, identified by its `key` and typed by its `kind`.
 *
 *     STRUCTURE, MEMORY_STRUCTURE and INTERFACE ports carry an `identifier` of the form `@package/key`
 *     (e.g. `@mikro/image`); ports with the same identifier are compatible. LIST and DICT ports have one
 *     child (the item type), UNION ports two or more (the variants), MODEL ports one per field. ENUM ports
 *     declare `choices`. See docs/design/ports.md for the full table.
 *
 */
export type ArgPortInput = {
  /** The child ports (used for list, dict, union and model ports). */
  children?: InputMaybe<Array<ArgPortInput>>;
  /** The values the port accepts (required for ENUM; optional for INT, FLOAT, STRING). Rendered by CHOICE widgets. */
  choices?: InputMaybe<Array<ChoiceInput>>;
  /** The default value for the port; must fit the port's kind. */
  default?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** The description of the port. This is the text that is displayed in the UI when the user hovers over the port */
  description?: InputMaybe<Scalars['String']['input']>;
  /** For QUANTITY ports: the pint dimensionality string, e.g. "[mass] * [length] ** 2 / [time] ** 3 / [current]". This is the wiring-compatibility key between quantity ports. */
  dimension?: InputMaybe<Scalars['String']['input']>;
  /** The effects of the port */
  effects?: InputMaybe<Array<EffectInput>>;
  /** The identifier of the port's type, of the form @package/key. Required for STRUCTURE, MEMORY_STRUCTURE and INTERFACE, where it is the only identity a value has; optional for MODEL and ENUM, where it names the class or enum the port was built from so that agents can map a value back to it. */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** The key of the port: unique among its siblings, free of '..', not 'value'. LIST/DICT item ports are conventionally keyed '...'. */
  key: Scalars['String']['input'];
  /** The kind of the port. This is the type of the port. Can be either int, string, structure, list, bool, dict, float, date, union or model */
  kind: PortKind;
  /** The label of the port. This is the text that is displayed in the UI */
  label?: InputMaybe<Scalars['String']['input']>;
  /** Whether the port is nullable or not. If the port is nullable, it can be set to null. If the port is not nullable, it cannot be set to null */
  nullable?: Scalars['Boolean']['input'];
  /** For QUANTITY ports: units offered as a dropdown in the UI, e.g. ["pF", "nF", "uF"]. Proposals only — any unit of the same dimension remains valid input. */
  proposedUnits?: InputMaybe<Array<Scalars['String']['input']>>;
  /** For QUANTITY ports: the canonical/reference unit of the physical quantity, e.g. "volt" or "farad". It is the default selection and the key used to resolve the concrete quantity type; other units of the same dimension are still allowed. */
  referenceUnit?: InputMaybe<Scalars['String']['input']>;
  /** The descriptors for the port. Descriptors are key-value pairs that can be used to add additional metadata to a port. When using rekuest's action search, you can filter actions based on their port descriptors */
  requires?: InputMaybe<Array<RequiresInput>>;
  /** The validators for the port */
  validators?: InputMaybe<Array<ValidatorInput>>;
  /** The assign widget to use for this port, discriminated by `kind`. */
  widget?: InputMaybe<AssignWidgetInput>;
};

/** A blok an action asks a person through, declared with it (blok language v2): a task blok, its args and returns ports. */
export type AskBlokInput = {
  /** What it is opened on, read under `args.<key>`. */
  args?: Array<ArgPortInput>;
  /** The catalog the blok is written for: the address it is published at (`https://arkitekt.live/catalogs/orkestrator/v1`), or the name of one registered in the organization. The base catalog, which every renderer draws, when absent. It is what `module` named before: one of the two is sent, and `module` is kept for an agent on an older spec. */
  catalog?: InputMaybe<Scalars['String']['input']>;
  /** The minor of its catalog the blok needs: the newest `since` among the components and props it uses. */
  catalogMinor?: InputMaybe<Scalars['Int']['input']>;
  /** The catalogs it needs, as name@version. */
  catalogs?: Array<Scalars['String']['input']>;
  /** The UI component tree, unless the blok is sent as its `source`. */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /** What a preview renders it with. */
  demo?: InputMaybe<BlokDemoInput>;
  /** The agents it reads or calls besides `self`, as `deps.<key>`. */
  dependencies?: Array<AgentDependencyInput>;
  /** What it asks, in a sentence: the hold's message wherever the ask is listed. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** What a task names it by: `<parameter>.<method>` of the action's interactions protocol. */
  key: Scalars['String']['input'];
  /** The module the blok renders against besides its catalogs; the Orkestrator's when absent. */
  module?: InputMaybe<Scalars['String']['input']>;
  /** What an answer holds. */
  returns?: Array<ReturnPortInput>;
  /** The blok as v2 BSX, parsed by the server into its component tree. Exactly one of `components` and `source` is sent. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** The blok language version the blok speaks; 2 is the only one. */
  vocab: Scalars['Int']['input'];
};

/** A verified file the organization holds, stored once by its content. */
export type Asset = {
  __typename?: 'Asset';
  createdAt: Scalars['DateTime']['output'];
  /** The stored file: a kulisse store for a 3D model, a media store for an image. */
  file: AssetFile;
  /** An image's height in pixels. Null for other kinds. */
  height?: Maybe<Scalars['Int']['output']>;
  id: Scalars['ID']['output'];
  /** A 3D model's joint table (name, node, type, axis, limit, mimic). Empty for other kinds. */
  joints: Scalars['JSON']['output'];
  /** What the file is. */
  kind: AssetKind;
  /** A 3D model's node names: what blok bindings can address. Empty for other kinds. */
  nodes: Array<Scalars['String']['output']>;
  /** 'sha256:' and the hex SHA-256 of the file's exact bytes. */
  ref: Scalars['String']['output'];
  /** The size of the file in bytes, measured by the server. */
  size: Scalars['Int']['output'];
  /** A 3D model's node, triangle, texture and animation counts. Null for other kinds. */
  stats?: Maybe<ModelStats>;
  /** An image's width in pixels. Null for other kinds. */
  width?: Maybe<Scalars['Int']['output']>;
};

/** An asset that was just stored: enough to tell whether it is the one awaited. */
export type AssetChange = {
  __typename?: 'AssetChange';
  id: Scalars['ID']['output'];
  /** What the file is (AssetKind). */
  kind: Scalars['String']['output'];
  /** 'sha256:' and the hex SHA-256 of the file's bytes: what an agent's declared asset names. */
  ref: Scalars['String']['output'];
};

/** Where an asset's bytes are: a kulisse store for a 3D model, a media store for an image. */
export type AssetFile = KulisseStore | MediaStore;

/** A file an agent brings with it: the name its bloks call it by, and what the bytes are. */
export type AssetInput = {
  /** What the file is. */
  kind: AssetKind;
  /** The name bloks refer to the asset by, as in `@self.assets.<name>`. Unique within the agent. */
  name: Scalars['String']['input'];
  /** 'sha256:' and the hex SHA-256 of the file's exact bytes. */
  ref: Scalars['String']['input'];
  /** The size of the file in bytes. Required unless the asset names a `source`: an agent knows the size of a file it holds. */
  size?: InputMaybe<Scalars['Int']['input']>;
  /** The https URL the file can be fetched from. Given instead of holding the file: the agent uploads nothing, an admin's client fetches it. */
  source?: InputMaybe<Scalars['String']['input']>;
};

/** What a file an agent brings with it is: a 3D model (a binary glTF file) or an image (PNG, JPEG or WebP). */
export enum AssetKind {
  Image = 'IMAGE',
  Model_3D = 'MODEL_3D'
}

/** The limits each kind of asset is held to. */
export type AssetPolicy = {
  __typename?: 'AssetPolicy';
  image: ImagePolicy;
  model: ModelPolicy;
};

/** Temporary S3 credentials for uploading one asset: to a kulisse store for a 3D model, to a media store for an image. Write the file to `key`, then call `createAsset` with `store`. */
export type AssetUploadGrant = {
  __typename?: 'AssetUploadGrant';
  accessKey: Scalars['String']['output'];
  bucket: Scalars['String']['output'];
  expiresIn: Scalars['Int']['output'];
  key: Scalars['String']['output'];
  maxBytes: Scalars['ByteCount']['output'];
  originalFileName?: Maybe<Scalars['String']['output']>;
  path: Scalars['String']['output'];
  region: Scalars['String']['output'];
  secretKey: Scalars['String']['output'];
  sessionToken: Scalars['String']['output'];
  status: Scalars['String']['output'];
  store: Scalars['String']['output'];
  uploadContentType?: Maybe<Scalars['String']['output']>;
  uploadFileName: Scalars['String']['output'];
};

/** The input for assigning args to a action. A GraphQL assign is a ROOT by definition — children are created only over the agent socket (AssignRequest, where parent is mandatory) and by server-internal paths like init hooks, so parent/dependency/method are deliberately absent here. */
export type AssignInput = {
  /** The action ID to assign to */
  action?: InputMaybe<Scalars['ID']['input']>;
  /** The hash of the action. This is used to identify the action in the system. */
  actionHash?: InputMaybe<Scalars['ActionHash']['input']>;
  /** The agent ID to assign to when directly assingint to a implementation */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** The args of the task. Its a dictionary of ports and values */
  args: Scalars['Args']['input'];
  /** Whether to capture the task. */
  capture: Scalars['Boolean']['input'];
  /** The dependencies of the task. This maps dependency keys to implementation IDs. */
  dependencies?: InputMaybe<Array<ResolvedDependencyInput>>;
  /** How long the task is expected to take, in seconds. Not set, the implementation's estimate (else an hour) for a scheduled task. */
  durationSeconds?: InputMaybe<Scalars['Int']['input']>;
  /** The hooks of the task. This is used to identify the task in the system. */
  hooks?: InputMaybe<Array<HookInput>>;
  /** The implementation ID to assign to when directly assingint to a implementation */
  implementation?: InputMaybe<Scalars['ID']['input']>;
  /** The interface of the implementation. Only ussable if you also set agent */
  interface?: InputMaybe<Scalars['String']['input']>;
  /** How often the task may be sent again (resumed or restarted) after its agent was lost, before it ends LOST after all. Not set, the server's own limit applies; 0 is never. */
  maxResumes?: InputMaybe<Scalars['Int']['input']>;
  /** Hold the task back until then: it is persisted now but only dispatched once due. A time in the past (or none) dispatches immediately. */
  notBefore?: InputMaybe<Scalars['DateTime']['input']>;
  /** What to do with the task should its agent be lost while it runs: FAIL, RESUME (workflows) or RESTART (idempotent actions). Not set, a workflow resumes from what it recorded and anything else ends LOST. */
  onLost?: InputMaybe<OnLost>;
  /** Whether the work the agents ask for under this task waits for a person: ASK (the default) holds every child an agent assigns until someone approves it, AUTO runs it without asking (auto-mode). Honoured on a root only: a child always takes its parent's. */
  policy?: InputMaybe<TaskPolicy>;
  /** The reference of the task. This is used to identify the task in the system. */
  reference?: InputMaybe<Scalars['String']['input']>;
  /** A scheduled task reminds this long before it starts (an UPCOMING log event its caller and doer see). Not set, 15 minutes; 0 never. */
  remindBeforeSeconds?: InputMaybe<Scalars['Int']['input']>;
  /** The resolution ID to assign to when assining to a implementation with dependencies */
  resolution?: InputMaybe<Scalars['ID']['input']>;
  /** What the task occupies while it runs (e.g. a setup): booked for its time. A booking is scheduling, not enforcement. */
  resources?: InputMaybe<Array<ResourceInput>>;
  /** What to do when something it books is taken and it should run now: NOW_ONLY (the default) refuses, ALLOW_SCHEDULE schedules it at the first time everything is free. */
  schedulePolicy?: InputMaybe<SchedulePolicy>;
  /** The space (in the caller's organization) the run is started in: where a client draws the action's overlay over the placed agents (`Task.space`). Only a UI reads it; nothing runs differently. Honoured on a root only. */
  space?: InputMaybe<Scalars['ID']['input']>;
  /** What the agent's state must hold for the task to run. Refused unless the agent says it tests them, and for a state or path its declaration does not have. */
  stateRequires?: InputMaybe<Array<StateRequirementInput>>;
  /** Whether the task should step. Ie. go to the next breakpoint */
  step?: InputMaybe<Scalars['Boolean']['input']>;
  /** What signals do to this task: hold it, reassign, cancel, interrupt or pause it. More can be added later. */
  triggers?: InputMaybe<Array<TaskTriggerInput>>;
};

export type AssignWidget = {
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
};

/** An assign widget: the UI element used to assign a value to a port, as a discriminated union over `kind`. Only the fields of the chosen kind may be set; see the `*AssignWidgetInput` members. */
export type AssignWidgetInput = {
  /** (STRING) Render as a multi-line paragraph. */
  asParagraph?: InputMaybe<Scalars['Boolean']['input']>;
  /** (CUSTOM) The component's children: a tree of blok nodes under the same rules as its props. Left out of the definition's hash when empty, so a widget without any keeps the hash it has. */
  children?: InputMaybe<Array<ComponentNodeInput>>;
  /** (CUSTOM) The catalog component to render. The port value is in scope as the reserved root `value`. */
  component?: InputMaybe<Scalars['String']['input']>;
  /** (SEARCH, CUSTOM, STATE_CHOICE) The other ports (port paths, `..` traverses children) whose values the query may reference. */
  dependencies?: InputMaybe<Array<Scalars['String']['input']>>;
  /** (STATE_CHOICE) The agent dependency (by key) whose state provides the choices; omitted: the implementing agent's own state. */
  dependency?: InputMaybe<Scalars['String']['input']>;
  /** (CUSTOM, BLOK) Widget to render when the UI has no such component in its catalog. */
  fallback?: InputMaybe<AssignWidgetInput>;
  /** (SEARCH) Filter ports whose values are passed to the query as variables named by their keys. */
  filters?: InputMaybe<Array<ArgPortInput>>;
  /** (SLIDER, CHOICE, STRING, SEARCH, CUSTOM, BLOK, STATE_CHOICE, PROXY) Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which kind of assign widget this is; decides which other fields are read. */
  kind: AssignWidgetKind;
  /** (SLIDER) The maximum value. */
  max?: InputMaybe<Scalars['Float']['input']>;
  /** (SLIDER) The minimum value. */
  min?: InputMaybe<Scalars['Float']['input']>;
  /** (CHOICE, STRING, SEARCH) The placeholder text shown before a choice is made. The choices themselves are the port's `choices`. */
  placeholder?: InputMaybe<Scalars['String']['input']>;
  /** (CUSTOM) Props of the component. value_paths may only reference `value` and `dependencies`; agent calls are not allowed. */
  props?: InputMaybe<Array<ComponentPropInput>>;
  /** (SEARCH) The GraphQL query the ward executes to populate the choices. Must be a single `query` operation declaring `$search: String` and `$values: [ID!]`, plus one variable per filter port key. */
  query?: InputMaybe<Scalars['SearchQuery']['input']>;
  /** (BLOK) The port blok as v2 BSX: one `<Blok kind="port" context="panel">`. It reads the port as `port`, the form's other arguments as `args` and the agents a run would get as `self` and `deps`; it writes `port.value` and calls no agent. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** (STATE_CHOICE) How to read label/description/logo/value out of each state entry; each accessor is a static pointer or a pure call. */
  stateAccessors?: InputMaybe<Array<StateAccessorInput>>;
  /** (STATE_CHOICE) Pure UtilCall returning that pointer dynamically; may reference `state`, `value` and `dependencies`. Mutually exclusive with `state_path`. */
  stateCall?: InputMaybe<UtilCallInput>;
  /** (STATE_CHOICE) Static JSON pointer into the state value that provides the choices. Mutually exclusive with `state_call`. */
  statePath?: InputMaybe<Scalars['String']['input']>;
  /** (SLIDER) The step between selectable values; must be positive. */
  step?: InputMaybe<Scalars['Float']['input']>;
  /** (PROXY) The action to target: an action-dependency key of `target_dependency` when that is set. */
  targetAction?: InputMaybe<Scalars['String']['input']>;
  /** (PROXY) The agent dependency (by key) that provides the targeted action; omitted: the implementing agent itself. */
  targetDependency?: InputMaybe<Scalars['String']['input']>;
  /** (PROXY) The port key on the targeted action. */
  targetPort?: InputMaybe<Scalars['String']['input']>;
  /** (BLOK) The blok language version the source speaks; 2 is the only one. */
  vocab?: InputMaybe<Scalars['Int']['input']>;
  /** (SEARCH) The ward (service) that executes the query. */
  ward?: InputMaybe<Scalars['String']['input']>;
};

export { AssignWidgetKind };

export type AutoResolveInput = {
  implementation: Scalars['ID']['input'];
};

/** The built-in base catalog: the pure operations and control-flow components every UI implements, applied to every definition and blok before any registered UI catalog. Virtual: shipped with the server, not registered, identical in every organization. */
export type BaseCatalog = {
  __typename?: 'BaseCatalog';
  /** The base components: control flow (foreach, if, match, …), named in lowercase. A UI catalog may not redefine them. */
  components: Array<CatalogComponent>;
  /** What the base catalog is for. */
  description?: Maybe<Scalars['String']['output']>;
  /** Always 'base'. */
  name: Scalars['String']['output'];
  /** The base operations, argument order being positional order. */
  operations: Array<CatalogOperation>;
  /** Manifest version; evolves additively. */
  version: Scalars['Int']['output'];
};

/** Pin a shortcut for whoever matches: users, an app, a client, a device, each optional. They cannot unpin it. */
export type BindShortcutInput = {
  /** The identifier of the app to pin it in; every app when not given. */
  app?: InputMaybe<Scalars['String']['input']>;
  /** The `client_id` of the client to pin it in; every client when not given. */
  client?: InputMaybe<Scalars['String']['input']>;
  /** The `device_id` of the device to pin it on; every device when not given. */
  device?: InputMaybe<Scalars['String']['input']>;
  /** The shortcut to pin. */
  shortcut: Scalars['ID']['input'];
  /** The users (their `sub`) to pin the shortcut for, one binding each; every user when not given. */
  users?: InputMaybe<Array<Scalars['ID']['input']>>;
};

/** The input for bouncing an agent. */
export type BlockInput = {
  /** The agent ID to bounce. */
  agent: Scalars['ID']['input'];
  /** The reason for kicking the agent. */
  reason?: InputMaybe<Scalars['String']['input']>;
};

export type Blok = {
  __typename?: 'Blok';
  /** The app whose agents provide this blok; null for a custom blok a user made. A provided blok changes and goes with its agents' registrations and cannot be edited or materialized by hand: fork it. */
  app?: Maybe<App>;
  /** The items this blok is opened for, declared like an action's args and read under `@args.<key>`; empty for a blok that is opened on its own. */
  args: Array<ArgPort>;
  /** The catalogs it needs, as name@version ('ui@1', 'scene@1'). */
  catalogs: Array<Scalars['String']['output']>;
  /** The whole component tree as one JSON value, in the wire spelling (snake_case keys). Unlike `components` it has no depth limit, which a selection set always has. */
  componentTree: Scalars['AnyDefault']['output'];
  /** The typed component tree of this blok. */
  components: Array<ComponentNode>;
  /** What draws it, as its `<Blok context=...>` says. */
  context: ComponentContext;
  creator: User;
  /** What a preview renders it with, mirroring the roots it reads (deps, args, task, queries, subscriptions); null when it declares none. */
  demo?: Maybe<BlokDemo>;
  /** Dependencies that need to be resolved for this blok. */
  dependencies: Array<BlokDependency>;
  description?: Maybe<Scalars['String']['output']>;
  /** The findings of its last write against its catalogs and module, with the blok vocabulary's codes (`catalog.props`, `palette.raw_colour`, ...): warnings only, since an error refuses the write. */
  diagnostics: Array<Diagnostic>;
  /** The model reference this blok decorates, if any. */
  forModel?: Maybe<Scalars['String']['output']>;
  /** The node of `forModel` this blok attaches to; the model's root when null. */
  forNode?: Maybe<Scalars['String']['output']>;
  /** Whether the blok declares a logo of its own (`<logo>`, a child of its `<Blok>`): what lists, pins and tabs draw for it instead of its context's icon. Read it before asking for the tree, which a list never needs otherwise. */
  hasLogo: Scalars['Boolean']['output'];
  /** A SHA-256 of what the blok renders: its component tree (its declarations included), context, language version, catalogs and demo. Two bloks with the same hash draw the same thing, so a client may cache what it rendered under it. */
  hash: Scalars['String']['output'];
  /** The revision this custom blok is at: what an edit names as its `base`. Null for a provided blok, which changes with its agents' registrations instead. */
  head?: Maybe<BlokRevision>;
  /** Whether this blok is an action's own (`Action.bloks`): declared with the action, never listed, materialized or edited on its own. */
  heldByAction: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** Materialized bloks that are instances of this blok, but the ones made for a message. */
  materializedBloks: Array<MaterializedBlok>;
  /** The module (an app's own UI extras) it renders against besides its catalogs. */
  module: Module;
  name: Scalars['String']['output'];
  /** Where this custom blok was installed from (e.g. kabinet's `RepoBlok.origin`); null for one made here. */
  origin?: Maybe<Scalars['String']['output']>;
  /** The hash its origin gave what it draws when it was installed. When the origin's hash differs now, it has an update. */
  originHash?: Maybe<Scalars['String']['output']>;
  /** Whether the caller pinned this blok. */
  pinned: Scalars['Boolean']['output'];
  /** Whether an app's agents provide this blok (see `app`). */
  provided: Scalars['Boolean']['output'];
  /** The agents that currently provide this blok, each through its own materialization. */
  providers: Array<Agent>;
  /** The `<query>` declarations of its tree (derived from it), read as `queries.<key>`. */
  queries: Array<BlokQuery>;
  /** The agents' own bloks this custom blok was remixed from (`remixBlok`, or an edit that made an agent's blok a user's own). Empty for one written from scratch. */
  remixedFrom: Array<MaterializedBlok>;
  /** The `<local>` declarations of its tree as they resolve, each with its node and a kind (a left-out kind inferred from its default, the argument it borrows with `like`, the task argument it is passed to or the control bound to it; ANY when nothing tells). Derived from the tree on every write: what renderers type the locals with, never part of `hash`. */
  resolvedLocals: Array<ResolvedBlokLocal>;
  /** What a person answers through this blok when a task asks with it, declared like an action's returns: the values `blok.answer` hands back. Empty for a blok that answers nothing. */
  returns: Array<ReturnPort>;
  /** The revisions of this custom blok, newest first. An undo is a revision too, so history only grows. */
  revisions: Array<BlokRevision>;
  /** The `<subscription>` declarations of its tree (derived from it), read as `subscriptions.<key>`. */
  subscriptions: Array<BlokSubscription>;
  /** The blok language version it speaks; 2 is the only one. */
  vocab: Scalars['Int']['output'];
};


export type BlokDependenciesArgs = {
  filters?: InputMaybe<BlokDependencyFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type BlokMaterializedBloksArgs = {
  filters?: InputMaybe<MaterializedBlokFilter>;
  ordering?: Array<MaterializedBlokOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type BlokRemixedFromArgs = {
  filters?: InputMaybe<MaterializedBlokFilter>;
  ordering?: Array<MaterializedBlokOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type BlokRevisionsArgs = {
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
};

export type BlokAgentMapping = {
  __typename?: 'BlokAgentMapping';
  agent: Agent;
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  key: Scalars['String']['output'];
  materializedBlok: MaterializedBlok;
  updatedAt: Scalars['DateTime']['output'];
};

/** The input for updating a blok. */
export type BlokAgentMappingInput = {
  agent: Scalars['ID']['input'];
  key: Scalars['String']['input'];
};

/** A port blok as the port's widget: BSX the form draws where the port's control would be. */
export type BlokAssignWidget = AssignWidget & {
  __typename?: 'BlokAssignWidget';
  fallback?: Maybe<AssignWidget>;
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  source: Scalars['String']['output'];
  vocab: Scalars['Int']['output'];
};

/** A port blok as the port's widget: BSX the form draws where the port's control would be. */
export type BlokAssignWidgetInput = {
  /** Widget to render where the UI draws no port bloks; the port's own kind's widget when left out. */
  fallback?: InputMaybe<AssignWidgetInput>;
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** The port blok as v2 BSX: one `<Blok kind="port" context="panel">`. It reads the port as `port`, the form's other arguments as `args` and the agents a run would get as `self` and `deps`; it writes `port.value` and calls no agent. */
  source: Scalars['String']['input'];
  /** The blok language version the source speaks; 2 is the only one. */
  vocab?: Scalars['Int']['input'];
};

/** What a preview renders a blok with, mirroring the roots it reads. */
export type BlokDemo = {
  __typename?: 'BlokDemo';
  args?: Maybe<Scalars['JSONSerializable']['output']>;
  deps?: Maybe<Scalars['JSONSerializable']['output']>;
  queries?: Maybe<Scalars['JSONSerializable']['output']>;
  subscriptions?: Maybe<Scalars['JSONSerializable']['output']>;
  task?: Maybe<Scalars['JSONSerializable']['output']>;
};

/** What a preview renders a blok with, mirroring the roots it reads. */
export type BlokDemoInput = {
  /** What it is opened on. */
  args?: InputMaybe<Scalars['JSONSerializable']['input']>;
  /** Per dependency key (`self` included), its states and tasks: `{self: {arm: {joints: [...]}}}`. */
  deps?: InputMaybe<Scalars['JSONSerializable']['input']>;
  /** Per declared query, the value it answers. */
  queries?: InputMaybe<Scalars['JSONSerializable']['input']>;
  /** Per declared subscription, its value. */
  subscriptions?: InputMaybe<Scalars['JSONSerializable']['input']>;
  /** The task record it is about (task and action bloks, action logos). */
  task?: InputMaybe<Scalars['JSONSerializable']['input']>;
};

/** An agent dependency declared by a blok. */
export type BlokDependency = {
  __typename?: 'BlokDependency';
  /** The named action requirements of this dependency. */
  actionDependencies: Array<ActionDependency>;
  /** Optional filter string to limit which agents can be bound to this dependency based on the app they belong to. The filter string should be in the format 'app_identifier:version' where version can be a specific version or a wildcard '*'. For example, 'my_app:*' would allow any agent belonging to 'my_app' regardless of version, while 'my_app:1.0.0' would only allow agents with that specific version. */
  appFilter?: Maybe<Scalars['String']['output']>;
  /** Whether this dependency is auto resolvable or not. If so we will try to automatically resolve it based on the demands specified in the dependency and the capabilities of the available agents in the system. This is used to identify the demand in the system. Attention if any of the dependencies of this agent dependency is not auto resolvable, this dependency will also not be auto resolvable */
  autoResolvable: Scalars['Boolean']['output'];
  /** The blok that declares this dependency. */
  blok: Blok;
  /** Optional description of the dependency. */
  description?: Maybe<Scalars['String']['output']>;
  /** Unique ID of the dependency. */
  id: Scalars['ID']['output'];
  /** Optional string identifier or tag for reference. */
  key: Scalars['String']['output'];
  /** Maximum number of viable agent instances that can be bound to this dependency. This is used in combination with the auto_resolvable field to determine if a dependency can be automatically resolved. If the number of available agent instances that match the filters is greater than this number, the dependency will not be considered auto resolvable. */
  maxViableInstances?: Maybe<Scalars['Int']['output']>;
  /** Minimum number of viable agent instances required to resolve this dependency. This is used in combination with the auto_resolvable field to determine if a dependency can be automatically resolved. If the number of available agent instances that match the filters is less than this number, the dependency will not be considered auto resolvable. */
  minViableInstances?: Maybe<Scalars['Int']['output']>;
  /** Indicates if the dependency is optional. */
  optional: Scalars['Boolean']['output'];
  /** List of action demands specified in this dependency. */
  singular: Scalars['Boolean']['output'];
  /** The named state requirements of this dependency. */
  stateDependencies: Array<StateDependency>;
  /** Optional filter string to limit which agents can be bound to this dependency based on the version of the app they belong to. The filter string should be in the format 'version' where version can be a specific version or a wildcard '*'. For example, '*' would allow any version, while '1.0.0' would only allow agents with that specific version. */
  versionFilter?: Maybe<Scalars['String']['output']>;
};

export type BlokDependencyFilter = {
  AND?: InputMaybe<BlokDependencyFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<BlokDependencyFilter>;
  OR?: InputMaybe<BlokDependencyFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
};

/** What an edit of a blok did, or with `dryRun` would do. */
export type BlokEdit = {
  __typename?: 'BlokEdit';
  /** Whether anything was written; false for a dry run. */
  applied: Scalars['Boolean']['output'];
  /** The blok the edit landed on: the one edited, or the custom copy of a provided one. An editor of the blok follows it here. */
  blok: Blok;
  /** Non-fatal findings about the new content, e.g. util calls no catalog provides. */
  diagnostics: Array<Diagnostic>;
  /** Whether the blok was provided and the edit made a custom copy of it to land on: `blok` is the copy, and an edit made through a materialization has a new one of it. */
  forked: Scalars['Boolean']['output'];
  /** The materialization that shows the edit: the one it was made through, or the fork's new one. Null for an edit of the blok itself. */
  materializedBlok?: Maybe<MaterializedBlok>;
  /** The new content's locals as its tree resolves them, each with a kind (a left-out kind inferred from its default, the task argument it is passed to or the control bound to it; ANY when nothing tells): what an editor types the locals with before saving, a dry run included. */
  resolvedLocals: Array<ResolvedBlokLocal>;
  /** The revision the blok is at after the edit; null for a dry run. */
  revision?: Maybe<BlokRevision>;
};

/** A way to filter bloks */
export type BlokFilter = {
  AND?: InputMaybe<BlokFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<BlokFilter>;
  OR?: InputMaybe<BlokFilter>;
  /** Only bloks whose args accept at least one of these demand sets (each set as `demands`). One statement, so prefer it to `OR`-ing `demands`. An empty list is ignored; an empty set is an error. */
  anyDemands?: InputMaybe<Array<Array<PortDemandInput>>>;
  /** Only bloks that render in one of these contexts: PANEL and SCENE are interfaces to open, LOGO draws an agent or an action. */
  contexts?: InputMaybe<Array<ComponentContext>>;
  /** Only bloks whose args accept these demands: the bloks an item opens in. Same matching as `ActionFilter.demands`, so a match's `descriptors` are checked against each arg's `requires`. Only `ARGS` demands; a blok without args matches none. */
  demands?: InputMaybe<Array<PortDemandInput>>;
  /** Only bloks installed from an origin (true) or only ones made here (false). */
  hasOrigin?: InputMaybe<Scalars['Boolean']['input']>;
  /** Only bloks whose name starts with this (case-insensitive): the names a new blok would collide with, e.g. `X panel` and `X panel 2` for `X panel`. */
  nameStartsWith?: InputMaybe<Scalars['String']['input']>;
  /** Only bloks installed from one of these origins. */
  origins?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Only bloks the caller pinned (true) or did not (false). */
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  /** Only bloks an app provides (true) or only custom bloks users made (false). */
  provided?: InputMaybe<Scalars['Boolean']['input']>;
  /** Search by name or description (case-insensitive substring). */
  search?: InputMaybe<Scalars['String']['input']>;
};

/** A blok an agent declares (blok language v2). */
export type BlokImplementationInput = {
  /** The items this Blok is opened for, declared like an action's args and read under `args.<key>`. A UI offers the Blok on any item its args accept (`MaterializedBlokFilter.demands`). PANEL bloks only. */
  args?: Array<ArgPortInput>;
  /** The catalog the blok is written for: the address it is published at (`https://arkitekt.live/catalogs/orkestrator/v1`), or the name of one registered in the organization. The base catalog, which every renderer draws, when absent. It is what `module` named before: one of the two is sent, and `module` is kept for an agent on an older spec. */
  catalog?: InputMaybe<Scalars['String']['input']>;
  /** The minor of its catalog the blok needs: the newest `since` among the components and props it uses. */
  catalogMinor?: InputMaybe<Scalars['Int']['input']>;
  /** The catalogs it needs, as name@version ('ui@1', 'scene@1'). */
  catalogs?: Array<Scalars['String']['input']>;
  /** The UI component tree blueprint for this Blok (one root), unless it is sent as its `source`. */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /** What draws it, as its `<Blok context=...>` says (the two must agree): PANEL for panels and dashboards, SCENE for a 3D view (one Scene), LOGO for a logo (one Logo): an agent's, or an action's when its kind is action. A blok sent as its `source` need not say it: it is read off its `<Blok>`. PANEL otherwise. */
  context?: InputMaybe<ComponentContext>;
  /** Whether this Blok is its agent's default for its context. A newly declared default replaces the previous one. */
  default?: Scalars['Boolean']['input'];
  /** What a preview renders it with. */
  demo?: InputMaybe<BlokDemoInput>;
  /** The dependencies required by this Blok: for an agent's blok the one dependency `self`, its demands what the tree reads and calls of it. */
  dependencies?: Array<AgentDependencyInput>;
  /** A human-readable description about this Blok's purpose and functionality. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The model ('sha256:...') this Blok decorates: viewers showing that model offer this Blok at `for_node`. PANEL bloks only. */
  forModel?: InputMaybe<Scalars['String']['input']>;
  /** The node of `for_model` this Blok attaches to; the model's root when absent. */
  forNode?: InputMaybe<Scalars['String']['input']>;
  /** The key of this Blok implementation. */
  key: Scalars['String']['input'];
  /** The module (an app's own unversioned extras, registered by a UI app such as the Orkestrator) the blok renders against besides its catalogs; the Orkestrator's when absent. */
  module?: InputMaybe<Scalars['String']['input']>;
  /** The Blok as v2 BSX, parsed by the server into its component tree. Exactly one of `components` and `source` is sent. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** The blok language version the blok speaks; 2 is the only one. */
  vocab: Scalars['Int']['input'];
};

/** A declared read: one GraphQL query on a service, read as `queries.<key>` (status, value, error, refetching, fetching_more). */
export type BlokQuery = {
  __typename?: 'BlokQuery';
  debounce?: Maybe<Scalars['Int']['output']>;
  document: Scalars['String']['output'];
  key: Scalars['String']['output'];
  more?: Maybe<Scalars['String']['output']>;
  poll?: Maybe<Scalars['Float']['output']>;
  service: Scalars['String']['output'];
  variables: Array<ActionArgument>;
};

/** One state of a custom blok, never changed once written. Every write to a custom blok commits one; the blok is a copy of its head. */
export type BlokRevision = {
  __typename?: 'BlokRevision';
  /** The user it was written as. */
  author?: Maybe<User>;
  blok: Blok;
  /** The catalogs it needs, as name@version ('ui@1', 'scene@1'). */
  catalogs: Array<Scalars['String']['output']>;
  /** The whole component tree as one JSON value, in the wire spelling (snake_case keys). */
  componentTree: Scalars['AnyDefault']['output'];
  /** The typed component tree of this revision. */
  components: Array<ComponentNode>;
  /** sha256 of everything this revision holds, its dependencies included (unlike `hash`). */
  contentHash: Scalars['String']['output'];
  /** The renderer for this revision's root. */
  context: ComponentContext;
  createdAt: Scalars['DateTime']['output'];
  /** What a preview renders it with, mirroring the roots it reads (deps, args, task, queries, subscriptions); null when it declares none. */
  demo?: Maybe<BlokDemo>;
  /** The agent dependencies of this revision. */
  dependencies: Array<RevisionDependency>;
  /** A SHA-256 of what this revision renders, as `Blok.hash` is of the head. */
  hash: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  /** What changed and why, in a sentence. */
  message?: Maybe<Scalars['String']['output']>;
  /** The module this revision renders against. */
  module: Module;
  /** The place of this revision in its blok's history, from 1. */
  number: Scalars['Int']['output'];
  /** The revision this one was made from; null for the first. */
  parent?: Maybe<BlokRevision>;
  /** The `<query>` declarations of its tree (derived from it), read as `queries.<key>`. */
  queries: Array<BlokQuery>;
  /** The `<local>` declarations of its tree as they resolve, each with its node and a kind (a left-out kind inferred from its default, the argument it borrows with `like`, the task argument it is passed to or the control bound to it; ANY when nothing tells). Derived from the tree on every write: what renderers type the locals with, never part of `hash`. */
  resolvedLocals: Array<ResolvedBlokLocal>;
  /** The `<subscription>` declarations of its tree (derived from it), read as `subscriptions.<key>`. */
  subscriptions: Array<BlokSubscription>;
  /** The task that wrote it, e.g. the assistant turn that designed it. */
  task?: Maybe<Task>;
  /** The blok language version it speaks; 2 is the only one. */
  vocab: Scalars['Int']['output'];
};

/** A declared stream: one GraphQL subscription on a service, read as `subscriptions.<key>`. */
export type BlokSubscription = {
  __typename?: 'BlokSubscription';
  debounce?: Maybe<Scalars['Int']['output']>;
  document: Scalars['String']['output'];
  history?: Maybe<Scalars['String']['output']>;
  keep?: Maybe<Scalars['Int']['output']>;
  key: Scalars['String']['output'];
  service: Scalars['String']['output'];
  variables: Array<ActionArgument>;
};

/** A thing (e.g. a setup) a task occupies for its time: scheduling, not enforcement. Its times are its task's. */
export type Booking = {
  __typename?: 'Booking';
  /** Other bookings of the same thing that overlap this one. */
  clashes: Array<Booking>;
  /** When it ends: its task's end, else the later of now and start + duration (an hour when none). */
  end: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** The thing's structure identifier, e.g. @mikro/setup */
  identifier: Scalars['String']['output'];
  /** The thing's id within its structure */
  object: Scalars['String']['output'];
  /** When it starts: its task's notBefore, else its dispatch, else its creation. */
  start: Scalars['DateTime']['output'];
  /** The task that occupies it. */
  task: Task;
};

/** The input for bouncing an agent. */
export type BounceInput = {
  /** The agent ID to bounce. */
  agent: Scalars['ID']['input'];
};

/** The (client, user, organization) identity that requests work. */
export type Caller = {
  __typename?: 'Caller';
  /** The associated client. */
  client: Client;
  /** Unique identifier for the caller. */
  id: Scalars['ID']['output'];
  /** The organization this caller belongs to. */
  organization: Organization;
  /** The associated user. */
  user: User;
};

/** The input for canceling a task. */
export type CancelInput = {
  /** The task ID to cancel */
  task: Scalars['ID']['input'];
};

/** The input for cancelling a probe. Idempotent: cancelling a finished probe is a no-op. */
export type CancelProbeInput = {
  /** The probe ID to cancel */
  probe: Scalars['ID']['input'];
};

/** An argument a catalog operation accepts. */
export type CatalogArgument = {
  __typename?: 'CatalogArgument';
  description?: Maybe<Scalars['String']['output']>;
  key: Scalars['String']['output'];
  port?: Maybe<CatalogPort>;
  required: Scalars['Boolean']['output'];
};

/** An argument a catalog operation accepts. */
export type CatalogArgumentInput = {
  /** Human-readable description of the argument. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The argument key a UtilCall argument must use. */
  key: Scalars['String']['input'];
  /** What it takes; none: open (any value). */
  port?: InputMaybe<CatalogPortInput>;
  /** Whether every call must pass this argument. */
  required?: Scalars['Boolean']['input'];
};

/** A catalog port below another: an item ('...'), a field, a variant, a payload field. */
export type CatalogChildPort = {
  __typename?: 'CatalogChildPort';
  children?: Maybe<Array<CatalogChildPort>>;
  choices?: Maybe<Array<CatalogChoice>>;
  default?: Maybe<Scalars['AnyDefault']['output']>;
  description?: Maybe<Scalars['String']['output']>;
  dimension?: Maybe<Scalars['String']['output']>;
  identifier?: Maybe<Scalars['String']['output']>;
  key: Scalars['String']['output'];
  kind?: Maybe<PortKind>;
  nullable: Scalars['Boolean']['output'];
  proposedUnits?: Maybe<Array<Scalars['String']['output']>>;
  referenceUnit?: Maybe<Scalars['String']['output']>;
  /** The whole port, children at every depth, as a catalog writes it (camelCase, empty fields left out): what a client compares a catalog by. */
  tree: Scalars['JSONSerializable']['output'];
};

/** A catalog port below another: an item ('...'), a field, a variant, a payload field. */
export type CatalogChildPortInput = {
  /** LIST/BINDING: its one item, keyed '...'; DICT/MODEL: its fields; UNION: its variants; CALLBACK: its payload. */
  children?: InputMaybe<Array<CatalogChildPortInput>>;
  /** The values it takes (required for ENUM). */
  choices?: InputMaybe<Array<CatalogChoiceInput>>;
  /** Its default value. */
  default?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** What it is. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** For a QUANTITY: its dimensionality. */
  dimension?: InputMaybe<Scalars['String']['input']>;
  /** STRUCTURE, MEMORY_STRUCTURE, INTERFACE: what it references (`*`: any). */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** Its key (may be `value`). */
  key: Scalars['String']['input'];
  /** Its kind; none: open (any value). */
  kind?: InputMaybe<PortKind>;
  /** Whether it takes null. */
  nullable?: Scalars['Boolean']['input'];
  /** For a QUANTITY: the units offered. */
  proposedUnits?: InputMaybe<Array<Scalars['String']['input']>>;
  /** For a QUANTITY: its reference unit. */
  referenceUnit?: InputMaybe<Scalars['String']['input']>;
};

/** A value a catalog port takes. */
export type CatalogChoice = {
  __typename?: 'CatalogChoice';
  description?: Maybe<Scalars['String']['output']>;
  label?: Maybe<Scalars['String']['output']>;
  value: Scalars['AnyDefault']['output'];
};

/** A value a catalog port takes. */
export type CatalogChoiceInput = {
  /** What it means. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** How it is shown. */
  label?: InputMaybe<Scalars['String']['input']>;
  /** The value (any JSON value fitting the port's kind). */
  value: Scalars['AnyDefault']['input'];
};

/** A component a UI catalog can render. */
export type CatalogComponent = {
  __typename?: 'CatalogComponent';
  acceptsChildren: Scalars['Boolean']['output'];
  catalog?: Maybe<Scalars['String']['output']>;
  childrenContext?: Maybe<ComponentContext>;
  context: ComponentContext;
  description?: Maybe<Scalars['String']['output']>;
  downstreamOf: Array<Scalars['String']['output']>;
  inheritsContext: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  notDownstreamOf: Array<Scalars['String']['output']>;
  props: Array<CatalogProp>;
  textProp?: Maybe<Scalars['String']['output']>;
};

/** A component a UI catalog can render. */
export type CatalogComponentInput = {
  /** Whether ComponentNode.children may be nested under this component. */
  acceptsChildren?: Scalars['Boolean']['input'];
  /** The catalog it belongs to, as name@version (`ui@1`), or the name of the module it is from. */
  catalog?: InputMaybe<Scalars['String']['input']>;
  /** The context in force for this component's children, when it differs from its own: such a component bridges two renderers. */
  childrenContext?: InputMaybe<ComponentContext>;
  /** The context this component may be placed in. */
  context?: ComponentContext;
  /** Human-readable description of the component. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** Component names of which at least one must be an ancestor, at any depth. Empty means no requirement. */
  downstreamOf?: Array<Scalars['String']['input']>;
  /** Whether the component may be placed in any context, taking its parent's for itself and its children (control flow such as foreach or if). Its context is then ignored. */
  inheritsContext?: Scalars['Boolean']['input'];
  /** The component name a ComponentNode.component (or a custom widget's component) must match. */
  name: Scalars['String']['input'];
  /** Component names of which none may be an ancestor. */
  notDownstreamOf?: Array<Scalars['String']['input']>;
  /** The props this component accepts. */
  props?: Array<CatalogPropInput>;
  /** The prop text children fill (`<Button>Go</Button>` sets `label`); none: the component takes no text. */
  textProp?: InputMaybe<Scalars['String']['input']>;
};

/** A pure operation a UI catalog can evaluate for UtilCalls. */
export type CatalogOperation = {
  __typename?: 'CatalogOperation';
  arguments: Array<CatalogArgument>;
  description?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  returns?: Maybe<CatalogPort>;
};

/** A pure operation a UI catalog can evaluate for UtilCalls. */
export type CatalogOperationInput = {
  /** The arguments the operation accepts. */
  arguments?: Array<CatalogArgumentInput>;
  /** Human-readable description of the operation. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The operation name a UtilCall.operation must match. */
  name: Scalars['String']['input'];
  /** What it returns (BOOL for effect and validator calls); none: open. */
  returns?: InputMaybe<CatalogPortInput>;
};

/** The port a catalog types a prop, an operation argument or a result by: an action's port, plus CALLBACK, ASSET and BINDING and the open identifier `*`. No kind: open (any value). */
export type CatalogPort = {
  __typename?: 'CatalogPort';
  children?: Maybe<Array<CatalogChildPort>>;
  choices?: Maybe<Array<CatalogChoice>>;
  default?: Maybe<Scalars['AnyDefault']['output']>;
  dimension?: Maybe<Scalars['String']['output']>;
  identifier?: Maybe<Scalars['String']['output']>;
  kind?: Maybe<PortKind>;
  nullable: Scalars['Boolean']['output'];
  proposedUnits?: Maybe<Array<Scalars['String']['output']>>;
  referenceUnit?: Maybe<Scalars['String']['output']>;
  /** The whole port, children at every depth, as a catalog writes it (camelCase, empty fields left out): what a client compares a catalog by. */
  tree: Scalars['JSONSerializable']['output'];
};

/** The port a catalog types a prop, an operation argument or a result by: an action's port, plus CALLBACK, ASSET and BINDING and the open identifier `*`. No kind: open (any value). */
export type CatalogPortInput = {
  /** LIST/BINDING: its one item, keyed '...'; DICT/MODEL: its fields; UNION: its variants; CALLBACK: its payload. */
  children?: InputMaybe<Array<CatalogChildPortInput>>;
  /** The values it takes (required for ENUM). */
  choices?: InputMaybe<Array<CatalogChoiceInput>>;
  /** Its default value. */
  default?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** For a QUANTITY: its dimensionality. */
  dimension?: InputMaybe<Scalars['String']['input']>;
  /** STRUCTURE, MEMORY_STRUCTURE, INTERFACE: what it references (`*`: any). */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** Its kind; none: open (any value). */
  kind?: InputMaybe<PortKind>;
  /** Whether it takes null. */
  nullable?: Scalars['Boolean']['input'];
  /** For a QUANTITY: the units offered. */
  proposedUnits?: InputMaybe<Array<Scalars['String']['input']>>;
  /** For a QUANTITY: its reference unit. */
  referenceUnit?: InputMaybe<Scalars['String']['input']>;
};

/** A prop a catalog component accepts. */
export type CatalogProp = {
  __typename?: 'CatalogProp';
  description?: Maybe<Scalars['String']['output']>;
  key: Scalars['String']['output'];
  port?: Maybe<CatalogPort>;
  required: Scalars['Boolean']['output'];
  since: Scalars['Int']['output'];
};

/** A prop a catalog component accepts. */
export type CatalogPropInput = {
  /** Human-readable description of the prop. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The prop key a ComponentProp.key must match. */
  key: Scalars['String']['input'];
  /** What it takes; none: open (the language's own props). CALLBACK props hold one task call or one effect; `bind` is a BINDING. */
  port?: InputMaybe<CatalogPortInput>;
  /** Whether every component instance must set this prop. */
  required?: Scalars['Boolean']['input'];
  /** The catalog minor that added it; 0: from the start. */
  since?: Scalars['Int']['input'];
};

export type ChildTaskEvent = {
  __typename?: 'ChildTaskEvent';
  create?: Maybe<TaskChange>;
  update?: Maybe<TaskChange>;
};

export type Choice = {
  __typename?: 'Choice';
  description?: Maybe<Scalars['String']['output']>;
  image?: Maybe<Scalars['String']['output']>;
  label: Scalars['String']['output'];
  value: Scalars['AnyDefault']['output'];
};

/** A dropdown over the port's own `choices`. */
export type ChoiceAssignWidget = AssignWidget & {
  __typename?: 'ChoiceAssignWidget';
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  placeholder?: Maybe<Scalars['String']['output']>;
};

/** A dropdown over the port's `choices`. */
export type ChoiceAssignWidgetInput = {
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** The placeholder text shown before a choice is made. The choices themselves are the port's `choices`. */
  placeholder?: InputMaybe<Scalars['String']['input']>;
};

/**
 *
 * A choice is a value that can be selected in a dropdown.
 *
 * It is composed of a value, a label, and a description. The value is the
 * value that is returned when the choice is selected. The label is the
 * text that is displayed in the dropdown. The description is the text
 * that is displayed when the user hovers over the choice.
 *
 *
 */
export type ChoiceInput = {
  /** The description of the choice. This is the text that is displayed in the UI when the user hovers over the choice */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The image of the choice. This is the image that is displayed in the UI (must be a URL) */
  image?: InputMaybe<Scalars['String']['input']>;
  /** The label of the choice. This is the text that is displayed in the UI */
  label: Scalars['String']['input'];
  /** The value of the choice (any JSON value); must fit the port's kind. This is the value that is returned when the choice is selected */
  value: Scalars['AnyDefault']['input'];
};

/** Displays the label of the port's own `choices` for a returned value. */
export type ChoiceReturnWidget = ReturnWidget & {
  __typename?: 'ChoiceReturnWidget';
  kind: ReturnWidgetKind;
};

/** Displays the port's `choices` label for a returned value. */
export type ChoiceReturnWidgetInput = {
  /** Which member of ReturnWidgetInput this is. Displays the port's `choices`. */
  kind: ReturnWidgetKind;
};

/** Represents a registered OAuth2 client. */
export type Client = {
  __typename?: 'Client';
  /** OAuth2 client ID. */
  clientId: Scalars['String']['output'];
  /** Device associated with the client. */
  device?: Maybe<Device>;
  /** Unique ID of the client. */
  id: Scalars['ID']['output'];
  /** Release associated with the client. */
  release?: Maybe<Release>;
};

/** A way to filter apps */
export type ClientFilter = {
  AND?: InputMaybe<ClientFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ClientFilter>;
  OR?: InputMaybe<ClientFilter>;
  hasImplementationsFor?: InputMaybe<Array<Scalars['ActionHash']['input']>>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  interface?: InputMaybe<StrFilterLookup>;
  mine?: InputMaybe<Scalars['Boolean']['input']>;
  /** Search by OAuth client id, name, app identifier, release version or device id (case-insensitive substring). */
  search?: InputMaybe<Scalars['String']['input']>;
};

/** A way to order apps */
export type ClientOrder =
  { definedAt: Ordering; };

/** What a guest granted it sees of the organization: the objects put in it, and what is part of them. */
export type Collaboration = {
  __typename?: 'Collaboration';
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** How many objects are in the collaboration: all of them, or (`brought`) only those put in by hand (false) or only those that came along with one (true) */
  itemCount: Scalars['Int']['output'];
  /** What is in the collaboration, oldest first; what is part of these is in it too. `brought` keeps what was put in by hand (false) or only what came along with it (true) */
  items: Array<CollaborationItem>;
  /** The collaboration's key across the hub: what lok grants, and what names it in every service */
  key: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};


/** What a guest granted it sees of the organization: the objects put in it, and what is part of them. */
export type CollaborationItemCountArgs = {
  brought?: InputMaybe<Scalars['Boolean']['input']>;
};


/** What a guest granted it sees of the organization: the objects put in it, and what is part of them. */
export type CollaborationItemsArgs = {
  brought?: InputMaybe<Scalars['Boolean']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** One object in a collaboration: put there, or brought along with one that needs it to be seen. */
export type CollaborationItem = {
  __typename?: 'CollaborationItem';
  addedAt: Scalars['DateTime']['output'];
  /** Whether it is in the collaboration only as what another object in it needs to be seen */
  brought: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** The structure the object is known by across the hub: @mikro/scene */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The object's id, in its structure */
  objectId: Scalars['String']['output'];
};

/** An object to put in, or take out of, a collaboration */
export type CollaborationObjectInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** The structure the object is known by: @mikro/scene */
  identifier: Scalars['String']['input'];
  /** The collaboration's name, kept here when this is the first thing put in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** The object's id */
  object: Scalars['ID']['input'];
};

/** An object, by its structure and id */
export type CollaborationObjectRef = {
  /** The structure the object is known by: @mikro/scene */
  identifier: Scalars['String']['input'];
  /** The object's id */
  object: Scalars['ID']['input'];
};

/** How many collaborations the organization has (a guest: theirs), and how much is in them */
export type CollaborationStats = {
  __typename?: 'CollaborationStats';
  /** How many collaborations */
  count: Scalars['Int']['output'];
  /** How many objects are in them altogether, brought along ones included */
  itemCount: Scalars['Int']['output'];
};

/** The input for collecting a shelved item in a drawer. */
export type CollectInput = {
  /** The drawers to collect: each an ID or a resource ID (as agent-minted drawers are referenced), within the caller's organization */
  drawers: Array<Scalars['ID']['input']>;
};

/** A grouping of actions. */
export type Collection = {
  __typename?: 'Collection';
  /** Actions included in this collection. */
  actions: Array<Action>;
  /** Collection ID. */
  id: Scalars['ID']['output'];
  /** Name of the collection. */
  name: Scalars['String']['output'];
};


/** A grouping of actions. */
export type CollectionActionsArgs = {
  filters?: InputMaybe<ActionFilter>;
  ordering?: Array<ActionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** Finish a task in your inbox with the action's returns. */
export type CompleteHumanTaskInput = {
  returns?: InputMaybe<Scalars['Args']['input']>;
  task: Scalars['ID']['input'];
};

/** What draws a blok, as its `<Blok context=...>` says, and the renderer a catalog component lives in: PANEL (panels, dashboards, popouts), SCENE (a 3D view) or LOGO (an SVG drawing: an agent's logo, or an action's when the blok's kind is action). */
export enum ComponentContext {
  Logo = 'LOGO',
  Panel = 'PANEL',
  Scene = 'SCENE'
}

/** An abstract structural visual element inside a Blok blueprint manifest. */
export type ComponentNode = {
  __typename?: 'ComponentNode';
  children?: Maybe<Array<ComponentNode>>;
  component: Scalars['String']['output'];
  id: Scalars['String']['output'];
  props?: Maybe<Array<ComponentProp>>;
};

/** A node of a blok tree (blok language v2). */
export type ComponentNodeInput = {
  /** Its children, in order. */
  children?: InputMaybe<Array<ComponentNodeInput>>;
  /** The catalog component (`Button`) or language component (`if`, `foreach`, `suspense`). */
  component: Scalars['String']['input'];
  /** An explicit id, or one derived from the node's place (`Card[0]/Button[1]`); unique in the tree. */
  id: Scalars['String']['input'];
  /** The collection of static values, state pointers, or action endpoints assigned to this component. */
  props?: InputMaybe<Array<ComponentPropInput>>;
};

/** One prop of a component node: a literal, a path, a function call, a task call (named by `declaresValue`), an effect, or nothing (null). */
export type ComponentProp = {
  __typename?: 'ComponentProp';
  agentCall?: Maybe<AgentCall>;
  declaresValue?: Maybe<Scalars['String']['output']>;
  dynamicValue?: Maybe<DynamicValue>;
  key: Scalars['String']['output'];
  staticValue?: Maybe<Scalars['JSONSerializable']['output']>;
  utilCall?: Maybe<UtilCall>;
};

/** One prop of a component node: a literal, a path, a function call, a task call (named by `declaresValue`), an effect (`query.refetch`, `query.fetch_more`, `ui.copy`, `task.answer`), or nothing (null). */
export type ComponentPropInput = {
  /** A task call: a callback's one thing. */
  agentCall?: InputMaybe<AgentProbeInput>;
  /** The name a task call writes its record to (`... into move`), or the loop variable of a `foreach` (its `let`). */
  declaresValue?: InputMaybe<Scalars['String']['input']>;
  /** A path the prop reads. */
  dynamicValue?: InputMaybe<DynamicValueInput>;
  /** The prop key name matching the target UI catalog constraint. */
  key: Scalars['String']['input'];
  /** A JSON literal: a string, number, bool, list or object. */
  staticValue?: InputMaybe<Scalars['JSONSerializable']['input']>;
  /** A function the prop's value is, or in a callback the effect it runs (ui.copy, task.answer, query.refetch, query.fetch_more). */
  utilCall?: InputMaybe<UtilCallInput>;
};

/** Record an asset that was uploaded with a grant from `requestAssetUpload`. */
export type CreateAssetInput = {
  /** The reference the uploaded bytes must hash to. */
  ref: Scalars['String']['input'];
  /** The store the grant was issued for. */
  store: Scalars['MediaLike']['input'];
};

/** The input for creating a blok. */
export type CreateBlokInput = {
  /** The catalogs it needs, as name@version ('ui@1'). */
  catalogs?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The schema of the blok. This can be used to validate the blok input and output. */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /** What draws it, as its `<Blok context=...>` says (the two must agree): PANEL, SCENE or LOGO. A blok created without a tree says it here. */
  context?: InputMaybe<ComponentContext>;
  /** What a preview renders it with. */
  demo?: InputMaybe<BlokDemoInput>;
  /** The dependencies of the blok. This is used to identify the blok in the system. */
  dependencies?: InputMaybe<Array<AgentDependencyInput>>;
  /** The description of the blok. This can described the blok and its purpose. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The model ('sha256:...') this blok decorates. PANEL bloks only. */
  forModel?: InputMaybe<Scalars['String']['input']>;
  /** The node of `for_model` this blok attaches to; the model's root when absent. */
  forNode?: InputMaybe<Scalars['String']['input']>;
  /** The module (an app's own unversioned UI extras, by name in the caller's organization) the blok renders against besides its catalogs; the Orkestrator's when absent. */
  module?: InputMaybe<Scalars['String']['input']>;
  /** The name of the Blok, used for identification in the system. */
  name: Scalars['String']['input'];
  /** Where the blok is installed from (kabinet's `RepoBlok.origin`). A blok of the same origin is updated in place instead of matched by name. */
  origin?: InputMaybe<Scalars['String']['input']>;
  /** The hash its origin gives what it draws, kept to tell when the origin has an update. */
  originHash?: InputMaybe<Scalars['String']['input']>;
  /** The blok as v2 BSX, which the server parses into `components`: send one of the two. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** The blok language version the blok speaks; 2 is the only one. */
  vocab: Scalars['Int']['input'];
};

/** Deploy a higher-order implementation: a wrapper onto the agent of the implementation it wraps. */
export type CreateHigherOrderImplementationInput = {
  /** Projection config: bound params + arg/dependency/return maps (see Implementation.higher_order_config). */
  config?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** The wrapper's typed contract, derived by the caller. */
  definition: DefinitionInput;
  /** Dependencies the wrapper declares, for a dependency_map sourcing 'from: caller'. */
  dependencies?: InputMaybe<Array<AgentDependencyInput>>;
  /** The wrapper's interface, unique on that agent (e.g. 'flow:123'). */
  interface: Scalars['String']['input'];
  /** The implementation to wrap; its agent hosts the wrapper. */
  lower: Scalars['ID']['input'];
};

/** Create a schedule. Give exactly one of intervalSeconds or cron; pin an agent with agent + interface, or leave both empty to resolve one per run. */
export type CreateScheduleInput = {
  action: Scalars['ID']['input'];
  agent?: InputMaybe<Scalars['ID']['input']>;
  args?: InputMaybe<Scalars['Args']['input']>;
  /** Run slots missed while takt was down or a run was open, late and in order, instead of skipping them. */
  catchUp?: Scalars['Boolean']['input'];
  cron?: InputMaybe<Scalars['String']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  enabled?: Scalars['Boolean']['input'];
  /** No run is planned after this moment. */
  endsAt?: InputMaybe<Scalars['DateTime']['input']>;
  ephemeralRuns?: Scalars['Boolean']['input'];
  interface?: InputMaybe<Scalars['String']['input']>;
  intervalSeconds?: InputMaybe<Scalars['Int']['input']>;
  /** No run is planned once it created this many. */
  maxRuns?: InputMaybe<Scalars['Int']['input']>;
  name: Scalars['String']['input'];
  /** Whether a run may start while the previous one is open. */
  overlap?: ScheduleOverlap;
  /** The policy of every run it creates: ASK (the default) holds a child an agent asks for until a person approves it; AUTO runs it unattended. */
  policy?: TaskPolicy;
  timezone?: Scalars['String']['input'];
};

/** The input for creating a shortcut. */
export type CreateShortcutInput = {
  /** The action ID to create a shortcut for */
  action: Scalars['ID']['input'];
  /** Pin the shortcut to this agent (with `interface`): it then runs there. What a shortcut to a stateful action needs to run without asking. */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Whether to allow quick shortcuts. Quick shorts are shortcuts that can be autorun without scpeific assignment */
  allowQuick?: Scalars['Boolean']['input'];
  /** The arguments to pre-pass to the shortcut. This is used to identify the shortcut in the system. */
  args: Scalars['Args']['input'];
  /** The bind number of the shortcut. This is used to identify the shortcut in the system. */
  bindNumber?: InputMaybe<Scalars['Int']['input']>;
  /** Pin the new shortcut for whoever these match (admins only). */
  bindings?: InputMaybe<ShortcutBindingsInput>;
  /** The description of the shortcut.This can described the shortcut and its purpose. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The implementation interface on the pinned agent. */
  interface?: InputMaybe<Scalars['String']['input']>;
  /** The name of the shortcut. This is used to identify the shortcut in the system. */
  name: Scalars['String']['input'];
  /** The toolbox ID to create the shortcut in. If not provided, the shortcut will be created in the default toolbox. */
  toolbox?: InputMaybe<Scalars['ID']['input']>;
  /** Whether when running the short the returns should be used further. Allows to create mini pipelines */
  useReturns?: Scalars['Boolean']['input'];
};

/** Declare that one action tests another. */
export type CreateTestCaseInput = {
  /** The action under test. */
  action: Scalars['ID']['input'];
  description?: InputMaybe<Scalars['String']['input']>;
  /** Measures performance rather than correctness. */
  isBenchmark?: Scalars['Boolean']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  /** The action that performs the test. */
  tester: Scalars['ID']['input'];
};

/** Record one run of a test case. */
export type CreateTestResultInput = {
  case: Scalars['ID']['input'];
  /** The implementation under test. */
  implementation: Scalars['ID']['input'];
  passed: Scalars['Boolean']['input'];
  /** What the test produced, as JSON. */
  result?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** The implementation that ran the test. */
  tester: Scalars['ID']['input'];
};

/** Create a trigger: on a signal of `kind` for `identifier` whose descriptors satisfy `conditions` (and the port's own requires), run `action` with the object in `port`. */
export type CreateTriggerInput = {
  action: Scalars['ID']['input'];
  agent?: InputMaybe<Scalars['ID']['input']>;
  args?: InputMaybe<Scalars['Args']['input']>;
  conditions?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** Fire at most once per object within this many seconds: the first signal fires, later ones are rejected. */
  debounceSeconds?: InputMaybe<Scalars['Int']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  enabled?: Scalars['Boolean']['input'];
  /** Nothing fires after this moment. */
  endsAt?: InputMaybe<Scalars['DateTime']['input']>;
  identifier: Scalars['String']['input'];
  interface?: InputMaybe<Scalars['String']['input']>;
  kind: SignalKind;
  /** Nothing fires once it created this many runs. */
  maxRuns?: InputMaybe<Scalars['Int']['input']>;
  name: Scalars['String']['input'];
  /** The policy of every run it fires: ASK (the default) holds a child an agent asks for until a person approves it; AUTO runs it unattended. */
  policy?: TaskPolicy;
  port: Scalars['String']['input'];
};

/** A catalog component rendered as the port's widget. */
export type CustomAssignWidget = AssignWidget & {
  __typename?: 'CustomAssignWidget';
  children?: Maybe<Scalars['AnyDefault']['output']>;
  component: Scalars['String']['output'];
  dependencies?: Maybe<Array<Scalars['String']['output']>>;
  fallback?: Maybe<AssignWidget>;
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  props?: Maybe<Array<ComponentProp>>;
};

/** A catalog component rendered as the port's widget. */
export type CustomAssignWidgetInput = {
  /** The component's children: a tree of blok nodes under the same rules as its props. Left out of the definition's hash when empty, so a widget without any keeps the hash it has. */
  children?: InputMaybe<Array<ComponentNodeInput>>;
  /** The catalog component to render. The port value is in scope as the reserved root `value`. */
  component: Scalars['String']['input'];
  /** The other ports (port paths, `..` traverses children) whose values the props may reference. */
  dependencies?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Widget to render when the UI has no such component in its catalog. */
  fallback?: InputMaybe<AssignWidgetInput>;
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** Props of the component. value_paths may only reference `value` and `dependencies`; agent calls are not allowed. */
  props?: InputMaybe<Array<ComponentPropInput>>;
};

/** An effect whose behaviour is entirely defined by its call. */
export type CustomEffect = Effect & {
  __typename?: 'CustomEffect';
  call: UtilCall;
  /** The full call tree as raw JSON, so deep trees are not truncated by fragment depth. */
  callJson: Scalars['JSONSerializable']['output'];
  dependencies: Array<Scalars['String']['output']>;
  kind: EffectKind;
  source?: Maybe<Scalars['String']['output']>;
};

/** A catalog component rendered for a returned value. */
export type CustomReturnWidget = ReturnWidget & {
  __typename?: 'CustomReturnWidget';
  component: Scalars['String']['output'];
  kind: ReturnWidgetKind;
  props?: Maybe<Array<ComponentProp>>;
};

/** A catalog component rendered for a returned value. */
export type CustomReturnWidgetInput = {
  /** The catalog component to render. The returned value is in scope as the reserved root `value`. */
  component: Scalars['String']['input'];
  /** Which member of ReturnWidgetInput this is. */
  kind: ReturnWidgetKind;
  /** Props of the component; value_paths may only reference `value`, agent calls are not allowed. */
  props?: InputMaybe<Array<ComponentPropInput>>;
};

/** The input for deciding a held task. */
export type DecideInput = {
  /** What the person says with the decision. A child gets it as its Assign's message; a task's own hold gets it back. */
  answer?: InputMaybe<Scalars['String']['input']>;
  /** Approve (the child runs; a task's own hold carries on approved) or deny (the child ends DENIED without running; a task's own hold carries on denied) */
  approved: Scalars['Boolean']['input'];
  /** Keep the approval as an allowance on the user's auto list, so the action is not asked for again: for the rest of this run (RUN), whenever the same action asks (ASKER), or whoever asks (ALWAYS). Only the approval of a child an agent asked for takes it. What else of the run waits for the same answer is released. */
  remember?: InputMaybe<HoldRemember>;
  /** The held task: a child an agent asked for, or a task that holds itself */
  task: Scalars['ID']['input'];
  /** The answer through the blok a task asks with (a hold on a blok), by the blok's returns, and checked against them. Only an approved ask takes them. */
  values?: InputMaybe<Scalars['Args']['input']>;
};

/** Turn down a task in your inbox. */
export type DeclineHumanTaskInput = {
  reason?: InputMaybe<Scalars['String']['input']>;
  task: Scalars['ID']['input'];
};

/**
 * A definition
 *
 *     Definitions are the building implementation for Actions and provide the
 *     information needed to create a action. They are primarly composed of a name,
 *     a description, and a list of ports.
 *
 *     Definitions provide a protocol of input and output, and do not contain
 *     any information about the actual implementation of the action ( this is handled
 *     by a implementation that implements a action).
 *
 *
 */
export type DefinitionInput = {
  /** Whether the action may be invoked as a probe: zero persistence, redis-held state, no history/replay/recovery. Only actions declaring this are callable via the call mutation. */
  allowProbe?: Scalars['Boolean']['input'];
  /** The args of the definition. This is the input ports of the definition */
  args?: Array<ArgPortInput>;
  /** The action's own bloks, at most one per context: how a client shows a run of it (PANEL in a task panel, SCENE a 3D view, as a `Space` placing the run's dependencies). They name devices only by the action's dependency keys. Not part of the action's hash. */
  bloks?: Array<ActionBlokInput>;
  /** Names of the UI catalogs that extend the base catalog (`base@1`, always applied) for this definition's effect and validator calls. Unknown names yield an unknown_catalog warning; conflicting operation definitions across catalogs are a registration error. */
  catalogs?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The collections of the definition. This is used to group definitions together in the UI */
  collections?: Array<Scalars['String']['input']>;
  /** The description of the definition. This is the text that is displayed in the UI */
  description?: InputMaybe<Scalars['String']['input']>;
  /** Whether the action is idempotent: safe to run multiple times with the same args without changing the outcome — on ambiguous executor loss it may be freely re-dispatched. */
  idempotent?: Scalars['Boolean']['input'];
  /** Whether the definition is a dev definition or not. If the definition is a dev definition, it can be used to create a dev action. If the definition is not a dev definition, it cannot be used to create a dev action */
  isDev?: Scalars['Boolean']['input'];
  /** The actions this definition is a test for, each identified by hash or by (app, key, version). */
  isTestFor?: Array<TestTargetInput>;
  /** The key of the definition. This is used to uniquely identify the definition */
  key: Scalars['String']['input'];
  /** The kind of the definition. This is the type of the definition. Can be either a function or a generator */
  kind: ActionKind;
  /** The name of the actions. This is used to uniquely identify the definition */
  name: Scalars['String']['input'];
  /** The port groups of the definition. This is used to group ports together in the UI */
  portGroups?: Array<PortGroupInput>;
  /** Where the action means to hook in (`on_scene_annotation`): hints a caller filters on, stored beside the protocols the server infers. Not a contract, and not part of the action's hash. */
  protocols?: Array<Scalars['String']['input']>;
  /** Whether the action is pure: same args always produce the same result and no side effects — its results are replayable/cacheable. Implies idempotent. Incompatible with stateful and with IRREVERSIBLE effects. */
  pure?: Scalars['Boolean']['input'];
  /** The returns of the definition. This is the output ports of the definition */
  returns?: Array<ReturnPortInput>;
  /** Whether the definition is stateful or not. If the definition is stateful, it can be used to create a stateful action. If the definition is not stateful, it cannot be used to create a stateful action */
  stateful?: Scalars['Boolean']['input'];
  /** The version of the definition. This is used to differentiate if the underyling algorithm has changed, i.e we would expect different results for the same input */
  version: Scalars['String']['input'];
};

export type DeleteAgentInput = {
  /** The ID of the agent to delete. This is used to identify the agent in the system. */
  id: Scalars['ID']['input'];
};

/** The input for updating a blok. */
export type DeleteBlokInput = {
  /** The blok ID to delete. This is used to identify the blok in the system. */
  id: Scalars['ID']['input'];
};

/** The input for deleting a implementation. */
export type DeleteImplementationInput = {
  /** The implementation ID to delete. This is used to identify the implementation in the system. */
  implementation: Scalars['ID']['input'];
};

/** Input for deleting a materialized blok. */
export type DeleteMaterializedBlokInput = {
  /** The ID of the materialized blok to delete. */
  id: Scalars['ID']['input'];
};

/** The input for deleting a shortcut. */
export type DeleteShortcutInput = {
  /** The shortcut ID to delete. This is used to identify the shortcut in the system. */
  id: Scalars['ID']['input'];
};

export enum DemandKind {
  Args = 'ARGS',
  Returns = 'RETURNS'
}

/** Represents a dependency between implementations and actions. */
export type Dependency = {
  __typename?: 'Dependency';
  /** The named action requirements of this dependency. */
  actionDependencies: Array<ActionDependency>;
  /** Optional filter string to limit which agents can be bound to this dependency based on the app they belong to. The filter string should be in the format 'app_identifier:version' where version can be a specific version or a wildcard '*'. For example, 'my_app:*' would allow any agent belonging to 'my_app' regardless of version, while 'my_app:1.0.0' would only allow agents with that specific version. */
  appFilter?: Maybe<Scalars['String']['output']>;
  /** Whether this dependency is auto resolvable or not. If so we will try to automatically resolve it based on the demands specified in the dependency and the capabilities of the available agents in the system. This is used to identify the demand in the system. Attention if any of the dependencies of this agent dependency is not auto resolvable, this dependency will also not be auto resolvable */
  autoResolvable: Scalars['Boolean']['output'];
  /** Optional description of the dependency. */
  description?: Maybe<Scalars['String']['output']>;
  /** Unique ID of the dependency. */
  id: Scalars['ID']['output'];
  /** The implementation this dependency belongs to. */
  implementation: Implementation;
  /** Optional string identifier or tag for reference. */
  key: Scalars['String']['output'];
  /** Maximum number of viable agent instances that can be bound to this dependency. This is used in combination with the auto_resolvable field to determine if a dependency can be automatically resolved. If the number of available agent instances that match the filters is greater than this number, the dependency will not be considered auto resolvable. */
  maxViableInstances?: Maybe<Scalars['Int']['output']>;
  /** Minimum number of viable agent instances required to resolve this dependency. This is used in combination with the auto_resolvable field to determine if a dependency can be automatically resolved. If the number of available agent instances that match the filters is less than this number, the dependency will not be considered auto resolvable. */
  minViableInstances?: Maybe<Scalars['Int']['output']>;
  /** Indicates if the dependency is optional. */
  optional: Scalars['Boolean']['output'];
  /** List of action demands specified in this dependency. */
  singular: Scalars['Boolean']['output'];
  /** The named state requirements of this dependency. */
  stateDependencies: Array<StateDependency>;
  /** Optional filter string to limit which agents can be bound to this dependency based on the version of the app they belong to. The filter string should be in the format 'version' where version can be a specific version or a wildcard '*'. For example, '*' would allow any version, while '1.0.0' would only allow agents with that specific version. */
  versionFilter?: Maybe<Scalars['String']['output']>;
};

export type DependencyFilter = {
  AND?: InputMaybe<DependencyFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<DependencyFilter>;
  OR?: InputMaybe<DependencyFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
};

/** What assigning an implementation would bind: its dependency tree, resolved without assigning. */
export type DependencyTree = {
  __typename?: 'DependencyTree';
  /** The implementation's dependencies, each with the agents it would bind and, below those, their own. */
  dependencies: Array<ResolvedAgentDependency>;
  /** Whether an assign with these overwrites would go through: nothing in the tree is unmet. */
  satisfied: Scalars['Boolean']['output'];
};

/** An assign's dependencies, to resolve without assigning. */
export type DependencyTreeInput = {
  /** The overwrites the assign would carry. */
  dependencies?: InputMaybe<Array<ResolvedDependencyInput>>;
  /** The implementation an assign would target. */
  implementation: Scalars['ID']['input'];
};

/** A single runtime descriptor key/value pair carried by a candidate object. */
export type DescriptorInput = {
  /** The descriptor key, e.g. 'axes'. */
  key: Scalars['String']['input'];
  /** The descriptor value. Any JSON-serializable value. */
  value: Scalars['Arg']['input'];
};

export { DescriptorOperator };

/** Represents a device assigned to users within an organization. */
export type Device = {
  __typename?: 'Device';
  /** The device identifier. */
  deviceId: Scalars['ID']['output'];
  /** Unique ID of the device. */
  id: Scalars['ID']['output'];
};

/** A non-fatal registration finding, e.g. a validator call naming an operation neither the base catalog nor the named catalog provides. */
export type Diagnostic = {
  __typename?: 'Diagnostic';
  code: Scalars['String']['output'];
  level: DiagnosticLevel;
  message: Scalars['String']['output'];
  path?: Maybe<Scalars['String']['output']>;
};

/** Severity of a finding on a blok or a definition, as the blok vocabulary's diagnostic table levels it. An ERROR refuses a write, so only a blok rewritten by a migration (blok language v2) stores one; everything registered or written since stores WARNINGs. */
export enum DiagnosticLevel {
  Error = 'ERROR',
  Warning = 'WARNING'
}

/** Take on a dependency yourself ("Do it myself"). */
export type DoItMyselfInput = {
  dependency: Scalars['ID']['input'];
};

/** A bound state pointer referencing a variable inside a Blok state instance. */
export type DynamicValue = {
  __typename?: 'DynamicValue';
  literal?: Maybe<Scalars['String']['output']>;
  path?: Maybe<Scalars['String']['output']>;
};

/** A bound state pointer referencing a variable inside a Blok state instance. */
export type DynamicValueInput = {
  /** A static fallback literal value (serialized string or JSON primitive) used when `path` does not resolve. */
  literal?: InputMaybe<Scalars['String']['input']>;
  /** The path the prop reads: a root (`self`, `deps`, `args`, `task`, `queries`, `subscriptions`, `viewer`, `then`, `event`, `error`), a local, a loop variable or a record, and what follows it. */
  path?: InputMaybe<Scalars['String']['input']>;
};

/** Edit a blok, on it or through a materialization of it (and its bindings there), as one new revision. */
export type EditBlokInput = {
  /** Bindings on `materialized_blok`, by dependency key, over the ones it has. Bindings of keys the edit removes go. Refused with `blok`: a blok binds no agents, its materializations do. */
  agentMappings?: InputMaybe<Array<MappedAgentInput>>;
  /** The full list of the items the blok is opened for, read under `args.<key>` (html bloks only). Kept when omitted; an empty list removes them. */
  args?: InputMaybe<Array<ArgPortInput>>;
  /** The revision the edit starts from. It must still be the blok's head, or the edit is refused. Required for a custom blok; a provided blok has no revisions and is forked. */
  base?: InputMaybe<Scalars['ID']['input']>;
  /** The blok to edit, as an editor of the blok itself does. Send it or `materialized_blok`, not both. */
  blok?: InputMaybe<Scalars['ID']['input']>;
  /** The full list of the catalogs it needs. Kept when omitted; an empty list removes them. */
  catalogs?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The full component tree. Kept when omitted. */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /** What a preview renders it with. Kept when omitted. */
  demo?: InputMaybe<BlokDemoInput>;
  /** The full list of agent dependencies. Kept when omitted; keys not listed are removed. */
  dependencies?: InputMaybe<Array<AgentDependencyInput>>;
  /** Check everything and return the findings, keeping nothing. Off when omitted. */
  dryRun?: InputMaybe<Scalars['Boolean']['input']>;
  /** The materialization the edit is made through, which also takes `agent_mappings`. Send it or `blok`, not both. */
  materializedBlok?: InputMaybe<Scalars['ID']['input']>;
  /** What changed and why, in a sentence; kept with the revision. */
  message?: InputMaybe<Scalars['String']['input']>;
  /** Name of the module (in the caller's organization) the blok renders against. Kept when omitted. */
  module?: InputMaybe<Scalars['String']['input']>;
  /** The full component tree as BSX, which the server parses: send it or `components`, not both. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** The task making the edit (one the caller's agent runs), kept with the revision. */
  task?: InputMaybe<Scalars['ID']['input']>;
  /** The blok language version the edit is written in; 2 when omitted, the only one. */
  vocab?: InputMaybe<Scalars['Int']['input']>;
};

export type Effect = {
  call: UtilCall;
  /** The full call tree as raw JSON, so deep trees are not truncated by fragment depth. */
  callJson: Scalars['JSONSerializable']['output'];
  dependencies: Array<Scalars['String']['output']>;
  kind: EffectKind;
  source?: Maybe<Scalars['String']['output']>;
};

/**
 *
 *     An effect is a way to modify a port based on a condition. For example,
 *     you could have an effect that hides the port if another port meets a condition,
 *     e.g. when the user selects a certain option in a dropdown, another port is hidden.
 *
 *     The condition is a pure blok UtilCall (`call`) evaluated client-side against the
 *     catalog; it must return a boolean deciding whether the effect applies. `dependencies`
 *     is the authoritative list of other ports the call may reference (plus `value` for the
 *     port's own value).
 *
 */
export type EffectInput = {
  /** The pure blok UtilCall, evaluated client-side against the catalog, that decides whether the effect applies. It must return a boolean. Argument value_paths may only reference names listed in `dependencies`, plus `value` for the port's own value. */
  call: UtilCallInput;
  /** The form-field subscription list of the effect: the keys of the other ports whose values the call may reference. This list is authoritative: a value_path in the call may only reference these names (plus `value` for the port's own value). Use the .. syntax to traverse the tree of ports, e.g. 'foo..bar' for the child 'bar' of port 'foo'. */
  dependencies?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Whether to fade out the port when the effect is applied (if it is a hide effect) */
  fade?: InputMaybe<Scalars['Boolean']['input']>;
  /** The kind of the effect. Can be either message, hide or custom */
  kind: EffectKind;
  /** The message to display when the effect is applied (if it is a message effect) */
  message?: InputMaybe<Scalars['String']['input']>;
  /** The authoring expression the call was compiled from (informational; never parsed or validated by the server). */
  source?: InputMaybe<Scalars['String']['input']>;
};

export { EffectKind };

/** What running an implementation again would do to the world. Purely informational: shown to whoever decides about a lost task. */
export enum Effects {
  Irreversible = 'IRREVERSIBLE',
  None = 'NONE',
  Repeatable = 'REPEATABLE',
  Unknown = 'UNKNOWN'
}

/** A formula for how long an implementation runs, in seconds. The action query filters and sorts by it. */
export type EstimatedRuntime = {
  __typename?: 'EstimatedRuntime';
  /** The pure blok call: arithmetic over args/<port>/<descriptor key> of one structure argument and agent/<hardware>. */
  callJson: Scalars['JSONSerializable']['output'];
  /** The formula as its author wrote it. */
  source?: Maybe<Scalars['String']['output']>;
  /** A richer call for the form, which only the frontend evaluates: any pure function, over args/<port>, args/<port>/<descriptor key> and agent/<hardware>. */
  uiCallJson?: Maybe<Scalars['JSONSerializable']['output']>;
  /** That formula as its author wrote it. */
  uiSource?: Maybe<Scalars['String']['output']>;
};

/** One object an action's estimate is computed for. */
export type EstimatedRuntimeFilterInput = {
  /** What the object says of itself, as for `objectDemands`. */
  descriptors: Array<DescriptorInput>;
  /** The object's structure. */
  identifier: Scalars['String']['input'];
  /** Leave out actions known to take longer than this many seconds. */
  lte?: InputMaybe<Scalars['Float']['input']>;
};

/** A formula for how long an implementation runs, in seconds, that the action query filters and sorts by. */
export type EstimatedRuntimeInput = {
  /** The pure blok UtilCall giving seconds, which the server compiles and the frontend evaluates: arithmetic over args/<port>/<descriptor key> of one structure argument and agent/<hardware>. */
  call: UtilCallInput;
  /** The formula as its author wrote it (informational; never parsed or evaluated by the server). */
  source?: InputMaybe<Scalars['String']['input']>;
  /** A richer formula for the form, which only the frontend evaluates: any pure function, over args/<port>, args/<port>/<descriptor key> and agent/<hardware>. */
  uiCall?: InputMaybe<UtilCallInput>;
  /** That formula as its author wrote it (informational). */
  uiSource?: InputMaybe<Scalars['String']['input']>;
};

/** How an implementation runs: a WORKFLOW may call other actions and is resumed from its journal when its agent dies; a PLAIN one's task ends LOST. */
export enum Execution {
  Plain = 'PLAIN',
  Workflow = 'WORKFLOW'
}

/** The existing rules to write down as a wiregram document. */
export type ExportWiregramInput = {
  description?: InputMaybe<Scalars['String']['input']>;
  key: Scalars['String']['input'];
  name: Scalars['String']['input'];
  schedules?: InputMaybe<Array<Scalars['ID']['input']>>;
  triggers?: InputMaybe<Array<Scalars['ID']['input']>>;
};

export type FinishMediaUploadInput = {
  storeId: Scalars['String']['input'];
  valid?: Scalars['Boolean']['input'];
};

/** Fire a trigger on a stored signal by hand (a replay): the run is created whether or not the signal satisfies the trigger. */
export type FireTriggerInput = {
  signal: Scalars['ID']['input'];
  trigger: Scalars['ID']['input'];
};

/** What became of one trigger for one signal: it fired a run, was rejected, or failed. Kept as long as the signal. */
export type Firing = {
  __typename?: 'Firing';
  /** When the trigger was tried. */
  createdAt: Scalars['DateTime']['output'];
  /** Unique ID of the firing. */
  id: Scalars['ID']['output'];
  /** What became of it. */
  outcome: FiringOutcome;
  /** Why it was rejected or failed; for a replay, that it was one. */
  reason?: Maybe<Scalars['String']['output']>;
  /** Fired by hand on a stored signal, not by the signal arriving. */
  replay: Scalars['Boolean']['output'];
  /** The signal. */
  signal: Signal;
  /** The run it created, while that run exists. */
  task?: Maybe<Task>;
  /** The trigger that was tried on it. */
  trigger: Trigger;
};

/** A way to filter the firing log */
export type FiringFilter = {
  AND?: InputMaybe<FiringFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<FiringFilter>;
  OR?: InputMaybe<FiringFilter>;
  /** Filter by what became of the trigger */
  outcome?: InputMaybe<Array<FiringOutcome>>;
  /** Keep only replays (true) or only firings caused by a signal arriving (false) */
  replay?: InputMaybe<Scalars['Boolean']['input']>;
  /** Keep the firings for this signal */
  signal?: InputMaybe<Scalars['ID']['input']>;
  /** Keep the firings of this trigger */
  trigger?: InputMaybe<Scalars['ID']['input']>;
};

export type FiringOrder =
  { createdAt: Ordering; };

/** What became of one trigger for one signal: it fired a run, it was rejected (the signal did not satisfy it, or a policy held it back), or creating the run failed. */
export enum FiringOutcome {
  Failed = 'FAILED',
  Fired = 'FIRED',
  Rejected = 'REJECTED'
}

/** What an implementation can handle of one structure argument. */
export type FitsInput = {
  /** The pure blok UtilCall: a comparison of numbers, or several joined by logic.all/any. Its value_paths read value/<descriptor key> and agent/<hardware>. */
  call: UtilCallInput;
  /** The key of the structure argument it is about. */
  port: Scalars['String']['input'];
  /** The formula as its author wrote it (informational). */
  source?: InputMaybe<Scalars['String']['input']>;
};

/** Drop something you took on. */
export type ForgetByHandInput = {
  implementation: Scalars['ID']['input'];
};

/** Copy a blok an app provides into a custom blok of the caller's organization, to edit it or bind other agents to it. */
export type ForkBlokInput = {
  /** The provided blok to fork. */
  id: Scalars['ID']['input'];
  /** The custom blok's name. Defaults to the provided blok's. */
  name?: InputMaybe<Scalars['String']['input']>;
};

export enum Granularity {
  Day = 'DAY',
  Hour = 'HOUR',
  Month = 'MONTH',
  Quarter = 'QUARTER',
  Week = 'WEEK',
  Year = 'YEAR'
}

export type HideEffect = Effect & {
  __typename?: 'HideEffect';
  call: UtilCall;
  /** The full call tree as raw JSON, so deep trees are not truncated by fragment depth. */
  callJson: Scalars['JSONSerializable']['output'];
  dependencies: Array<Scalars['String']['output']>;
  fade: Scalars['Boolean']['output'];
  kind: EffectKind;
  source?: Maybe<Scalars['String']['output']>;
};

/** What an approval is remembered as: the allowance it leaves on the user's auto list. RUN: this action, whoever asks, for the rest of this run. ASKER: this action whenever the action that asked now asks again, in every run of the user. ALWAYS: this action, whoever asks, in every run of the user. */
export enum HoldRemember {
  Always = 'ALWAYS',
  Asker = 'ASKER',
  Run = 'RUN'
}

/** A hook is a function that is called when a action has reached a specific lifecycle point. Hooks are jsut actions that take a task as input and return a value. */
export type HookInput = {
  /** The hash of the hook. This is used to identify the hook in the system. */
  hash: Scalars['ActionHash']['input'];
  /** The kind of the hook. This is used to identify the hook in the system. */
  kind: HookKind;
};

export enum HookKind {
  Cleanup = 'CLEANUP',
  Init = 'INIT'
}

/** A structure a service of this hub hosts, as that service declares it: a row, with its descriptors. Hub-wide. (`Structure` is the wider notion: it also covers identifiers only action ports reference.) */
export type HostedStructure = {
  __typename?: 'HostedStructure';
  /** What the hosting service says about the structure. */
  description?: Maybe<Scalars['String']['output']>;
  /** The descriptors of its objects. */
  descriptors: Array<StructureDescriptor>;
  /** Unique ID of the hosted structure. */
  id: Scalars['ID']['output'];
  /** The full identifier, e.g. '@mikro/arraydataset'. */
  identifier: Scalars['String']['output'];
  /** The local key (the part after '/'). */
  key: Scalars['String']['output'];
  /** What the hosting service calls one such object. */
  label?: Maybe<Scalars['String']['output']>;
  /** The package it belongs to. */
  package: StructurePackage;
  /** The service that hosts it. */
  service: Service;
  /** The signals services declare they emit about it. */
  signals: Array<SignalDeclaration>;
  /** The same structure with what your organization's action ports say about it (usages). */
  structure: Structure;
};


/** A structure a service of this hub hosts, as that service declares it: a row, with its descriptors. Hub-wide. (`Structure` is the wider notion: it also covers identifiers only action ports reference.) */
export type HostedStructureDescriptorsArgs = {
  filters?: InputMaybe<StructureDescriptorFilter>;
  ordering?: Array<StructureDescriptorOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A way to filter hosted structures */
export type HostedStructureFilter = {
  AND?: InputMaybe<HostedStructureFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<HostedStructureFilter>;
  OR?: InputMaybe<HostedStructureFilter>;
  /** Keep the structures that declare descriptors (true), or those that declare none (false) */
  described?: InputMaybe<Scalars['Boolean']['input']>;
  /** Keep the structures whose objects carry this descriptor key */
  descriptor?: InputMaybe<Scalars['String']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Keep the structures of this package, e.g. 'mikro' */
  package?: InputMaybe<Scalars['String']['input']>;
  /** Keep structures whose identifier, label or description contains this text, or whose label and description mean something close to it. Ranked: an exact match, then a prefix, then other textual matches by trigram similarity, then by meaning; an explicit `ordering` replaces that ranking. */
  search?: InputMaybe<Scalars['String']['input']>;
  /** Keep the structures this service hosts, by its name */
  service?: InputMaybe<Scalars['String']['input']>;
};

export type HostedStructureOrder =
  { identifier: Ordering; label?: never; }
  |  { identifier?: never; label: Ordering; };

/** A task in your inbox. */
export type HumanTaskInput = {
  task: Scalars['ID']['input'];
};

/** The limits an image is held to when it is added to the store. */
export type ImagePolicy = {
  __typename?: 'ImagePolicy';
  /** The formats an image may be in. */
  formats: Array<Scalars['String']['output']>;
  /** Largest width or height, in pixels. */
  maxSide: Scalars['Int']['output'];
  /** Largest file, in bytes. */
  maxSize: Scalars['Float']['output'];
};

/** Implement an agent with the given implementations, states and locks. This will create the agent if it doesn't exist and update it if it does exist. */
export type ImplementAgentInput = {
  /** The files the agent brings with it, by name. The agent uploads the ones the server does not hold yet. */
  assets?: InputMaybe<Array<AssetInput>>;
  /** The blocks of the agent. This is used to specify the initial blocks of the agent */
  bloks?: InputMaybe<Array<BlokImplementationInput>>;
  /** What this agent is, in a sentence. Omitting it leaves whatever the agent already has, unlike `name`, which falls back to the client id. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** A unique hash of the agent definition. An agent can use this hash to check if its definition has changed and if it needs to update its implementations and states. This is used to optimize the update process by only updating the implementations and states that have changed. */
  hash?: InputMaybe<Scalars['String']['input']>;
  /** The implementations of the agent. This is used to specify the initial implementations of the agent */
  implementations?: InputMaybe<Array<ImplementationInput>>;
  /** The locks of the agent. This is used to specify which resources the agent needs to run */
  locks?: InputMaybe<Array<LockImplementationInput>>;
  /** The name of the agent. This is used to identify the agent in the system. */
  name?: InputMaybe<Scalars['String']['input']>;
  /** The states of the agent. This is used to specify the initial states of the agent */
  states?: InputMaybe<Array<StateImplementationInput>>;
};

/** Represents a concrete implementation of an action. */
export type Implementation = {
  __typename?: 'Implementation';
  /** The action this implements. */
  action: Action;
  /** Agent running this implementation. */
  agent: Agent;
  /** A hash of the implementation's code; a resumed workflow is told whether it changed since its run started. */
  codeHash?: Maybe<Scalars['String']['output']>;
  /** Dependencies required by this action. */
  dependencies: Array<Dependency>;
  /** Non-fatal registration findings, e.g. validator/effect calls naming operations that neither the base catalog nor the definition's catalog provides. */
  diagnostics: Array<Diagnostic>;
  /** Whether a task may also ask through a blok made at ask time, or any blok of the organization. Needs the agent's `rekuest_dynamic_ask` scope too. */
  dynamicAsks: Scalars['Boolean']['output'];
  /** Whether a task may also call actions it found at run time, not only its declared dependencies. Needs the agent's `rekuest_dynamic_call` scope too. */
  dynamicCalls: Scalars['Boolean']['output'];
  /** Whether a task may also show a blok made at inform time, or any blok of the organization. Needs the agent's `rekuest_dynamic_inform` scope too. */
  dynamicInforms: Scalars['Boolean']['output'];
  /** What running this implementation again would do to the world. Informational: shown to whoever decides about a lost task. */
  effects: Effects;
  /** A formula for how long it runs, in seconds. The frontend evaluates it against the form, the descriptors of the structures picked there and the agent; null when none was declared. */
  estimatedRuntime?: Maybe<EstimatedRuntime>;
  /** How this implementation runs: a WORKFLOW may call other actions and is resumed from its journal when its agent dies. */
  execution: Execution;
  /** What it can handle, per argument: an action is not offered for an object no live implementation fits, and the agent refuses one that reaches it anyway. */
  fits: Array<ImplementationFit>;
  /** Projection config (bound params, arg/dependency/return maps) when this is a higher-order implementation. */
  higherOrderConfig: Scalars['AnyDefault']['output'];
  /** If this is a higher-order (wrapper) implementation, the lower implementation it wraps. */
  higherOrderFor?: Maybe<Implementation>;
  /** Unique ID of the implementation. */
  id: Scalars['ID']['output'];
  /** The bloks it declared to ask a person through or show them, asks and informs both. A task shows only these unless the implementation declares `dynamicAsks` / `dynamicInforms`. */
  interactions: Array<ImplementationInteraction>;
  /** Interface string representing the implementation entrypoint. */
  interface: Scalars['String']['output'];
  /** The agent's locks this implementation takes while it runs. */
  locks: Array<Lock>;
  /** The agent's action logo blok (`<Blok kind="action" context="logo">`) that draws this implementation's action, if it declared one. */
  logo?: Maybe<Blok>;
  /** The higher-order implementations that wrap this implementation. */
  lowerOrderImplementations: Array<Implementation>;
  /** States that this implementation manipulates. */
  manipulates: Array<State>;
  /** Get the latest completed task created by the current user. */
  myLatestTask?: Maybe<Task>;
  /** Constructed name for display, combining interface and agent name. */
  name: Scalars['String']['output'];
  /** Whether a signed provenance token is minted when this implementation is assigned. */
  needsToken: Scalars['Boolean']['output'];
  /** Arbitrary parameters for the implementation. */
  params: Scalars['AnyDefault']['output'];
  /** Declared audience for the provenance token's `aud`, or null to derive it at dispatch. */
  provenanceAudience?: Maybe<Array<Scalars['String']['output']>>;
  /** The resolved dependencies */
  resolutions: Array<Resolution>;
  /** Implementations on this agent whose action is a test for this implementation's action. */
  tests: Array<Implementation>;
};


/** Represents a concrete implementation of an action. */
export type ImplementationDependenciesArgs = {
  filters?: InputMaybe<DependencyFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a concrete implementation of an action. */
export type ImplementationLowerOrderImplementationsArgs = {
  filters?: InputMaybe<ImplementationFilter>;
  ordering?: Array<ImplementationOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a concrete implementation of an action. */
export type ImplementationManipulatesArgs = {
  filters?: InputMaybe<StateFilter>;
  ordering?: Array<StateOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Represents a concrete implementation of an action. */
export type ImplementationResolutionsArgs = {
  filters?: InputMaybe<ResolutionFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

export type ImplementationActionFilter = {
  AND?: InputMaybe<ImplementationActionFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ImplementationActionFilter>;
  OR?: InputMaybe<ImplementationActionFilter>;
  /** Any of these demand sets: the rows that satisfy every demand of at least one set (each set as `demands`). One statement, so prefer it to `OR`-ing `demands`, which tests every row of the organization. An empty list is ignored; an empty set is an error. */
  anyDemands?: InputMaybe<Array<Array<PortDemandInput>>>;
  demands?: InputMaybe<Array<PortDemandInput>>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  kind?: InputMaybe<ActionKind>;
  name?: InputMaybe<Scalars['String']['input']>;
  protocols?: InputMaybe<Array<Scalars['String']['input']>>;
  search?: InputMaybe<Scalars['String']['input']>;
};

export type ImplementationAgentFilter = {
  AND?: InputMaybe<ImplementationAgentFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ImplementationAgentFilter>;
  OR?: InputMaybe<ImplementationAgentFilter>;
  /** Implementations of the agents that called this task, nearest first: its ancestors' agents, then the agent of the app its run was started from. Never the task's own agent. How an app finds what its caller offers (with actionDemand) and calls it. */
  callerOf?: InputMaybe<Scalars['ID']['input']>;
  clientId?: InputMaybe<Scalars['String']['input']>;
  hasImplementations?: InputMaybe<Array<Scalars['String']['input']>>;
  hasStates?: InputMaybe<Array<Scalars['String']['input']>>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  implementsProtocols?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type ImplementationFilter = {
  AND?: InputMaybe<ImplementationFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ImplementationFilter>;
  OR?: InputMaybe<ImplementationFilter>;
  action?: InputMaybe<ImplementationActionFilter>;
  actionDemand?: InputMaybe<ActionDemandInput>;
  actionHash?: InputMaybe<Scalars['ActionHash']['input']>;
  /** Whether an agent can run it now: a webhook agent, or a connected one with a fresh heartbeat (takt's rule). */
  active?: InputMaybe<Scalars['Boolean']['input']>;
  agent?: InputMaybe<ImplementationAgentFilter>;
  /** Whether its tasks may ask a person (hold until answered): it declares an ask, or `dynamicAsks`. False: never asks. */
  asks?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether its tasks may call other actions: it declares a dependency, or `dynamicCalls`. False: never calls. */
  calls?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether it declares `dynamicAsks`: its tasks may ask through a blok made at run time. */
  dynamicAsks?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether it declares `dynamicCalls`: its tasks may call actions found at run time. */
  dynamicCalls?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether it declares `dynamicInforms`: its tasks may show a blok made at run time. */
  dynamicInforms?: InputMaybe<Scalars['Boolean']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Whether its tasks may show a person a blok while they go on: it declares an inform, or `dynamicInforms`. False: never informs. */
  informs?: InputMaybe<Scalars['Boolean']['input']>;
  interface?: InputMaybe<StrFilterLookup>;
  parameters?: InputMaybe<Array<ParamPair>>;
  resolvableFor?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};

/** What an implementation can handle of one structure argument. */
export type ImplementationFit = {
  __typename?: 'ImplementationFit';
  /** The pure blok call: a comparison over value/<descriptor key> and agent/<hardware>. */
  callJson: Scalars['JSONSerializable']['output'];
  /** The formula as the Postgres jsonpath the server tests. A picker hands it to the service that filters the objects. */
  compiledPath: Scalars['String']['output'];
  /** The key of the argument. */
  port: Scalars['String']['output'];
  /** The formula as its author wrote it. */
  source?: Maybe<Scalars['String']['output']>;
};

/** A implementation is a blueprint for a action. It is composed of a definition, a list of dependencies, and a list of params. */
export type ImplementationInput = {
  /** The bloks this implementation asks a person through, declared up front: a task asks one by its key. */
  asks?: InputMaybe<Array<AskBlokInput>>;
  /** A hash of the implementation's code. A resumed workflow is told whether it changed since its run started. */
  codeHash?: InputMaybe<Scalars['String']['input']>;
  /** The definition of the implementation. This is used to uniquely identify the implementation */
  definition: DefinitionInput;
  /** The agent dependencies required by this implementation. */
  dependencies?: Array<AgentDependencyInput>;
  /** Whether a task may also ask through a blok made at ask time, or any blok of the organization. Refused otherwise, and without the `rekuest_dynamic_ask` scope. */
  dynamicAsks?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether a task may also call actions it found at run time, not only its declared dependencies. A WORKFLOW only; refused otherwise, and without the `rekuest_dynamic_call` scope. */
  dynamicCalls?: InputMaybe<Scalars['Boolean']['input']>;
  /** Whether a task may show a blok made at inform time, or any blok of the organization. Refused otherwise, and without the `rekuest_dynamic_inform` scope. */
  dynamicInforms?: InputMaybe<Scalars['Boolean']['input']>;
  /** What running this implementation again would do to the world. Informational: shown to whoever decides about a lost task. */
  effects?: Effects;
  /** How long this implementation runs, in seconds, given its arguments, the descriptors of the structures picked for them and the agent. The frontend evaluates it to show an estimate; the server only stores it. */
  estimatedRuntime?: InputMaybe<EstimatedRuntimeInput>;
  /** How this implementation runs: a WORKFLOW may call other actions and is resumed from its journal when its agent dies. */
  execution?: Execution;
  /** What this implementation can handle, per argument. An action is not offered for an object no live implementation fits. */
  fits?: InputMaybe<Array<FitsInput>>;
  /** The bloks this implementation shows a person while a task goes on, declared up front: a task shows one by its key. */
  informs?: InputMaybe<Array<InformBlokInput>>;
  /** The instance id of the agent this implementation is bound to. */
  instanceId?: InputMaybe<Scalars['String']['input']>;
  /** The interface of the implementation. This is used to group implementations together in the UI */
  interface: Scalars['String']['input'];
  /** The locks of the implementation. This is used to specify which resources the implementation needs to run */
  locks?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The key of the agent's action logo blok (`<Blok kind="action" context="logo">`) that draws this action. */
  logo?: InputMaybe<Scalars['String']['input']>;
  /** The states that the implementation manipulates. This is used to identify which states are manipulated by the implementation, and can be use to enhance state safety in the system */
  manipulates?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Whether Rekuest should mint a signed provenance token when this implementation is assigned. Default true (provenance-by-default); set false for trivial/internal tasks that never produce external provenance. */
  needsToken?: Scalars['Boolean']['input'];
  /** The optimistics of the definition. This is used to optimistically set state values when the action is assigned, to provide a better user experience. */
  optimistics?: InputMaybe<Array<OptimisticInput>>;
  /** The params of the implementation. This is used to pass parameters to the implementation */
  params?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** The downstream service(s) the provenance token should be scoped to (the token's `aud`). If omitted, Rekuest derives the audience from the structures the assignment acts on. */
  provenanceAudience?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** A blok an implementation declared with it (an `@ask` or `@inform` method of an interactions protocol): what its tasks hold on until a person answers (ASK) or show while they go on (INFORM). A task names it by `key`. */
export type ImplementationInteraction = {
  __typename?: 'ImplementationInteraction';
  /** What it shows: a blok held by implementations only (`heldByAction`), its args and returns ports declared. */
  blok: Blok;
  /** What it asks or shows, in a sentence: the message it is listed with. */
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** What a task names it by: `<parameter>.<method>` of the action's interactions protocol. */
  key: Scalars['String']['output'];
  /** ASK: a task holds on it until a person answers through it. INFORM: a task shows it and goes on. */
  role: TaskBlokRole;
};

export type ImplementationMapping = {
  __typename?: 'ImplementationMapping';
  /** Get the key of the implementation mapping. */
  implementation: Implementation;
  /** Get the key of the implementation mapping. */
  key: Scalars['String']['output'];
  /** What the bound implementation's own dependencies resolve to: the level below. */
  resolvedDependencies: Array<ResolvedAgentDependency>;
};

export type ImplementationOrder =
  /** Implementations an agent can run now first (DESC), or last (ASC): takt's rule, `liveness.agent_available_q`. */
  { active: Ordering; createdAt?: never; }
  |  { active?: never; createdAt: Ordering; };

/** An implementation feed event: exactly one of create/update/delete is set. */
export type ImplementationUpdate = {
  __typename?: 'ImplementationUpdate';
  create?: Maybe<Implementation>;
  delete?: Maybe<Scalars['ID']['output']>;
  update?: Maybe<Implementation>;
};

/** A blok an action shows a person while its task goes on, declared with it (blok language v2): a task blok, its args ports, no returns. */
export type InformBlokInput = {
  /** What it is opened on, read under `args.<key>`. */
  args?: Array<ArgPortInput>;
  /** The catalog the blok is written for: the address it is published at (`https://arkitekt.live/catalogs/orkestrator/v1`), or the name of one registered in the organization. The base catalog, which every renderer draws, when absent. It is what `module` named before: one of the two is sent, and `module` is kept for an agent on an older spec. */
  catalog?: InputMaybe<Scalars['String']['input']>;
  /** The minor of its catalog the blok needs: the newest `since` among the components and props it uses. */
  catalogMinor?: InputMaybe<Scalars['Int']['input']>;
  /** The catalogs it needs, as name@version. */
  catalogs?: Array<Scalars['String']['input']>;
  /** The UI component tree, unless the blok is sent as its `source`. */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /** What a preview renders it with. */
  demo?: InputMaybe<BlokDemoInput>;
  /** The agents it reads or calls besides `self`, as `deps.<key>`. */
  dependencies?: Array<AgentDependencyInput>;
  /** What it shows, in a sentence: the inform's message wherever it is listed. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** What a task names it by: `<parameter>.<method>` of the action's interactions protocol. */
  key: Scalars['String']['input'];
  /** The module the blok renders against besides its catalogs; the Orkestrator's when absent. */
  module?: InputMaybe<Scalars['String']['input']>;
  /** The blok as v2 BSX, parsed by the server into its component tree. Exactly one of `components` and `source` is sent. */
  source?: InputMaybe<Scalars['String']['input']>;
  /** The blok language version the blok speaks; 2 is the only one. */
  vocab: Scalars['Int']['input'];
};

/** The input for asking about a task. */
export type InquireInput = {
  /** The task to ask about: one the caller assigned */
  task: Scalars['ID']['input'];
};

/** An interface referenced by an action's port, derived from the relational port rows. */
export type Interface = {
  __typename?: 'Interface';
  /** The full identifier, e.g. '@rekuest/taskevent'. */
  identifier: Scalars['ID']['output'];
  /** Usages of this interface as an input in actions (derived from the relational arg ports). */
  inputUsages: Array<PortUsage>;
  /** The local key (the part after '/'). */
  key: Scalars['String']['output'];
  /** Usages of this interface as an output in actions (derived from the relational return ports). */
  outputUsages: Array<PortUsage>;
  /** The package this interface belongs to. */
  package: StructurePackage;
};

/** The input for interrupting a task. */
export type InterruptInput = {
  /** The task ID to interrupt */
  task: Scalars['ID']['input'];
};

/** One RFC 6902 operation of a state update. */
export type JsonPatch = {
  __typename?: 'JSONPatch';
  op: JsonPatchOperation;
  path: Scalars['String']['output'];
  /** What the operation sets; nothing for a `remove`. */
  value?: Maybe<Scalars['Args']['output']>;
};

export enum JsonPatchOperation {
  Add = 'add',
  Copy = 'copy',
  Move = 'move',
  Remove = 'remove',
  Replace = 'replace',
  Test = 'test'
}

/** The input for bouncing an agent. */
export type KickInput = {
  /** The agent ID to bounce. */
  agent: Scalars['ID']['input'];
  /** The reason for kicking the agent. */
  reason?: InputMaybe<Scalars['String']['input']>;
};

/** Temporary S3 credentials for reading a kulisse model. */
export type KulisseAccessGrant = {
  __typename?: 'KulisseAccessGrant';
  accessKey: Scalars['String']['output'];
  bucket: Scalars['String']['output'];
  expiresIn: Scalars['Int']['output'];
  key: Scalars['String']['output'];
  path: Scalars['String']['output'];
  region: Scalars['String']['output'];
  secretKey: Scalars['String']['output'];
  sessionToken: Scalars['String']['output'];
  status: Scalars['String']['output'];
  store?: Maybe<Scalars['String']['output']>;
};

/** What a kulisse model contains, counted from its JSON. */
export type KulisseStats = {
  __typename?: 'KulisseStats';
  animations: Scalars['Int']['output'];
  nodes: Scalars['Int']['output'];
  textures: Scalars['Int']['output'];
  triangles: Scalars['Int']['output'];
};

/** A kulisse model: a device or scene model stored as one self-contained binary glTF. Everything here is read from the file when its upload is finished, never declared by a caller. */
export type KulisseStore = {
  __typename?: 'KulisseStore';
  /** Get temporary S3 read credentials for the model. */
  accessGrant: KulisseAccessGrant;
  /** The box the default scene occupies, `{min: [x, y, z], max: [x, y, z]}` in the model's own coordinates. Null when nothing declares a box */
  bounds?: Maybe<Scalars['JSON']['output']>;
  bucket: Scalars['String']['output'];
  /** The glTF extensions the model uses */
  extensionsUsed?: Maybe<Array<Scalars['String']['output']>>;
  /** The tool that wrote the model, as it says */
  generator?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** The joint table (`extras.arkitekt.joints`): name, node, type, axis, limit, mimic. Empty for a rigid model */
  joints?: Maybe<Scalars['JSON']['output']>;
  key: Scalars['String']['output'];
  /** The byte budget the upload grant advertised for this store. Advertised, not enforced: a session policy bounds what a credential may write, never how much, so a store may exceed this */
  maxBytes?: Maybe<Scalars['ByteCount']['output']>;
  /** The named nodes a blok can address */
  nodes?: Maybe<Array<Scalars['String']['output']>>;
  originalFileName?: Maybe<Scalars['String']['output']>;
  path: Scalars['String']['output'];
  /** The tier its bytes are in now; differs from `tier` while a move is pending */
  placedTier: StorageTier;
  /** `sha256:` and the hex digest of the model's exact bytes: what a blok decorating it names as `forModel` */
  ref?: Maybe<Scalars['String']['output']>;
  /** How many bytes the model holds, measured when its upload was finished. Null while unfinished */
  sizeBytes?: Maybe<Scalars['ByteCount']['output']>;
  /** The glTF version the model declares */
  specVersion?: Maybe<Scalars['String']['output']>;
  /** What the model contains, counted from its JSON. */
  stats?: Maybe<KulisseStats>;
  /** Until when a thawed copy of archived bytes is readable */
  thawedUntil?: Maybe<Scalars['DateTime']['output']>;
  /** The tier this store should be in */
  tier: StorageTier;
  /** What the reader noticed but did not refuse */
  warnings?: Maybe<Array<Scalars['String']['output']>>;
};

/** The task an implementation last ran as, with what its record is made of. The first message of `latestTask`, and again whenever a newer task takes its place. */
export type LatestTaskSnapshot = {
  __typename?: 'LatestTaskSnapshot';
  /** The task's last PROGRESS, last YIELD and its terminal event, oldest first: enough to say how far it is, what it returned and how it ended. */
  events: Array<TaskEventChange>;
  /** The implementation the agent offers under the interface; null if it offers none, and nothing follows then. */
  implementation?: Maybe<Scalars['ID']['output']>;
  /** The task it last ran as, whoever started it and whether or not it has ended; null if it never ran. (Not `task`: beside `TaskEventChange.task`, an id, one selection could not ask for both.) */
  latest?: Maybe<TaskChange>;
};

export type LatestTaskSnapshotTaskChangeTaskEventChange = LatestTaskSnapshot | TaskChange | TaskEventChange;

/** The kind of a blok local: a port kind (never CALLBACK, ASSET or BINDING, which only a catalog types by), or ANY (an untyped value, which skips the bind and argument kind checks). No action port is ever ANY. */
export enum LocalKind {
  /** An untyped value: nothing gave the local a kind. A path below it is taken as written. */
  Any = 'ANY',
  /** A boolean. No children. */
  Bool = 'BOOL',
  /** An ISO-8601 date or datetime string. No children. */
  Date = 'DATE',
  /** A string-keyed map. One child keyed '...' describes a homogeneous value type; several named children describe the known keys. */
  Dict = 'DICT',
  /** One of a fixed set of values; `choices` required. */
  Enum = 'ENUM',
  /** A floating point number. No children; choices optional. */
  Float = 'FLOAT',
  /** An integer. No children; choices optional. */
  Int = 'INT',
  /** A reference to any object implementing an interface, typed by `identifier` (required). No children. */
  Interface = 'INTERFACE',
  /** A list; exactly one child describes the item type (conventionally keyed '...'). */
  List = 'LIST',
  /** A reference to an object that lives in the agent's memory, typed by `identifier` (required). Makes the action LOCAL-scoped. No children. */
  MemoryStructure = 'MEMORY_STRUCTURE',
  /** An object with named fields; at least one child per field, `identifier` optional. */
  Model = 'MODEL',
  /** A physical quantity with a unit; `reference_unit` required, `dimension` derived. No children. */
  Quantity = 'QUANTITY',
  /** A string. No children; choices optional. */
  String = 'STRING',
  /** A reference to an object held by a service, typed by `identifier` (@package/key, required). Values are ids. No children. */
  Structure = 'STRUCTURE',
  /** One of several variants; at least two children, each a variant. */
  Union = 'UNION'
}

/** A resource of an agent that one of its tasks holds at a time: the agent takes it while an implementation that requires it runs. */
export type Lock = {
  __typename?: 'Lock';
  /** The agent the lock belongs to. */
  agent: Agent;
  /** What the lock guards. */
  description?: Maybe<Scalars['String']['output']>;
  /** The task holding the lock right now, if any. */
  heldBy?: Maybe<Task>;
  /** Unique ID of the lock. */
  id: Scalars['ID']['output'];
  /** The lock's key, unique within its agent. */
  key: Scalars['String']['output'];
  /** The implementations that take this lock while they run. */
  requiredBy: Array<Implementation>;
  /** When the lock was last taken, released or redeclared. */
  updatedAt: Scalars['DateTime']['output'];
};


/** A resource of an agent that one of its tasks holds at a time: the agent takes it while an implementation that requires it runs. */
export type LockRequiredByArgs = {
  filters?: InputMaybe<ImplementationFilter>;
  ordering?: Array<ImplementationOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** Which locks does the agent provide in general */
export type LockDefinitionInput = {
  /** Describe the lock a bit */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The key of the lock. This is used to uniquely identify the lock */
  key: Scalars['String']['input'];
};

/** Which locks does the agent provide in general */
export type LockImplementationInput = {
  /** The lock definition this implementation fulfills. */
  definition: LockDefinitionInput;
  /** The key of the lock implementation. */
  key: Scalars['String']['input'];
};

export enum LogLevel {
  Critical = 'CRITICAL',
  Debug = 'DEBUG',
  Error = 'ERROR',
  Info = 'INFO',
  Warn = 'WARN'
}

/** The input for mapping actions to implementations in a agent. */
export type MappedAgentInput = {
  /** The agent ID to map the actions to. This is used to identify the agent in the system. */
  agent: Scalars['ID']['input'];
  /** Overwrites one level down: for the dependencies of the implementations bound on this agent. A dependency key repeats across levels, so an overwrite only ever applies at the level it is given. */
  dependencies?: InputMaybe<Array<ResolvedDependencyInput>>;
  /** The key of the agent to map. This is used to identify the agent in the system. */
  key: Scalars['String']['input'];
};

/** Where a materialization lives: DASHBOARD ones are listed (a user made them; the name is historical); a MESSAGE one belongs to the message it was made for, a TASK one to the task that showed it (to ask or to inform). Neither is listed; each is reached by its id. */
export enum MaterializationScope {
  Dashboard = 'DASHBOARD',
  Message = 'MESSAGE',
  Task = 'TASK'
}

/** The input for creating a blok. */
export type MaterializeBlokInput = {
  /** The agent mappings for the blok. This is used to map the blok dependencies to agents in the system. */
  agentMappings?: InputMaybe<Array<BlokAgentMappingInput>>;
  blok: Scalars['ID']['input'];
  /** Description of this materialization. Defaults to the blok's description. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** Display name of this materialization. Defaults to the blok's name. */
  name?: InputMaybe<Scalars['String']['input']>;
  /** DASHBOARD (the default): a listed materialization a user made. MESSAGE: made for one chat message, to show inline in it. It is never listed, and may materialize a blok an app provides (bound to any agents). */
  scope?: MaterializationScope;
};

/** A materialized instance of a Blok: the blok bound to the agents it runs on. */
export type MaterializedBlok = {
  __typename?: 'MaterializedBlok';
  /** Mappings of states to this materialized blok. */
  agentMappings: Array<BlokAgentMapping>;
  /** What it is opened on, by arg key (read under `@args.<key>`): set by the task that showed it. Empty when whoever shows it chooses. */
  args: Scalars['Args']['output'];
  blok: Blok;
  createdAt: Scalars['DateTime']['output'];
  /** The agent this materialization belongs to, for a blok its app provides; null when a user made it. An agent's materialization follows its registrations. */
  declaredBy?: Maybe<Agent>;
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** Whether this is its declaring agent's default blok for the blok's context. */
  isDefault: Scalars['Boolean']['output'];
  name?: Maybe<Scalars['String']['output']>;
  /** Whether the caller pinned this materialization (not `pinnedRevision`, which holds its content). */
  pinned: Scalars['Boolean']['output'];
  /** The revision this materialization stays at; null when it follows its blok's head. */
  pinnedRevision?: Maybe<BlokRevision>;
  /** The custom bloks remixed from this agent's own blok. Empty for any other materialization. */
  remixes: Array<Blok>;
  /** The revision this materialization shows: the pinned one, else its blok's head. Null for a provided blok, which has none. */
  revision?: Maybe<BlokRevision>;
  /** Where it lives: DASHBOARD for a listed one a user made, MESSAGE when it was made for one chat message to show inline, or TASK when a task showed it. */
  scope: MaterializationScope;
  /** Why its task showed it (scope TASK): ASK holds the task until a person answers through it, INFORM shows it while the task carries on. Null for any other. */
  taskRole?: Maybe<TaskBlokRole>;
  /** The required dependencies of the revision shown that no agent is bound to here. An edit made elsewhere can add one: bind it with updateMaterializedBlok. */
  unboundDependencies: Array<Scalars['String']['output']>;
  updatedAt: Scalars['DateTime']['output'];
};


/** A materialized instance of a Blok: the blok bound to the agents it runs on. */
export type MaterializedBlokRemixesArgs = {
  filters?: InputMaybe<BlokFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A way to filter placements (space memberships) */
export type MaterializedBlokFilter = {
  AND?: InputMaybe<MaterializedBlokFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MaterializedBlokFilter>;
  OR?: InputMaybe<MaterializedBlokFilter>;
  /** Filter by agent */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Only materialized bloks whose blok's args accept at least one of these demand sets. See `BlokFilter.anyDemands`. */
  anyDemands?: InputMaybe<Array<Array<PortDemandInput>>>;
  /** Only materializations of the blok with exactly this name (case-sensitive), unlike the substring `search`. */
  blokName?: InputMaybe<Scalars['String']['input']>;
  /** Only bloks that render in one of these contexts: PANEL and SCENE are interfaces to open, LOGO draws an agent or an action. */
  contexts?: InputMaybe<Array<ComponentContext>>;
  /** Only the bloks this agent brings: its own materializations of what its app provides, whether or not they read the agent. */
  declaredBy?: InputMaybe<Scalars['ID']['input']>;
  /** Only materialized bloks whose blok's args accept these demands: what an item opens in. See `BlokFilter.demands`. */
  demands?: InputMaybe<Array<PortDemandInput>>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only materializations the caller pinned (true) or did not (false). */
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  /** Only agents' own materializations of the bloks they provide (true) or only ones users made (false). */
  provided?: InputMaybe<Scalars['Boolean']['input']>;
  /** Search by name */
  search?: InputMaybe<Scalars['String']['input']>;
};

export type MaterializedBlokOrder =
  { createdAt: Ordering; };

/** Temporary S3 credentials for reading a media object. */
export type MediaAccessGrant = {
  __typename?: 'MediaAccessGrant';
  accessKey: Scalars['String']['output'];
  bucket: Scalars['String']['output'];
  expiresIn: Scalars['Int']['output'];
  key: Scalars['String']['output'];
  path: Scalars['String']['output'];
  region: Scalars['String']['output'];
  secretKey: Scalars['String']['output'];
  sessionToken: Scalars['String']['output'];
  status: Scalars['String']['output'];
  store?: Maybe<Scalars['String']['output']>;
};

export type MediaStore = {
  __typename?: 'MediaStore';
  /** Get temporary S3 read credentials for the media object. */
  accessGrant: MediaAccessGrant;
  bucket: Scalars['String']['output'];
  contentType?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  key: Scalars['String']['output'];
  /** The byte budget the upload grant advertised for this store. Advertised, not enforced: a session policy bounds what a credential may write, never how much, so a store may exceed this */
  maxBytes?: Maybe<Scalars['ByteCount']['output']>;
  originalFileName?: Maybe<Scalars['String']['output']>;
  path: Scalars['String']['output'];
  /** The tier its bytes are in now; differs from `tier` while a move is pending */
  placedTier: StorageTier;
  /** How many bytes this store actually holds, measured when its upload was finished. Null while unfinished, or for stores written before this was recorded */
  sizeBytes?: Maybe<Scalars['ByteCount']['output']>;
  /** Until when a thawed copy of archived bytes is readable */
  thawedUntil?: Maybe<Scalars['DateTime']['output']>;
  /** The tier this store should be in */
  tier: StorageTier;
};

/** Temporary S3 credentials for uploading a media object. */
export type MediaUploadGrant = {
  __typename?: 'MediaUploadGrant';
  accessKey: Scalars['String']['output'];
  bucket: Scalars['String']['output'];
  expiresIn: Scalars['Int']['output'];
  key: Scalars['String']['output'];
  maxBytes: Scalars['ByteCount']['output'];
  originalFileName?: Maybe<Scalars['String']['output']>;
  path: Scalars['String']['output'];
  region: Scalars['String']['output'];
  secretKey: Scalars['String']['output'];
  sessionToken: Scalars['String']['output'];
  status: Scalars['String']['output'];
  store: Scalars['String']['output'];
  uploadContentType?: Maybe<Scalars['String']['output']>;
  uploadFileName: Scalars['String']['output'];
};

export type MemoryDrawer = {
  __typename?: 'MemoryDrawer';
  /** Whether the agent minted this drawer's reference: it is addressed by resourceId rather than by id. */
  agentMinted: Scalars['Boolean']['output'];
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  identifier: Scalars['String']['output'];
  /** Get the latest value stored in this drawer. */
  label: Scalars['String']['output'];
  resourceId: Scalars['String']['output'];
  shelve: MemoryShelve;
};

/** A way to filter shelved items */
export type MemoryDrawerFilter = {
  AND?: InputMaybe<MemoryDrawerFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MemoryDrawerFilter>;
  OR?: InputMaybe<MemoryDrawerFilter>;
  agent?: InputMaybe<Scalars['ID']['input']>;
  identifier?: InputMaybe<Scalars['String']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  implementation?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  shelve?: InputMaybe<Scalars['ID']['input']>;
};

/** A shelve for storing memory-based resources on an agent. */
export type MemoryShelve = {
  __typename?: 'MemoryShelve';
  /** Agent that owns this memory shelve. */
  agent: Agent;
  /** Optional description of the shelve. */
  description?: Maybe<Scalars['String']['output']>;
  /** List of memory drawers within the shelve. */
  drawers: Array<MemoryDrawer>;
  /** ID of the memory shelve. */
  id: Scalars['ID']['output'];
  /** Name of the shelve. */
  name: Scalars['String']['output'];
};


/** A shelve for storing memory-based resources on an agent. */
export type MemoryShelveDrawersArgs = {
  filters?: InputMaybe<MemoryDrawerFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A way to filter shelved items */
export type MemoryShelveFilter = {
  AND?: InputMaybe<MemoryShelveFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MemoryShelveFilter>;
  OR?: InputMaybe<MemoryShelveFilter>;
  agent?: InputMaybe<Scalars['ID']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
};

export type MemoryShelveOrder =
  { name: Ordering; };

export type MessageEffect = Effect & {
  __typename?: 'MessageEffect';
  call: UtilCall;
  /** The full call tree as raw JSON, so deep trees are not truncated by fragment depth. */
  callJson: Scalars['JSONSerializable']['output'];
  dependencies: Array<Scalars['String']['output']>;
  kind: EffectKind;
  message: Scalars['String']['output'];
  source?: Maybe<Scalars['String']['output']>;
};

/** The limits a 3D model is held to when it is added to the store. */
export type ModelPolicy = {
  __typename?: 'ModelPolicy';
  /** The glTF extensions a model may require. */
  extensions: Array<Scalars['String']['output']>;
  maxAnimations: Scalars['Int']['output'];
  /** Largest JSON chunk, in bytes. */
  maxJson: Scalars['Int']['output'];
  maxNodes: Scalars['Int']['output'];
  /** Largest file, in bytes. */
  maxSize: Scalars['Float']['output'];
  /** Decoded texture memory in bytes (width x height x 4, summed). Checked by clients. */
  maxTextureMemory: Scalars['Float']['output'];
  /** Largest texture side, in pixels. Checked by clients, which decode the images. */
  maxTextureSize: Scalars['Int']['output'];
  maxTriangles: Scalars['Int']['output'];
};

/** What validation counted in a 3D model. */
export type ModelStats = {
  __typename?: 'ModelStats';
  animations: Scalars['Int']['output'];
  nodes: Scalars['Int']['output'];
  textures: Scalars['Int']['output'];
  triangles: Scalars['Int']['output'];
};

/** A module: an app's own, unversioned UI extras (the components a UI app can render beyond the spec's catalogs and the pure operations it can evaluate for UtilCalls), registered per organization with the catalogs it implements whole. A blok names at most one as its `module`. */
export type Module = {
  __typename?: 'Module';
  /** Bloks rendered against this module, but the ones a task made to show and an action's own (`Action.bloks`). */
  bloks: Array<Blok>;
  /** The spec's versioned catalogs (blok language v2) the UI app implements whole, as name@version ('ui@1'), as it registered them. */
  catalogs: Array<Scalars['String']['output']>;
  /** Registered components. Empty until a UI app registers the module. */
  components: Array<CatalogComponent>;
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** Whether a UI app has registered components or operations; unregistered modules validate nothing. */
  isRegistered: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  /** Registered pure operations UtilCalls may name. Empty until a UI app registers the module. */
  operations: Array<CatalogOperation>;
  /** Default widgets per port kind and/or structure identifier. A UI renders them for ports that declare no widget; an identifier match beats a kind match. */
  widgetDefaults: Array<WidgetDefault>;
};


/** A module: an app's own, unversioned UI extras (the components a UI app can render beyond the spec's catalogs and the pure operations it can evaluate for UtilCalls), registered per organization with the catalogs it implements whole. A blok names at most one as its `module`. */
export type ModuleBloksArgs = {
  filters?: InputMaybe<BlokFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** Root mutation type for executing write operations on the API. */
export type Mutation = {
  __typename?: 'Mutation';
  /** Put several tasks in a collaboration (by its key) at once, each with what it needs to be seen: all of them, or none */
  addManyToCollaboration: Collaboration;
  /** Add a trigger to a task that is not done: what a signal about its argument or booked thing does to it. Its caller may, and a coordinator (rekuest_coordinator) for anyone's. */
  addTaskTrigger: TaskTrigger;
  /** Put a task in a collaboration (lok's, by its key), with what it needs to be seen: the action it ran, the tasks it caused as they are now, and the bloks it asked or informed with. Its events and logs are in with it, live. The collaboration's row here is made the first time something is put in */
  addToCollaboration: Collaboration;
  /** Put an action on your auto list: under your runs an agent that asks for it gets it without a hold. Optionally only when one action asks. Yours alone: it changes nothing for anyone else. */
  allowAction: ActionAllowance;
  /** Assign a task to an agent. */
  assign: Task;
  /** Automatically resolve dependencies for an implementation. */
  autoResolve: Resolution;
  /** Pin a shortcut for users, in one app or in every app. They cannot unpin it. */
  bindShortcut: Shortcut;
  /** Block an agent from connecting. */
  block: Agent;
  /** Bounce an agent so it reconnects. */
  bounce: Agent;
  /** Cancel an active task. */
  cancel: Task;
  /** Cancel every unfinished task of an agent. Only its owner or an organization admin may. Returns the tasks asked to cancel. */
  cancelAgentTasks: Array<Task>;
  /** Cancel a probe. Idempotent: cancelling a finished probe is a no-op returning its terminal state. */
  cancelProbe: Probe;
  /** Delete unreferenced actions from the system. */
  cleanupActions: Scalars['Int']['output'];
  /** Collect results from a task. */
  collect: Array<Scalars['String']['output']>;
  /** Finish a task in your inbox with the action's returns, checked against its return ports. */
  completeHumanTask: Task;
  /** Verify an asset uploaded with a grant from `requestAssetUpload` (its hash and the rules of its kind) and record it. Returns the existing asset if the hash is stored already; a refusal carries its code in `extensions.code` and deletes the upload. */
  createAsset: Asset;
  /** Create a user interface panel. */
  createBlok: Blok;
  /** Deploy a higher-order implementation: a wrapper onto the agent of the implementation it wraps, linked to it. */
  createHigherOrderImplementation: Implementation;
  /** Create a recurring assignment of an action. Its next run is planned immediately. */
  createSchedule: Schedule;
  /** Create a shortcut to an action. */
  createShortcut: Shortcut;
  /** Create a new test case. */
  createTestCase: TestCase;
  /** Create a test result record. */
  createTestResult: TestResult;
  /** Create a trigger: run an action when a service signals a matching object. */
  createTrigger: Trigger;
  /** Answer a held task. A child an agent asked for runs once approved, or ends DENIED without running; a task that holds itself carries on with the decision. Only the user the task runs for may decide, and never from the client of the agent that asked. With `remember`, the approval of a child is kept as an allowance on their auto list. */
  decide: Task;
  /** Turn down a task in your inbox: it fails with your reason. */
  declineHumanTask: Task;
  /** Delete an agent record. */
  deleteAgent: Scalars['ID']['output'];
  /** Delete a blok by ID. */
  deleteBlok: Scalars['Boolean']['output'];
  /** Take everything rekuest put in a collaboration (by its key) out of it: whoever was granted it sees nothing of it here any more. lok's collaboration, and its grants, stay */
  deleteCollaboration: Scalars['ID']['output'];
  /** Delete a registered implementation. */
  deleteImplementation: Scalars['String']['output'];
  /** Delete a materialized blok by ID. */
  deleteMaterializedBlok: Scalars['Boolean']['output'];
  /** Delete a schedule. Its waiting run is cancelled; history is kept. */
  deleteSchedule: Scalars['ID']['output'];
  /** Delete a shortcut. */
  deleteShortcut: Scalars['ID']['output'];
  /** Delete a trigger; its runs are kept. */
  deleteTrigger: Scalars['ID']['output'];
  /** Delete a wiregram and the rules it owns. */
  deleteWiregram: Scalars['ID']['output'];
  /** Take on what a dependency asks for yourself: your human agent implements it, and can be pinned to it. Refused when the dependency must not be done by hand, reads an agent's state, or does not describe its actions in full. */
  doItMyself: Agent;
  /** Edit a blok as one new revision on top of the head the editor read: on the blok itself (an editor of the blok), or through a materialization, with its bindings there (an assistant beside it). A provided blok is forked first. With dryRun, every check runs and nothing is kept. */
  editBlok: BlokEdit;
  /** Ensure agent record exists or is up to date. */
  ensureAgent: Agent;
  /** Your own agent as a person (kind HUMAN), created if missing: work given to it waits in your inbox. It comes with review and to-do. */
  ensureHumanAgent: Agent;
  /** Write existing schedules and triggers down as a wiregram document, to import elsewhere. Changes nothing. */
  exportWiregram: Scalars['AnyDefault']['output'];
  /** Finalize a media upload after the client has written the object */
  finishMediaUpload: MediaStore;
  /** Fire a trigger on a stored signal by hand (a replay). The run is created whether or not the signal satisfies the trigger, and logged as a firing of its own. */
  fireTrigger: Firing;
  /** Drop something you took on by hand. Review and to-do stay. */
  forgetByHand: Agent;
  /** Copy a blok an app provides into a custom blok, to edit it or bind other agents to it. The copy lives on whatever the providing agents do. */
  forkBlok: Blok;
  /** A token for a task in your inbox, to send to a service (mikro) as `rekuest-task` while doing it: what you make there records the task. Bound to the app you call from; short-lived; null when the task gets none. */
  humanTaskToken?: Maybe<Scalars['String']['output']>;
  /** Implement an agent with given states and implementations. This is used to set up an agent with its initial configuration and capabilities. */
  implementAgent: Agent;
  /** Import a wiregram: one document of schedules and triggers. All or nothing; importing the same key again updates what it created and removes what it no longer lists. */
  importWiregram: Wiregram;
  /** Ask the agent of a task you assigned whether it is still on it. It answers at once, from memory; nothing is done to the task and nothing is tried again. One answer has a consequence: an agent that does not know a task it was given has lost it, and the task ends LOST. While the agent is away, or has not acknowledged the assign yet, the server answers with what it knows. */
  inquire: TaskInquiry;
  /** Interrupt the execution of a task. */
  interrupt: Task;
  /** Interrupt every unfinished task of an agent and their descendants. Only its owner or an organization admin may. Returns the tasks asked to interrupt. */
  interruptAgentTasks: Array<Task>;
  /** Kick an agent to force disconnect. It will fail and not reconnect. */
  kick: Agent;
  /** Materialize a UI blok: bind it to the agents it runs on. */
  materializeBlok: MaterializedBlok;
  /** Pause an ongoing task. */
  pause: Task;
  /** Pause a probe. Idempotent on finished probes; the agent's Paused report settles the state. */
  pauseProbe: Probe;
  /** Pin an agent to the user. */
  pinAgent: Agent;
  /** Pin a blok of any kind for the caller, or unpin it. */
  pinBlok: Blok;
  /** Pin a materialization of any kind for the caller, or unpin it. */
  pinMaterializedBlok: MaterializedBlok;
  /** Keep a materialization at one revision of its blok, or let it follow the head again. */
  pinMaterializedBlokRevision: MaterializedBlok;
  /** Fire a probe at an agent — zero persistence, redis-held state under a TTL, never appears in task history. For high-frequency interactive work (previews, live parameter tweaks). */
  probe: Probe;
  /** Give a scheduled task that has not been dispatched yet to another agent, checked as an assign to that agent would be. Its caller may, and a coordinator (rekuest_coordinator) for anyone's. */
  reassign: Task;
  /** Reissue upload credentials for a media upload still in flight, to the same key, so a write that outlives its credentials carries on. Only the uploader may, never for a finished store, and never past the upload's time limit */
  refreshMediaUpload: MediaUploadGrant;
  /** Register a module: the components and operations a UI app can render and evaluate beyond the spec's catalogs, and the catalogs it implements whole (upsert by name in the caller's organization). Bloks (`module`) and definitions (`catalogs`) that name it are validated against it. */
  registerModule: Module;
  /** Remix agents' own bloks (panels, or scenes) into one custom blok that draws them together, side by side in a grid for panels, and install it on their agents. The custom blok remembers what it was remixed from. */
  remixBlok: MaterializedBlok;
  /** Take a task out of a collaboration, with what it brought that nothing else there needs */
  removeFromCollaboration: Collaboration;
  /** Remove a task's trigger. Its caller may, and a coordinator for anyone's. */
  removeTaskTrigger: Scalars['ID']['output'];
  /** A media upload grant for one asset. Issued for a file the caller's own agent declares (it registered with it), or, to an admin, for a file an agent of the organization names a source for; and only if its size passes the policy. */
  requestAssetUpload: AssetUploadGrant;
  /** Request temporary S3 read credentials for a media file */
  requestMediaAccess: MediaAccessGrant;
  /** Upload media and return a URL for access */
  requestMediaUpload: MediaUploadGrant;
  /** Move a scheduled task that has not been dispatched yet. Its caller may, and a coordinator (rekuest_coordinator) for anyone's. */
  reschedule: Task;
  /** Forget where an agent was left in a space, so the blok that places it decides again. */
  resetPlacement?: Maybe<Scalars['ID']['output']>;
  /** Resume a paused task. */
  resume: Task;
  /** Resume a paused probe. Idempotent on finished probes; the agent's Resumed report settles the state. */
  resumeProbe: Probe;
  /** Make an earlier revision's content a custom blok's head again, as a new revision. */
  revertBlok: BlokRevision;
  /** Take an allowance off your auto list: the action is asked for again. */
  revokeAllowance: Scalars['ID']['output'];
  /** Keep where an agent stands in a space (a room), for everyone: the space a blok's `room` names, made when none has it yet. */
  savePlacement: Placement;
  /** Put a workflow (a root task of the organization: one someone started, or a schedule or trigger did) in a collaboration, as it is now: the root and every task it caused, with their actions, events and logs. Tasks it causes later are not; `dryRun` only says what would be put in */
  shareWorkflow: WorkflowShare;
  /** Shelve data into a memory drawer. */
  shelveInMemoryDrawer: MemoryDrawer;
  /** Say you are on a task in your inbox. */
  startHumanTask: Task;
  /** Run a schedule now: its waiting run is moved to now. Refused while a run is executing. */
  triggerSchedule: Task;
  /** Remove a shortcut's binding to a user. */
  unbindShortcut: Scalars['ID']['output'];
  /** Unblock a previously blocked agent. */
  unblock: Agent;
  /** Unshelve data from a memory drawer. */
  unshelveMemoryDrawer: Scalars['ID']['output'];
  /** Update properties of an agent such as its name. */
  updateAgent: Agent;
  /** Update properties of a blok such as its name, description, components, module, or dependencies. */
  updateBlok: Blok;
  /** Update properties of a materialized blok such as its agent mappings. */
  updateMaterializedBlok: MaterializedBlok;
  /** Change a schedule; a waiting run is re-planned. */
  updateSchedule: Schedule;
  /** Change a trigger. */
  updateTrigger: Trigger;
};


/** Root mutation type for executing write operations on the API. */
export type MutationAddManyToCollaborationArgs = {
  input: AddManyToCollaborationInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationAddTaskTriggerArgs = {
  input: AddTaskTriggerInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationAddToCollaborationArgs = {
  input: CollaborationObjectInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationAllowActionArgs = {
  input: AllowActionInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationAssignArgs = {
  input: AssignInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationAutoResolveArgs = {
  input: AutoResolveInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationBindShortcutArgs = {
  input: BindShortcutInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationBlockArgs = {
  input: BlockInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationBounceArgs = {
  input: BounceInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCancelArgs = {
  input: CancelInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCancelAgentTasksArgs = {
  input: AgentTasksInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCancelProbeArgs = {
  input: CancelProbeInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCleanupActionsArgs = {
  actionIds?: InputMaybe<Array<Scalars['ID']['input']>>;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCollectArgs = {
  input: CollectInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCompleteHumanTaskArgs = {
  input: CompleteHumanTaskInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateAssetArgs = {
  input: CreateAssetInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateBlokArgs = {
  input: CreateBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateHigherOrderImplementationArgs = {
  input: CreateHigherOrderImplementationInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateScheduleArgs = {
  input: CreateScheduleInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateShortcutArgs = {
  input: CreateShortcutInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateTestCaseArgs = {
  input: CreateTestCaseInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateTestResultArgs = {
  input: CreateTestResultInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationCreateTriggerArgs = {
  input: CreateTriggerInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDecideArgs = {
  input: DecideInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeclineHumanTaskArgs = {
  input: DeclineHumanTaskInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteAgentArgs = {
  input: DeleteAgentInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteBlokArgs = {
  input: DeleteBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteCollaborationArgs = {
  key: Scalars['ID']['input'];
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteImplementationArgs = {
  input: DeleteImplementationInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteMaterializedBlokArgs = {
  input: DeleteMaterializedBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteScheduleArgs = {
  input: ScheduleIdInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteShortcutArgs = {
  input: DeleteShortcutInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteTriggerArgs = {
  input: TriggerIdInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDeleteWiregramArgs = {
  input: WiregramIdInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationDoItMyselfArgs = {
  input: DoItMyselfInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationEditBlokArgs = {
  input: EditBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationEnsureAgentArgs = {
  input: AgentInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationExportWiregramArgs = {
  input: ExportWiregramInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationFinishMediaUploadArgs = {
  input: FinishMediaUploadInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationFireTriggerArgs = {
  input: FireTriggerInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationForgetByHandArgs = {
  input: ForgetByHandInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationForkBlokArgs = {
  input: ForkBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationHumanTaskTokenArgs = {
  input: HumanTaskInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationImplementAgentArgs = {
  input: ImplementAgentInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationImportWiregramArgs = {
  input: WiregramInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationInquireArgs = {
  input: InquireInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationInterruptArgs = {
  input: InterruptInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationInterruptAgentTasksArgs = {
  input: AgentTasksInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationKickArgs = {
  input: KickInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationMaterializeBlokArgs = {
  input: MaterializeBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationPauseArgs = {
  input: PauseInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationPauseProbeArgs = {
  input: PauseProbeInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationPinAgentArgs = {
  input: PinInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationPinBlokArgs = {
  input: PinInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationPinMaterializedBlokArgs = {
  input: PinInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationPinMaterializedBlokRevisionArgs = {
  input: PinMaterializedBlokRevisionInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationProbeArgs = {
  input: ProbeInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationReassignArgs = {
  input: ReassignInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRefreshMediaUploadArgs = {
  input: RefreshUploadInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRegisterModuleArgs = {
  input: RegisterModuleInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRemixBlokArgs = {
  input: RemixBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRemoveFromCollaborationArgs = {
  input: CollaborationObjectInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRemoveTaskTriggerArgs = {
  id: Scalars['ID']['input'];
};


/** Root mutation type for executing write operations on the API. */
export type MutationRequestAssetUploadArgs = {
  input: RequestAssetUploadInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRequestMediaAccessArgs = {
  input: RequestMediaAccessInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRequestMediaUploadArgs = {
  input: RequestMediaUploadInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRescheduleArgs = {
  input: RescheduleInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationResetPlacementArgs = {
  input: ResetPlacementInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationResumeArgs = {
  input: ResumeInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationResumeProbeArgs = {
  input: ResumeProbeInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRevertBlokArgs = {
  input: RevertBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationRevokeAllowanceArgs = {
  input: RevokeAllowanceInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationSavePlacementArgs = {
  input: SavePlacementInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationShareWorkflowArgs = {
  input: ShareWorkflowInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationShelveInMemoryDrawerArgs = {
  input: ShelveInMemoryDrawerInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationStartHumanTaskArgs = {
  input: HumanTaskInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationTriggerScheduleArgs = {
  input: ScheduleIdInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUnbindShortcutArgs = {
  input: UnbindShortcutInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUnblockArgs = {
  input: UnblockInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUnshelveMemoryDrawerArgs = {
  input: UnshelveMemoryDrawerInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUpdateAgentArgs = {
  input: UpdateAgentInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUpdateBlokArgs = {
  input: UpdateBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUpdateMaterializedBlokArgs = {
  input: UpdateMaterializedBlokInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUpdateScheduleArgs = {
  input: UpdateScheduleInput;
};


/** Root mutation type for executing write operations on the API. */
export type MutationUpdateTriggerArgs = {
  input: UpdateTriggerInput;
};

export type OffsetPaginationInput = {
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: Scalars['Int']['input'];
};

/** What an assign asks for should its task's agent be lost while it runs. FAIL: it ends LOST. RESUME: a workflow is sent again with what it recorded and goes on (refused for anything else). RESTART: it is run again from the start (refused unless the action is declared idempotent or pure). Not set, a workflow resumes and anything else ends LOST. */
export enum OnLost {
  Fail = 'FAIL',
  Restart = 'RESTART',
  Resume = 'RESUME'
}

/**
 *  An optimistic is used to optimistically set state values when the action is assigned. This is used to provide a better user experience by optimistically setting state values when the action is assigned, instead of waiting for the action to be executed and the state to be updated. This will only ever happen on the frontend.
 *
 *
 */
export type OptimisticInput = {
  /** Static JSON pointer into the assignment args for the value to set; omitted: the whole args. */
  accessor?: InputMaybe<Scalars['String']['input']>;
  /** Static JSON pointer into the state value to set. Mutually exclusive with `path_call`. */
  path?: InputMaybe<Scalars['String']['input']>;
  /** Pure UtilCall returning the pointer dynamically; may reference `args` (the assignment arguments). Mutually exclusive with `path`. */
  pathCall?: InputMaybe<UtilCallInput>;
  /** The state to optimistically set when the action is assigned */
  state: Scalars['String']['input'];
};

export { OptionKey };

export enum Ordering {
  Asc = 'ASC',
  AscNullsFirst = 'ASC_NULLS_FIRST',
  AscNullsLast = 'ASC_NULLS_LAST',
  Desc = 'DESC',
  DescNullsFirst = 'DESC_NULLS_FIRST',
  DescNullsLast = 'DESC_NULLS_LAST'
}

/** Represents an organization in the system. */
export type Organization = {
  __typename?: 'Organization';
  /** This service's id of the organization. */
  id: Scalars['ID']['output'];
  /** The organization across issuers and services: `<issuer>#<org>`. */
  identifier: Scalars['String']['output'];
};

export type ParamPair = {
  key: Scalars['String']['input'];
  value: Scalars['String']['input'];
};

/** One update of a state: what takes it from one revision to the next. Its operations are applied in order and together. */
export type Patch = {
  __typename?: 'Patch';
  /** Global revision this patch applied to (global_rev - 1). */
  globalCurrentRevision: Scalars['Int']['output'];
  /** Global revision produced by this patch (global_rev). */
  globalFutureRevision: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  interface: Scalars['String']['output'];
  /** Where in a task's or the agent's life the change was made, when not in its ordinary course: `cleanup` (a task being stopped, on its way out) or `shutdown` (the agent's shutdown hooks). Said by the agent's runtime. */
  lifecycle?: Maybe<Scalars['String']['output']>;
  /** What the update does, as RFC 6902 operations: apply them in order, and all of them before showing the state. */
  ops: Array<JsonPatch>;
  /** What the app says the change was for: its own names. Empty when it said nothing. */
  qualifiers: Array<Scalars['String']['output']>;
  /** The session identifier string this row belongs to. */
  sessionId?: Maybe<Scalars['String']['output']>;
  state: State;
  task?: Maybe<Task>;
  timestamp: Scalars['DateTime']['output'];
};

/** The input for pausing a task. */
export type PauseInput = {
  /** The task ID to pause */
  task: Scalars['ID']['input'];
};

/** The input for pausing a probe. Idempotent: pausing a finished probe is a no-op. */
export type PauseProbeInput = {
  /** The probe ID to pause */
  probe: Scalars['ID']['input'];
};

/** The input for pinning an model. */
export type PinInput = {
  /** The unique identifier of the item to pin. */
  id: Scalars['ID']['input'];
  /** Boolean flag indicating whether to pin or unpin. */
  pin: Scalars['Boolean']['input'];
};

/** Keep a materialization at one revision of its blok, or let it follow the head. */
export type PinMaterializedBlokRevisionInput = {
  /** The materialization. */
  id: Scalars['ID']['input'];
  /** The revision to stay at; null follows the head again. */
  revision?: InputMaybe<Scalars['ID']['input']>;
};

/** Where someone left an agent in a space: its pose, the same for every viewer. */
export type Placement = {
  __typename?: 'Placement';
  /** Where the agent stands: a 4x4 affine matrix, row-major, in meters with Y up. */
  affineMatrix?: Maybe<Scalars['Args']['output']>;
  agent: Agent;
  id: Scalars['ID']['output'];
  /** Get the agent associated with this placement. */
  name: Scalars['String']['output'];
  /** The dependency key the agent was placed under when its pose was kept. */
  role: Scalars['String']['output'];
  space: Space;
  updatedAt: Scalars['DateTime']['output'];
};

/** A way to filter placements (space memberships) */
export type PlacementFilter = {
  AND?: InputMaybe<PlacementFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<PlacementFilter>;
  OR?: InputMaybe<PlacementFilter>;
  /** Filter by agent */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Search by the agent's name */
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by space */
  space?: InputMaybe<Scalars['ID']['input']>;
};

export type PlacementOrder =
  { createdAt: Ordering; role?: never; }
  |  { createdAt?: never; role: Ordering; };

/** The input for creating a port demand. */
export type PortDemandInput = {
  /** Require that the action has a specific number of ports. This is used to identify the demand in the system. */
  forceLength?: InputMaybe<Scalars['Int']['input']>;
  /** Require that the action has a specific number of non-nullable ports. This is used to identify the demand in the system. */
  forceNonNullableLength?: InputMaybe<Scalars['Int']['input']>;
  /** Require that the action has a specific number of structure ports. This is used to identify the demand in the system. */
  forceStructureLength?: InputMaybe<Scalars['Int']['input']>;
  /** The kind of the demand. You can ask for args or returns */
  kind: DemandKind;
  /** The matches of the demand.  */
  matches?: InputMaybe<Array<PortMatchInput>>;
};

export type PortGroup = {
  __typename?: 'PortGroup';
  description?: Maybe<Scalars['String']['output']>;
  effects?: Maybe<Array<Effect>>;
  key: Scalars['String']['output'];
  ports: Array<Scalars['String']['output']>;
  title?: Maybe<Scalars['String']['output']>;
};

/** A Port Group is a group of ports that are related to each other. It is used to group ports together in the UI and provide a better user experience. */
export type PortGroupInput = {
  /** The description of the port group, displayed in the UI */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The effects applied to the port group as a whole */
  effects?: InputMaybe<Array<EffectInput>>;
  /** The key of the port group. This is used to uniquely identify the port group */
  key: Scalars['String']['input'];
  /** The keys of the root arg ports in this group; a port belongs to at most one group */
  ports?: Array<Scalars['String']['input']>;
  /** The title of the port group, displayed in the UI */
  title?: InputMaybe<Scalars['String']['input']>;
};

export { PortKind };

export type PortMatch = {
  __typename?: 'PortMatch';
  at?: Maybe<Scalars['Int']['output']>;
  children?: Maybe<Array<PortMatch>>;
  dimension?: Maybe<Scalars['String']['output']>;
  identifier?: Maybe<Scalars['String']['output']>;
  key?: Maybe<Scalars['String']['output']>;
  kind?: Maybe<PortKind>;
  nullable?: Maybe<Scalars['Boolean']['output']>;
};

/**
 * A structural (and optionally object-level) match against a port. Purely
 *     structural fields target the port shape; the optional ``descriptors`` carry a concrete
 *     runtime object's key/value pairs, evaluated against the port's compiled requires
 *     micro-constraint to find actions the object can actually be passed to.
 */
export type PortMatchInput = {
  /** The index of the port to match. */
  at?: InputMaybe<Scalars['Int']['input']>;
  /** The matches for the children of the port to match. */
  children?: InputMaybe<Array<PortMatchInput>>;
  /** Runtime descriptors of a candidate object, evaluated against the port's compiled requires micro-constraint. Omit for purely structural matching. */
  descriptors?: InputMaybe<Array<DescriptorInput>>;
  /** The canonical pint dimensionality the port must have (QUANTITY wiring-compatibility key). */
  dimension?: InputMaybe<Scalars['String']['input']>;
  /** The identifier of the port to match. */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** The key of the port to match. */
  key?: InputMaybe<Scalars['String']['input']>;
  /** The kind of the port to match. */
  kind?: InputMaybe<PortKind>;
  /** Whether the port is nullable. */
  nullable?: InputMaybe<Scalars['Boolean']['input']>;
};

/** A usage of a structure or interface by an action's port, derived from the relational port rows. */
export type PortUsage = {
  __typename?: 'PortUsage';
  action: Action;
  /** The index of the root port this usage sits under. */
  index: Scalars['Int']['output'];
  /** The full dot-notation path of the using port, e.g. 'masks.mask'. */
  keyPath: Scalars['String']['output'];
  /** Container nesting between the root port and the using port, e.g. ['dict', 'list']. */
  modifiers: Array<Scalars['String']['output']>;
  /** The key of the root port this usage sits under. */
  portKey: Scalars['String']['output'];
};

/** A probe — a zero-persistence invocation. Redis-held under a TTL; never appears in task history. */
export type Probe = {
  __typename?: 'Probe';
  /** The called action. */
  action: Scalars['ID']['output'];
  /** The agent executing this probe. */
  agent: Scalars['ID']['output'];
  /** When the probe was created. */
  createdAt?: Maybe<Scalars['DateTime']['output']>;
  /** The terminal error, if the probe failed. */
  error?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** The resolved implementation. */
  implementation: Scalars['ID']['output'];
  /** The implementation interface the agent runs. */
  interface: Scalars['String']['output'];
  /** Whether the probe reached a terminal state. */
  isDone: Scalars['Boolean']['output'];
  /** Kind of the latest event. */
  kind: TaskEventKind;
  /** The caller-side reference, if any. */
  reference?: Maybe<Scalars['String']['output']>;
  /** The latest YIELD payload, if any. */
  returns?: Maybe<Scalars['AnyDefault']['output']>;
  /** Per-probe monotonic sequence of the latest event. */
  seq: Scalars['Int']['output'];
};

/** A single event of a probe, relayed payload-carrying (no lookups). `seq` orders the stream. */
export type ProbeEvent = {
  __typename?: 'ProbeEvent';
  createdAt: Scalars['DateTime']['output'];
  kind: TaskEventKind;
  message?: Maybe<Scalars['String']['output']>;
  probe: Scalars['ID']['output'];
  progress?: Maybe<Scalars['Int']['output']>;
  returns?: Maybe<Scalars['AnyDefault']['output']>;
  seq: Scalars['Int']['output'];
};

/** The input for a probe — a zero-persistence invocation. */
export type ProbeInput = {
  /** The action ID to probe */
  action?: InputMaybe<Scalars['ID']['input']>;
  /** The hash of the action to probe */
  actionHash?: InputMaybe<Scalars['ActionHash']['input']>;
  /** The args of the probe. A dictionary of ports and values */
  args: Scalars['Args']['input'];
  /** The implementation ID to probe directly */
  implementation?: InputMaybe<Scalars['ID']['input']>;
  /** An optional caller-side reference echoed to the agent */
  reference?: InputMaybe<Scalars['String']['input']>;
};

/** Live probe counts from redis — probes have no rows, so stats come from the TTL keyspace. */
export type ProbeStats = {
  __typename?: 'ProbeStats';
  /** The per-caller in-flight cap (PROBE_MAX_INFLIGHT_PER_CALLER). */
  maxInflight: Scalars['Int']['output'];
  /** The requesting caller's in-flight probes. */
  myInflight: Scalars['Int']['output'];
  /** Live (non-expired) probes across the whole instance — a bare count, not scoped. */
  totalLive: Scalars['Int']['output'];
};

/** A set of related actions forming a protocol. */
export type Protocol = {
  __typename?: 'Protocol';
  /** Associated actions. */
  actions: Array<Action>;
  /** Protocol ID. */
  id: Scalars['ID']['output'];
  /** Name of the protocol. */
  name: Scalars['String']['output'];
};


/** A set of related actions forming a protocol. */
export type ProtocolActionsArgs = {
  filters?: InputMaybe<ActionFilter>;
  ordering?: Array<ActionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

export type ProtocolFilter = {
  AND?: InputMaybe<ProtocolFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ProtocolFilter>;
  OR?: InputMaybe<ProtocolFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  name?: InputMaybe<StrFilterLookup>;
  search?: InputMaybe<Scalars['String']['input']>;
};

export type ProtocolOrder =
  { name: Ordering; };

export type Provides = {
  __typename?: 'Provides';
  key: Scalars['String']['output'];
  operator: DescriptorOperator;
  value?: Maybe<Scalars['Arg']['output']>;
};

export type ProvidesInput = {
  /** The key of the provision: the descriptor name the constraint reads, matched verbatim as one flat key of the candidate object (any non-empty string, e.g. 'axes' or '@mikro/n_space_axes') */
  key: Scalars['String']['input'];
  /** The operator for the provision */
  operator: DescriptorOperator;
  /** The value of the provision. This can be any JSON serializable value; IN/NOT_IN take a list, LTE/GTE a number, EXISTS none */
  value?: InputMaybe<Scalars['Arg']['input']>;
};

/** Delegates the port to a port of another action. */
export type ProxyAssignWidgetInput = {
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** The action to target: an action-dependency key of `target_dependency` when that is set. */
  targetAction: Scalars['String']['input'];
  /** The agent dependency (by key) that provides the targeted action; omitted: the implementing agent itself. */
  targetDependency?: InputMaybe<Scalars['String']['input']>;
  /** The port key on the targeted action. */
  targetPort: Scalars['String']['input'];
};

export type ProxyWidget = AssignWidget & {
  __typename?: 'ProxyWidget';
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  targetAction: Scalars['String']['output'];
  targetDependency?: Maybe<Scalars['String']['output']>;
  targetPort: Scalars['String']['output'];
};

export type Query = {
  __typename?: 'Query';
  _entities: Array<Maybe<_Entity>>;
  _service: _Service;
  /** Fetch a specific action. */
  action: Action;
  /** Statistics about actions and their implementations. */
  actionStats: ActionStats;
  /** List of all available actions. */
  actions: Array<Action>;
  /** Fetch a specific agent by ID or by app, version and device_id. */
  agent: Agent;
  /** Statistics about agents: how many (narrowed by filters, e.g. connected or kind) and when they registered or were last seen. */
  agentStats: AgentStats;
  /** Retrieve all compute agents. */
  agents: Array<Agent>;
  /** The stored asset of this reference ('sha256:...') in the caller's organization, or null if no agent has uploaded it. */
  asset?: Maybe<Asset>;
  /** The limits each kind of asset is held to when it is added. */
  assetPolicy: AssetPolicy;
  /** The built-in base catalog every definition and blok is validated against before any registered UI catalog (virtual: shipped with the server, not registered). */
  baseCatalog: BaseCatalog;
  /** Get a blok by ID. */
  blok: Blok;
  /** List of UI Blok. Leaves out the bloks a task made from its BSX to show: each goes with its task. */
  bloks: Array<Blok>;
  /** The html bloks registered to decorate the model of this reference. */
  bloksForModel: Array<Blok>;
  /** The html bloks registered to decorate any of these models (each names its own in `forModel`): one request for every model a scene shows. */
  bloksForModels: Array<Blok>;
  /** When things are taken: the bookings that overlap [start, end), earliest first, of one thing (identifier and object) or of all. A booking is scheduling, not enforcement; its times are its task's. */
  bookings: Array<Booking>;
  /** The lab calendar: planned work that overlaps [start, end), earliest first. Root tasks scheduled for a time (notBefore) or booking something; runs started at once, booking nothing, are left out. Narrowed to agents, to kinds of agent (people HUMAN, apps WEBSOCKET, server agents WEBHOOK), or to tasks booking one thing (identifier, object). At most 62 days. */
  calendar: Array<Task>;
  /** Materialize the latest state for a specific agent */
  checkout: StateValue;
  /** Materialize the latest states for a specific agent */
  checkoutAgent: AgentWithValues;
  /** List all registered clients. */
  clients: Array<Client>;
  /** Get a single collaboration by its key (lok's): what was put in it here */
  collaboration: Collaboration;
  /** List the organization's collaborations that hold tasks here: what a guest granted one sees of rekuest (a guest: the collaborations granted to them) */
  collaborations: Array<Collaboration>;
  /** How many collaborations hold tasks here (a guest: of those granted to them), and how many objects are in them */
  collaborationsStats: CollaborationStats;
  /** Fetch a dependency by ID. */
  dependency: Dependency;
  /** What assigning an implementation with these overwrites would bind, level by level, and what is unmet: a dry run of the assign's dependency resolution. */
  dependencyTree: DependencyTree;
  /** Fetch a descriptor by ID. */
  descriptor: StructureDescriptor;
  /** The descriptors the hub's services declare for the objects of the structures they host: searchable by key and description. Hub-wide. */
  descriptors: Array<StructureDescriptor>;
  /** Fetch a specific event. */
  event: TaskEvent;
  /** Fetch a firing by ID. */
  firing: Firing;
  /** The firing log: what became of each trigger for each signal it listened for. */
  firings: Array<Firing>;
  /** Get forward events after revision. */
  forwardEventsAfterRev: Array<Patch>;
  /** Fetch a hosted structure by ID. */
  hostedStructure: HostedStructure;
  /** The structures the hub's services host, as rows: searchable, with their descriptors. Hub-wide. */
  hostedStructures: Array<HostedStructure>;
  /** Get implementation by ID. */
  implementation: Implementation;
  /** Find implementation at given interface. */
  implementationAt: Implementation;
  /** All registered implementations. */
  implementations: Array<Implementation>;
  /** How much waits on you: open tasks in your inbox and holds you decide. */
  inboxCount: Scalars['Int']['output'];
  /** Fetch an interface by its '@package/key' identifier (derived from port identifiers). */
  interface: Interface;
  /** All interfaces referenced by the org's action ports (derived, not registered). */
  interfaces: Array<Interface>;
  /** How many of the organization's stored signals of this kind and structure satisfy the conditions: the uncapped count behind `matchingSignals`. Fires nothing. */
  matchingSignalCount: Scalars['Int']['output'];
  /** A dry run for a trigger not written yet: the organization's stored signals of this kind and structure whose descriptors satisfy the conditions, newest first. Fires nothing. */
  matchingSignals: Array<Signal>;
  /** Get a materialized blok by ID. */
  materializedBlok: MaterializedBlok;
  /** List of UI Blok. Leaves out the materializations made for a message: each is shown in its message and reached by its id. */
  materializedBloks: Array<MaterializedBlok>;
  /** Fetch a memory drawer by ID. */
  memoryDrawer: MemoryDrawer;
  /** All memory drawers. */
  memoryDrawers: Array<MemoryDrawer>;
  /** Fetch a memory shelve by ID. */
  memoryShelve: MemoryShelve;
  /** All memory shelves. */
  memoryShelves: Array<MemoryShelve>;
  /** Get a module by ID. */
  module: Module;
  /** Modules registered in the caller's organization: the components and operations UI apps can render and evaluate beyond the spec's catalogs. */
  modules: Array<Module>;
  /** Your auto list in this organization: the actions that run under your runs without asking you, newest first. With `action`, the entries for that action. An allowance of a single run is not listed. */
  myAllowances: Array<ActionAllowance>;
  /** Your own agent as a person (kind HUMAN), if you have one: what is given to it waits in your inbox. */
  myHumanAgent?: Maybe<Agent>;
  /** Find your implementation at a specific interface. */
  myImplementationAt: Implementation;
  /** Fetch the root tasks this client created (caller-scoped). */
  myTasks: Array<Task>;
  /** Get patch events between global revisions. */
  patchEventsBetweenGlobalRevs: Array<Patch>;
  /** Fetch a specific placement by ID. */
  placement: Placement;
  /** List all placements. */
  placements: Array<Placement>;
  /** Fetch a live (or lingering) probe by ID. Expired probes are gone — probes are never persisted. */
  probe: Probe;
  /** Live probe counts: instance-wide total plus your in-flight count and cap. */
  probeStats: ProbeStats;
  /** Retrieve protocols grouping actions. */
  protocols: Array<Protocol>;
  /** Fetch a client by ID. */
  resolution: Resolution;
  /** All resolutions. */
  resolutions: Array<Resolution>;
  /** Fetch resolved dependencies for a resolution. */
  resolvedImplementations: Array<Implementation>;
  /** The latest completed run of a PURE action with these exact args, or null — the replay primitive. Reuse decisions belong to the orchestrator. */
  reusableTaskFor?: Maybe<Task>;
  /** Fetch a schedule by ID. */
  schedule: Schedule;
  /** All schedules in the organization. */
  schedules: Array<Schedule>;
  /** Fetch a service of this hub by ID. Hub-wide. */
  service: Service;
  /** The services of this hub: what each hosts and emits. Hub-wide; a service is not an agent. */
  services: Array<Service>;
  /** Fetch a specific session by ID. */
  session: Session;
  /** Get session boundaries. */
  sessionBoundaries?: Maybe<SessionBoundary>;
  /** List all sessions. */
  sessions: Array<Session>;
  /** Retrieve shortcut by ID. */
  shortcut: Shortcut;
  /** List of shortcuts. */
  shortcuts: Array<Shortcut>;
  /** Fetch a signal by ID. */
  signal: Signal;
  /** The signals this hub's services declare they emit — what triggers can wait for. Hub-wide. */
  signalDeclarations: Array<SignalDeclaration>;
  /** Signals services sent about the organization's objects, for inspection. */
  signals: Array<Signal>;
  /** Actions whose name and description mean roughly what this action's do, nearest first: the org's other actions ranked by cosine distance between their embeddings. `filters` narrows the candidates like `actions` does; `maxDistance` (0 identical, 1 unrelated) cuts the tail, otherwise the nearest `limit` come back. Empty while the action has no vector yet or embeddings are off. */
  similarActions: Array<Action>;
  /** Get snapshots around revision. */
  snapshotsAroundRev: Array<Snapshot>;
  /** Fetch a specific space by ID. */
  space: Space;
  /** The space a blok's `room` names: where someone left each agent in it. Null until someone kept a pose there. */
  spaceByReference?: Maybe<Space>;
  /** List all spaces. */
  spaces: Array<Space>;
  /** Get a specific state by ID. */
  state: State;
  /** Get state at global revision. */
  stateAtGlobalRev: Array<Snapshot>;
  /** Retrieve state for a specific context. */
  stateFor: State;
  /** The states of the agents in the caller's organization. */
  states: Array<State>;
  /** Fetch a structure by its '@package/key' identifier: one a port references or a service hosts. */
  structure: Structure;
  /** Fetch a structure package by its key (derived from port identifiers). */
  structurePackage: StructurePackage;
  /** All structure packages referenced by the org's action ports (derived, not registered). */
  structurePackages: Array<StructurePackage>;
  /** All structures: those the org's action ports reference, and those a service of this hub hosts. */
  structures: Array<Structure>;
  /** The apps that provisioned the organization's agents (e.g. 'plugin_engine'), as lok signed them into their tokens, with how many agents each (narrowed by filters, e.g. connected). */
  supervisors: Array<Supervisor>;
  /** Fetch task by ID. */
  task: Task;
  /** Get task boundaries. */
  taskBoundaries?: Maybe<TaskBoundary>;
  /** Statistics about tasks and their states. */
  taskStats: TaskStats;
  /** All tasks. */
  tasks: Array<Task>;
  /** Retrieve test case by ID. */
  testCase: TestCase;
  /** All test cases. */
  testCases: Array<TestCase>;
  /** Get test result by ID. */
  testResult: TestResult;
  /** Test results associated with test cases. */
  testResults: Array<TestResult>;
  /** Get toolbox by ID. */
  toolbox: Toolbox;
  /** List of toolboxes containing shortcuts. */
  toolboxes: Array<Toolbox>;
  /** Fetch a trigger by ID. */
  trigger: Trigger;
  /** All triggers in the organization. */
  triggers: Array<Trigger>;
  /** Fetch a wiregram by ID. */
  wiregram: Wiregram;
  /** The automation documents the organization imported. */
  wiregrams: Array<Wiregram>;
};


export type Query_EntitiesArgs = {
  representations: Array<Scalars['_Any']['input']>;
};


export type QueryActionArgs = {
  agent?: InputMaybe<Scalars['ID']['input']>;
  hash?: InputMaybe<Scalars['ActionHash']['input']>;
  id?: InputMaybe<Scalars['ID']['input']>;
  implementation?: InputMaybe<Scalars['ID']['input']>;
  interface?: InputMaybe<Scalars['String']['input']>;
  matching?: InputMaybe<ActionDemandInput>;
  task?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryActionStatsArgs = {
  filters?: InputMaybe<ActionFilter>;
};


export type QueryActionsArgs = {
  filters?: InputMaybe<ActionFilter>;
  ordering?: Array<ActionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryAgentArgs = {
  app?: InputMaybe<Scalars['String']['input']>;
  deviceId?: InputMaybe<Scalars['String']['input']>;
  id?: InputMaybe<Scalars['ID']['input']>;
  version?: InputMaybe<Scalars['String']['input']>;
};


export type QueryAgentStatsArgs = {
  filters?: InputMaybe<AgentFilter>;
};


export type QueryAgentsArgs = {
  filters?: InputMaybe<AgentFilter>;
  ordering?: Array<AgentOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryAssetArgs = {
  ref: Scalars['String']['input'];
};


export type QueryBlokArgs = {
  id: Scalars['ID']['input'];
};


export type QueryBloksArgs = {
  filters?: InputMaybe<BlokFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryBloksForModelArgs = {
  ref: Scalars['String']['input'];
};


export type QueryBloksForModelsArgs = {
  refs: Array<Scalars['String']['input']>;
};


export type QueryBookingsArgs = {
  end: Scalars['DateTime']['input'];
  identifier?: InputMaybe<Scalars['String']['input']>;
  object?: InputMaybe<Scalars['ID']['input']>;
  start: Scalars['DateTime']['input'];
};


export type QueryCalendarArgs = {
  agentKinds?: InputMaybe<Array<AgentKind>>;
  agents?: InputMaybe<Array<Scalars['ID']['input']>>;
  end: Scalars['DateTime']['input'];
  identifier?: InputMaybe<Scalars['String']['input']>;
  object?: InputMaybe<Scalars['ID']['input']>;
  start: Scalars['DateTime']['input'];
};


export type QueryCheckoutArgs = {
  backwardPatchCount?: Scalars['Int']['input'];
  forwardPatchCount?: Scalars['Int']['input'];
  globalRevision?: InputMaybe<Scalars['Int']['input']>;
  sessionId?: InputMaybe<Scalars['ID']['input']>;
  state: Scalars['ID']['input'];
  timestamp?: InputMaybe<Scalars['DateTime']['input']>;
};


export type QueryCheckoutAgentArgs = {
  agent: Scalars['ID']['input'];
  backwardPatchCount?: Scalars['Int']['input'];
  forwardPatchCount?: Scalars['Int']['input'];
  globalRevision?: InputMaybe<Scalars['Int']['input']>;
  sessionId?: InputMaybe<Scalars['ID']['input']>;
  timestamp?: InputMaybe<Scalars['DateTime']['input']>;
};


export type QueryClientsArgs = {
  filters?: InputMaybe<ClientFilter>;
  ordering?: Array<ClientOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryCollaborationArgs = {
  key: Scalars['ID']['input'];
};


export type QueryCollaborationsArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryDependencyArgs = {
  id: Scalars['ID']['input'];
};


export type QueryDependencyTreeArgs = {
  input: DependencyTreeInput;
};


export type QueryDescriptorArgs = {
  id: Scalars['ID']['input'];
};


export type QueryDescriptorsArgs = {
  filters?: InputMaybe<StructureDescriptorFilter>;
  ordering?: Array<StructureDescriptorOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryEventArgs = {
  id: Scalars['ID']['input'];
};


export type QueryFiringArgs = {
  id: Scalars['ID']['input'];
};


export type QueryFiringsArgs = {
  filters?: InputMaybe<FiringFilter>;
  ordering?: Array<FiringOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryForwardEventsAfterRevArgs = {
  count?: Scalars['Int']['input'];
  globalRevision: Scalars['Int']['input'];
  sessionId?: InputMaybe<Scalars['String']['input']>;
  stateId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryHostedStructureArgs = {
  id: Scalars['ID']['input'];
};


export type QueryHostedStructuresArgs = {
  filters?: InputMaybe<HostedStructureFilter>;
  ordering?: Array<HostedStructureOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryImplementationArgs = {
  id: Scalars['ID']['input'];
};


export type QueryImplementationAtArgs = {
  actionHash?: InputMaybe<Scalars['String']['input']>;
  agent: Scalars['ID']['input'];
  demand?: InputMaybe<ActionDemandInput>;
  interface?: InputMaybe<Scalars['String']['input']>;
};


export type QueryImplementationsArgs = {
  filters?: InputMaybe<ImplementationFilter>;
  ordering?: Array<ImplementationOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryInterfaceArgs = {
  identifier: Scalars['ID']['input'];
};


export type QueryInterfacesArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QueryMatchingSignalCountArgs = {
  conditions?: InputMaybe<Scalars['AnyDefault']['input']>;
  identifier: Scalars['String']['input'];
  kind: SignalKind;
};


export type QueryMatchingSignalsArgs = {
  conditions?: InputMaybe<Scalars['AnyDefault']['input']>;
  identifier: Scalars['String']['input'];
  kind: SignalKind;
  limit?: Scalars['Int']['input'];
};


export type QueryMaterializedBlokArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMaterializedBloksArgs = {
  filters?: InputMaybe<MaterializedBlokFilter>;
  ordering?: Array<MaterializedBlokOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMemoryDrawerArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMemoryDrawersArgs = {
  filters?: InputMaybe<MemoryDrawerFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMemoryShelveArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMemoryShelvesArgs = {
  filters?: InputMaybe<MemoryShelveFilter>;
  ordering?: Array<MemoryShelveOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryModuleArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMyAllowancesArgs = {
  action?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryMyImplementationAtArgs = {
  actionId?: InputMaybe<Scalars['ID']['input']>;
  interface?: InputMaybe<Scalars['String']['input']>;
};


export type QueryPatchEventsBetweenGlobalRevsArgs = {
  fromGlobalRevision: Scalars['Int']['input'];
  sessionId?: InputMaybe<Scalars['String']['input']>;
  stateIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  toGlobalRevision: Scalars['Int']['input'];
};


export type QueryPlacementArgs = {
  id: Scalars['ID']['input'];
};


export type QueryPlacementsArgs = {
  filters?: InputMaybe<PlacementFilter>;
  ordering?: Array<PlacementOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryProbeArgs = {
  id: Scalars['ID']['input'];
};


export type QueryProtocolsArgs = {
  filters?: InputMaybe<ProtocolFilter>;
  ordering?: Array<ProtocolOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryResolutionArgs = {
  id: Scalars['ID']['input'];
};


export type QueryResolutionsArgs = {
  filters?: InputMaybe<ResolutionFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryResolvedImplementationsArgs = {
  dependencyKey?: InputMaybe<Scalars['String']['input']>;
  methodKey?: InputMaybe<Scalars['String']['input']>;
  resolution: Scalars['ID']['input'];
};


export type QueryReusableTaskForArgs = {
  actionHash: Scalars['String']['input'];
  args: Scalars['Args']['input'];
};


export type QueryScheduleArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySchedulesArgs = {
  filters?: InputMaybe<ScheduleFilter>;
  ordering?: Array<ScheduleOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryServiceArgs = {
  id: Scalars['ID']['input'];
};


export type QueryServicesArgs = {
  name?: InputMaybe<Scalars['String']['input']>;
};


export type QuerySessionArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySessionBoundariesArgs = {
  sessionId: Scalars['ID']['input'];
  stateId?: InputMaybe<Scalars['ID']['input']>;
};


export type QuerySessionsArgs = {
  filters?: InputMaybe<SessionFilter>;
  ordering?: Array<SessionOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryShortcutArgs = {
  id: Scalars['ID']['input'];
};


export type QueryShortcutsArgs = {
  filters?: InputMaybe<ShortcutFilter>;
  ordering?: Array<ShortcutOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QuerySignalArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySignalDeclarationsArgs = {
  identifier?: InputMaybe<Scalars['String']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QuerySignalsArgs = {
  filters?: InputMaybe<SignalFilter>;
  ordering?: Array<SignalOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QuerySimilarActionsArgs = {
  action: Scalars['ID']['input'];
  filters?: InputMaybe<ActionFilter>;
  limit?: Scalars['Int']['input'];
  maxDistance?: InputMaybe<Scalars['Float']['input']>;
};


export type QuerySnapshotsAroundRevArgs = {
  after?: Scalars['Int']['input'];
  before?: Scalars['Int']['input'];
  revision: Scalars['Int']['input'];
  sessionId?: InputMaybe<Scalars['String']['input']>;
  stateId?: InputMaybe<Scalars['ID']['input']>;
};


export type QuerySpaceArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySpaceByReferenceArgs = {
  room: Scalars['String']['input'];
};


export type QuerySpacesArgs = {
  filters?: InputMaybe<SpaceFilter>;
  ordering?: Array<SpaceOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryStateArgs = {
  id: Scalars['ID']['input'];
};


export type QueryStateAtGlobalRevArgs = {
  globalRevision: Scalars['Int']['input'];
  sessionId?: InputMaybe<Scalars['String']['input']>;
  stateId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryStateForArgs = {
  agent: Scalars['ID']['input'];
  demand?: InputMaybe<StateDemandInput>;
  stateHash?: InputMaybe<Scalars['String']['input']>;
};


export type QueryStatesArgs = {
  filters?: InputMaybe<StateFilter>;
  ordering?: Array<StateOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryStructureArgs = {
  identifier: Scalars['ID']['input'];
};


export type QueryStructurePackageArgs = {
  key: Scalars['ID']['input'];
};


export type QueryStructurePackagesArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QueryStructuresArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QuerySupervisorsArgs = {
  filters?: InputMaybe<AgentFilter>;
};


export type QueryTaskArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTaskBoundariesArgs = {
  correlationId: Scalars['String']['input'];
  stateId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryTaskStatsArgs = {
  filters?: InputMaybe<TaskFilter>;
};


export type QueryTasksArgs = {
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryTestCaseArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTestCasesArgs = {
  filters?: InputMaybe<TestCaseFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryTestResultArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTestResultsArgs = {
  filters?: InputMaybe<TestResultFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryToolboxArgs = {
  id: Scalars['ID']['input'];
};


export type QueryToolboxesArgs = {
  filters?: InputMaybe<ToolboxFilter>;
  ordering?: Array<ToolboxOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryTriggerArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTriggersArgs = {
  filters?: InputMaybe<TriggerFilter>;
  ordering?: Array<TriggerOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryWiregramArgs = {
  id: Scalars['ID']['input'];
};


export type QueryWiregramsArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** Give a scheduled task to another agent (name an agent or an implementation). */
export type ReassignInput = {
  /** The agent to take it: its implementation of the task's action */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** The implementation to take it, of the task's action */
  implementation?: InputMaybe<Scalars['ID']['input']>;
  /** The scheduled task */
  task: Scalars['ID']['input'];
};

export type RefreshUploadInput = {
  storeId: Scalars['String']['input'];
};

/** Register a module (upsert by name, scoped to the caller's organization): the components and operations a UI app can render and evaluate beyond the spec's catalogs. */
export type RegisterModuleInput = {
  /** The spec's versioned catalogs (blok language v2) this UI implements whole, as name@version ('ui@1', 'scene@1'). Its `components` are what it draws beyond them. */
  catalogs?: Array<Scalars['String']['input']>;
  /** The components this module can render. */
  components?: Array<CatalogComponentInput>;
  /** Human-readable description of the module. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The module name. Bloks (`module`) and definitions (`catalogs`) reference it by this name; registering again replaces the previous components and operations. */
  name: Scalars['String']['input'];
  /** The pure operations this module can evaluate for UtilCalls. */
  operations?: Array<CatalogOperationInput>;
  /** Default widgets per port kind and/or structure identifier. A UI renders them for ports that declare no widget; an identifier match beats a kind match. Each widget is validated against this module plus base at registration. */
  widgetDefaults?: Array<WidgetDefaultInput>;
};

/** Profile information for a user. */
export type Release = {
  __typename?: 'Release';
  /** The app this release belongs to. */
  app: App;
  /** Unique ID of the release. */
  id: Scalars['ID']['output'];
  /** Version string of the release. */
  version: Scalars['String']['output'];
};

/** Remix agents' own bloks into one custom blok that draws them together, installed on those agents. */
export type RemixBlokInput = {
  /** The agents' own bloks (their materializations) to remix, in the order they are drawn: from one agent or several. All panels, or all scenes. */
  materializedBloks: Array<Scalars['ID']['input']>;
  /** The custom blok's name. Defaults to the names of the bloks it remixes. */
  name?: InputMaybe<Scalars['String']['input']>;
};

/** Ask for a grant to upload one asset: one the caller's agent declares, or, for an admin, one an agent of the organization names a source for. */
export type RequestAssetUploadInput = {
  /** The asset's reference, as the agent declared it: 'sha256:' and the hex SHA-256 of its exact bytes. */
  ref: Scalars['String']['input'];
  /** The size of the fetched file in bytes, for an asset declared without one. Ignored when the declaration has a size. */
  size?: InputMaybe<Scalars['Int']['input']>;
};

export type RequestMediaAccessInput = {
  storeId: Scalars['String']['input'];
};

export type RequestMediaUploadInput = {
  contentType?: InputMaybe<Scalars['String']['input']>;
  fileSize: Scalars['ByteCount']['input'];
  originalFileName: Scalars['String']['input'];
};

export type Requires = {
  __typename?: 'Requires';
  key: Scalars['String']['output'];
  operator: DescriptorOperator;
  value?: Maybe<Scalars['Arg']['output']>;
};

export type RequiresInput = {
  /** The key of the requirement: the descriptor name the constraint reads, matched verbatim as one flat key of the candidate object (any non-empty string, e.g. 'axes' or '@mikro/n_space_axes') */
  key: Scalars['String']['input'];
  /** The operator for the requirement */
  operator: DescriptorOperator;
  /** The value of the requirement. This can be any JSON serializable value; IN/NOT_IN take a list, LTE/GTE a number, EXISTS none */
  value?: InputMaybe<Scalars['Arg']['input']>;
};

/** Move a scheduled task. */
export type RescheduleInput = {
  /** A new duration, in seconds; not set keeps it */
  durationSeconds?: InputMaybe<Scalars['Int']['input']>;
  /** When it should run instead */
  notBefore: Scalars['DateTime']['input'];
  /** The scheduled task */
  task: Scalars['ID']['input'];
};

/** Forget where an agent was left in a space, so the blok that places it decides again. */
export type ResetPlacementInput = {
  /** The agent whose kept pose is forgotten. */
  agent: Scalars['ID']['input'];
  /** The space's reference. */
  room: Scalars['String']['input'];
};

/** Represents a resolution for a blok. */
export type Resolution = {
  __typename?: 'Resolution';
  /** User who created the resolution. */
  creator: User;
  /** Unique ID of the resolution. */
  id: Scalars['ID']['output'];
  implementation: Implementation;
  /** Name of the resolution. */
  name: Scalars['String']['output'];
  /** Organization that owns this resolution. */
  organization: Organization;
  /** Timestamp when the resolution was created. */
  resolvedAt: Scalars['DateTime']['output'];
  /** List of resolved dependencies for this resolution. */
  resolvedDependencies: Array<ResolvedDependency>;
};


/** Represents a resolution for a blok. */
export type ResolutionResolvedDependenciesArgs = {
  filters?: InputMaybe<ResolvedDependencyFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A way to filter test cases */
export type ResolutionFilter = {
  AND?: InputMaybe<ResolutionFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ResolutionFilter>;
  OR?: InputMaybe<ResolutionFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  name?: InputMaybe<StrFilterLookup>;
};

export type ResolvedAgentDependency = {
  __typename?: 'ResolvedAgentDependency';
  /** The dependency as its implementation declares it, while it still declares it. */
  dependency?: Maybe<Dependency>;
  /** Get the key of the resolved dependency. */
  key: Scalars['String']['output'];
  /** Whether you could do this dependency yourself (doItMyself). Only a dry run says so. */
  manualPossible: Scalars['Boolean']['output'];
  /** Why this dependency cannot be done by hand, when it cannot. Only a dry run says so. */
  manualRefusal?: Maybe<Scalars['String']['output']>;
  /** Get a specific argument by key. */
  mappedAgents: Array<AgentMapping>;
  /** Why an assign would refuse this dependency as it is bound here. Only a dry run (dependencyTree) says so; null when it is met. */
  unmet?: Maybe<Scalars['String']['output']>;
  /** Get a specific argument by key. */
  values?: Maybe<Scalars['String']['output']>;
};

/** A `<local>` of a blok's tree as it resolves: its kind always set (inferred from its default, the argument it borrows with `like`, the task argument it is passed to or the control bound to it when the blok left it out; ANY when nothing tells). */
export type ResolvedBlokLocal = {
  __typename?: 'ResolvedBlokLocal';
  children?: Maybe<Array<ArgPort>>;
  choices?: Maybe<Array<Choice>>;
  default?: Maybe<Scalars['AnyDefault']['output']>;
  description?: Maybe<Scalars['String']['output']>;
  dimension?: Maybe<Scalars['String']['output']>;
  effects?: Maybe<Array<Effect>>;
  identifier?: Maybe<Scalars['Identifier']['output']>;
  key: Scalars['String']['output'];
  kind: LocalKind;
  label?: Maybe<Scalars['String']['output']>;
  node: Scalars['String']['output'];
  nullable: Scalars['Boolean']['output'];
  persist: Scalars['Boolean']['output'];
  proposedUnits?: Maybe<Array<Scalars['String']['output']>>;
  referenceUnit?: Maybe<Scalars['String']['output']>;
  requires?: Maybe<Array<Requires>>;
  validators?: Maybe<Array<Validator>>;
  widget?: Maybe<AssignWidget>;
};

/** Represents a dependency that has been resolved to a specific implementation. */
export type ResolvedDependency = {
  __typename?: 'ResolvedDependency';
  /** The original dependency. */
  dependency: Dependency;
  /** Resolution for streaming data down to this dependency. */
  downStreamResolution?: Maybe<Resolution>;
  /** Unique ID of the resolved dependency. */
  id: Scalars['ID']['output'];
  /** The implementation that resolves the dependency. */
  implementation: Implementation;
  /** The key of the resolved dependency. */
  key: Scalars['String']['output'];
  /** The resolution key associated with this resolved dependency. */
  resolutionKey: Scalars['String']['output'];
};

/** A way to filter resolved dependencies */
export type ResolvedDependencyFilter = {
  AND?: InputMaybe<ResolvedDependencyFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ResolvedDependencyFilter>;
  OR?: InputMaybe<ResolvedDependencyFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
};

/** The input for mapping dependencies to implementations in a agent. */
export type ResolvedDependencyInput = {
  /** Whether this dependency should be automatically resolved by the system. If true, the system will attempt to find a agent that can resolve this dependency and assign it to the action when the action is assigned. This is used to enable automatic resolution of dependencies without requiring the user to specify a specific agent for the dependency. */
  autoResolve?: Scalars['Boolean']['input'];
  /** The key of the dependency to map. This is used to identify the dependency in the system. */
  key: Scalars['String']['input'];
  /** The list of mapped agents to map to implementations in agents. This is used to identify the mapped agents in the system. */
  mappedAgents: Array<MappedAgentInput>;
};

/** A thing a task occupies while it runs. */
export type ResourceInput = {
  /** The structure identifier, e.g. @mikro/setup */
  identifier: Scalars['String']['input'];
  /** The object's id within its structure */
  object: Scalars['ID']['input'];
};

/** The input for resuming a task. */
export type ResumeInput = {
  /** Resume only until the next breakpoint instead of running on freely. */
  step?: Scalars['Boolean']['input'];
  /** The task ID to resume */
  task: Scalars['ID']['input'];
};

/** The input for resuming a paused probe. Idempotent: resuming a finished probe is a no-op. */
export type ResumeProbeInput = {
  /** The probe ID to resume */
  probe: Scalars['ID']['input'];
};

export type ReturnPort = {
  __typename?: 'ReturnPort';
  children?: Maybe<Array<ReturnPort>>;
  choices?: Maybe<Array<Choice>>;
  description?: Maybe<Scalars['String']['output']>;
  dimension?: Maybe<Scalars['String']['output']>;
  effects?: Maybe<Array<Effect>>;
  identifier?: Maybe<Scalars['Identifier']['output']>;
  key: Scalars['String']['output'];
  kind: PortKind;
  label?: Maybe<Scalars['String']['output']>;
  nullable: Scalars['Boolean']['output'];
  proposedUnits?: Maybe<Array<Scalars['String']['output']>>;
  provides?: Maybe<Array<Provides>>;
  referenceUnit?: Maybe<Scalars['String']['output']>;
  widget?: Maybe<ReturnWidget>;
};

/**
 * A Port is a single input or output of an action, identified by its `key` and typed by its `kind`.
 *
 *     STRUCTURE, MEMORY_STRUCTURE and INTERFACE ports carry an `identifier` of the form `@package/key`
 *     (e.g. `@mikro/image`); ports with the same identifier are compatible. LIST and DICT ports have one
 *     child (the item type), UNION ports two or more (the variants), MODEL ports one per field. ENUM ports
 *     declare `choices`. See docs/design/ports.md for the full table.
 *
 */
export type ReturnPortInput = {
  /** The child ports (used for list, dict, union and model ports). */
  children?: InputMaybe<Array<ReturnPortInput>>;
  /** The values the port accepts (required for ENUM; optional for INT, FLOAT, STRING). Rendered by CHOICE widgets. */
  choices?: InputMaybe<Array<ChoiceInput>>;
  /** The description of the port. This is the text that is displayed in the UI when the user hovers over the port */
  description?: InputMaybe<Scalars['String']['input']>;
  /** For QUANTITY ports: the pint dimensionality string, e.g. "[mass] * [length] ** 2 / [time] ** 3 / [current]". This is the wiring-compatibility key between quantity ports. */
  dimension?: InputMaybe<Scalars['String']['input']>;
  /** The effects of the port */
  effects?: InputMaybe<Array<EffectInput>>;
  /** The identifier of the port's type, of the form @package/key. Required for STRUCTURE, MEMORY_STRUCTURE and INTERFACE, where it is the only identity a value has; optional for MODEL and ENUM, where it names the class or enum the port was built from so that agents can map a value back to it. */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** The key of the port: unique among its siblings, free of '..', not 'value'. LIST/DICT item ports are conventionally keyed '...'. */
  key: Scalars['String']['input'];
  /** The kind of the port. This is the type of the port. Can be either int, string, structure, list, bool, dict, float, date, union or model */
  kind: PortKind;
  /** The label of the port. This is the text that is displayed in the UI */
  label?: InputMaybe<Scalars['String']['input']>;
  /** Whether the port is nullable or not. If the port is nullable, it can be set to null. If the port is not nullable, it cannot be set to null */
  nullable?: Scalars['Boolean']['input'];
  /** For QUANTITY ports: units offered as a dropdown in the UI, e.g. ["pF", "nF", "uF"]. Proposals only — any unit of the same dimension remains valid input. */
  proposedUnits?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The provisions for the port. Provisions are key-value pairs that can be used to add additional metadata to a port. When using rekuest's action search, you can filter actions based on their port provisions */
  provides?: InputMaybe<Array<ProvidesInput>>;
  /** For QUANTITY ports: the canonical/reference unit of the physical quantity, e.g. "volt" or "farad". It is the default selection and the key used to resolve the concrete quantity type; other units of the same dimension are still allowed. */
  referenceUnit?: InputMaybe<Scalars['String']['input']>;
  /** The return widget to use for this port, discriminated by `kind`. */
  widget?: InputMaybe<ReturnWidgetInput>;
};

export type ReturnWidget = {
  kind: ReturnWidgetKind;
};

/** A return widget: the UI element used to display a port's value, as a discriminated union over `kind`. Only the fields of the chosen kind may be set; see the `*ReturnWidgetInput` members. */
export type ReturnWidgetInput = {
  /** (CUSTOM) The catalog component to render. The returned value is in scope as the reserved root `value`. */
  component?: InputMaybe<Scalars['String']['input']>;
  /** Which kind of return widget this is; decides which other fields are read. */
  kind: ReturnWidgetKind;
  /** (CUSTOM) Props of the component; value_paths may only reference `value`, agent calls are not allowed. */
  props?: InputMaybe<Array<ComponentPropInput>>;
};

export { ReturnWidgetKind };

/** Make an earlier revision's content a blok's head again. */
export type RevertBlokInput = {
  /** The revision the caller saw as the head; refused when the head moved since. */
  base: Scalars['ID']['input'];
  /** The custom blok. */
  blok: Scalars['ID']['input'];
  /** Why, in a sentence. Defaults to 'Back to revision <n>'. */
  message?: InputMaybe<Scalars['String']['input']>;
  /** The task making the change (one the caller's agent runs). */
  task?: InputMaybe<Scalars['ID']['input']>;
  /** The revision whose content comes back. */
  to: Scalars['ID']['input'];
};

/** A dependency as a blok revision declares it. */
export type RevisionDependency = {
  __typename?: 'RevisionDependency';
  /** Only agents of this app may be bound to it. */
  app?: Maybe<Scalars['String']['output']>;
  description?: Maybe<Scalars['String']['output']>;
  key: Scalars['String']['output'];
  optional: Scalars['Boolean']['output'];
  /** Only agents of this version may be bound to it. */
  version?: Maybe<Scalars['String']['output']>;
};

/** Take an allowance off your auto list: the action is asked for again. */
export type RevokeAllowanceInput = {
  /** The allowance to remove */
  id: Scalars['ID']['input'];
};

/** Slim snapshot of a schedule or trigger for the change feeds. */
export type RuleChange = {
  __typename?: 'RuleChange';
  consecutiveFailures: Scalars['Int']['output'];
  enabled: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  lastError?: Maybe<Scalars['String']['output']>;
  lastFiredAt?: Maybe<Scalars['DateTime']['output']>;
  name: Scalars['String']['output'];
  runCount: Scalars['Int']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

/** A schedule or trigger was created, changed (by a user, or by its runs) or deleted. */
export type RuleChangeEvent = {
  __typename?: 'RuleChangeEvent';
  create?: Maybe<RuleChange>;
  delete?: Maybe<Scalars['ID']['output']>;
  update?: Maybe<RuleChange>;
};

/** Keep where an agent stands in a space, for everyone. */
export type SavePlacementInput = {
  /** Where it stands: a 4x4 affine matrix, row-major, in meters with Y up, from the agent's model into the space. */
  affineMatrix: Array<Array<Scalars['Float']['input']>>;
  /** The agent whose pose is kept. */
  agent: Scalars['ID']['input'];
  /** The dependency key it was placed under (`robot`). */
  role: Scalars['String']['input'];
  /** The space's reference: a blok's `room` (a URI such as `room:helsinki-lab`, or `app/<identifier>/<key>`). The space is made when none has it yet. */
  room: Scalars['String']['input'];
};

/** A recurring assignment of one action. It owns at most one waiting run at a time: the next one, a delayed task. */
export type Schedule = {
  __typename?: 'Schedule';
  /** The action every run assigns. */
  action: Action;
  /** The agent every run is pinned to, if any. */
  agent?: Maybe<Agent>;
  /** The args every run is assigned with. */
  args: Scalars['AnyDefault']['output'];
  /** The identity every run is assigned as. */
  caller: Caller;
  /** Whether slots missed during downtime are run late, in order, instead of skipped. */
  catchUp: Scalars['Boolean']['output'];
  /** Runs in a row that ended FAILED or CRITICAL. */
  consecutiveFailures: Scalars['Int']['output'];
  /** Creation timestamp. */
  createdAt: Scalars['DateTime']['output'];
  /** A five-field cron line, read in `timezone` (exclusive with intervalSeconds). */
  cron?: Maybe<Scalars['String']['output']>;
  /** What the schedule is for. */
  description?: Maybe<Scalars['String']['output']>;
  /** A disabled schedule creates no runs. */
  enabled: Scalars['Boolean']['output'];
  /** No run is planned after this moment. */
  endsAt?: Maybe<Scalars['DateTime']['output']>;
  /** Whether runs are created as ephemeral tasks. */
  ephemeralRuns: Scalars['Boolean']['output'];
  /** Whether it stopped by itself: its end passed, or its last allowed run is over. */
  exhausted: Scalars['Boolean']['output'];
  /** Unique ID of the schedule. */
  id: Scalars['ID']['output'];
  /** The implementation interface on the pinned agent. */
  interface?: Maybe<Scalars['String']['output']>;
  /** Run every N seconds (exclusive with cron). */
  intervalSeconds?: Maybe<Scalars['Int']['output']>;
  /** Why the last run failed, or why the next one could not be created. */
  lastError?: Maybe<Scalars['String']['output']>;
  /** When `lastError` was written. */
  lastErrorAt?: Maybe<Scalars['DateTime']['output']>;
  /** When it last created a run. */
  lastFiredAt?: Maybe<Scalars['DateTime']['output']>;
  /** When its newest run was created; null when it never ran (or its runs were since deleted by retention). */
  lastRunAt?: Maybe<Scalars['DateTime']['output']>;
  /** No run is planned once it created this many. */
  maxRuns?: Maybe<Scalars['Int']['output']>;
  /** Human-readable name. */
  name: Scalars['String']['output'];
  /** The next run: the one waiting for its slot, else the newest one still executing. Null while the next run is being planned, or when disabled or ended. */
  nextRun?: Maybe<Task>;
  /** Whether a run may start while the previous one is open. */
  overlap: ScheduleOverlap;
  /** The policy of every run it creates: ASK holds a child an agent asks for until a person approves it, AUTO runs it unattended. */
  policy: TaskPolicy;
  /** Runs it created so far. */
  runCount: Scalars['Int']['output'];
  /** The most recent runs, newest first. */
  runs: Array<Task>;
  /** The IANA zone the cron line is read in. */
  timezone: Scalars['String']['output'];
  /** The next slots of its timing after now. What the timing says, not a promise: a disabled or ended schedule runs none, and without overlap a slot that passes while a run is open is skipped. */
  upcoming: Array<Scalars['DateTime']['output']>;
  /** Last update timestamp. */
  updatedAt: Scalars['DateTime']['output'];
  /** What the wiregram's document calls this schedule. */
  wireKey?: Maybe<Scalars['String']['output']>;
  /** The wiregram that owns this schedule, if it was imported with one. */
  wiregram?: Maybe<Wiregram>;
};


/** A recurring assignment of one action. It owns at most one waiting run at a time: the next one, a delayed task. */
export type ScheduleRunsArgs = {
  limit?: Scalars['Int']['input'];
};


/** A recurring assignment of one action. It owns at most one waiting run at a time: the next one, a delayed task. */
export type ScheduleUpcomingArgs = {
  count?: Scalars['Int']['input'];
};

/** A way to filter schedules */
export type ScheduleFilter = {
  AND?: InputMaybe<ScheduleFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ScheduleFilter>;
  OR?: InputMaybe<ScheduleFilter>;
  /** Filter by the action the rule runs */
  action?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the agent the rule's runs are pinned to */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Keep only enabled (true) or only disabled (false) rules */
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  /** Keep only rules whose last run or firing failed (true), or only those in good standing (false) */
  failing?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Keep schedules that mention this text: in their name or description, in the action or agent they run, its interface, their cron line, or the wiregram they came from */
  search?: InputMaybe<Scalars['String']['input']>;
};

/** Identify a schedule. */
export type ScheduleIdInput = {
  id: Scalars['ID']['input'];
};

export type ScheduleOrder =
  { consecutiveFailures: Ordering; createdAt?: never; name?: never; updatedAt?: never; }
  |  { consecutiveFailures?: never; createdAt: Ordering; name?: never; updatedAt?: never; }
  |  { consecutiveFailures?: never; createdAt?: never; name: Ordering; updatedAt?: never; }
  |  { consecutiveFailures?: never; createdAt?: never; name?: never; updatedAt: Ordering; };

/** Whether a schedule's run may start while its previous one is still open. SKIP: the next run is planned once the previous finished. ALLOW: it is planned as soon as the previous was handed over, so runs may overlap. */
export enum ScheduleOverlap {
  Allow = 'ALLOW',
  Skip = 'SKIP'
}

/** What an assign does when what it books is taken. NOW_ONLY: refuse a task that should run now. ALLOW_SCHEDULE: schedule it at the first time everything it books is free. A task scheduled for later is never refused for a clash. */
export enum SchedulePolicy {
  AllowSchedule = 'ALLOW_SCHEDULE',
  NowOnly = 'NOW_ONLY'
}

export type SearchAssignWidget = AssignWidget & {
  __typename?: 'SearchAssignWidget';
  dependencies?: Maybe<Array<Scalars['String']['output']>>;
  filters?: Maybe<Array<ArgPort>>;
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  placeholder?: Maybe<Scalars['String']['output']>;
  query: Scalars['String']['output'];
  ward: Scalars['String']['output'];
};

/** A search over a ward for STRUCTURE ports (or lists of them). */
export type SearchAssignWidgetInput = {
  /** The other ports (port paths, `..` traverses children) whose values the query may reference. */
  dependencies?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter ports whose values are passed to the query as variables named by their keys. */
  filters?: InputMaybe<Array<ArgPortInput>>;
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** The placeholder text. */
  placeholder?: InputMaybe<Scalars['String']['input']>;
  /** The GraphQL query the ward executes to populate the choices. Must be a single `query` operation declaring `$search: String` and `$values: [ID!]`, plus one variable per filter port key. */
  query: Scalars['SearchQuery']['input'];
  /** The ward (service) that executes the query. */
  ward: Scalars['String']['input'];
};

/** A service of this hub (mikro, kabinet, …): the structures it hosts and the signals it emits, the same for every organization. Not an agent, and it has none: a service says what exists, agents say what can be done. */
export type Service = {
  __typename?: 'Service';
  /** What the service says it is. */
  description?: Maybe<Scalars['String']['output']>;
  /** Unique ID of the service. */
  id: Scalars['ID']['output'];
  /** The identity the service signs as, e.g. live.arkitekt.mikro. */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The name the service is known by on this hub. */
  name: Scalars['String']['output'];
  /** The signals it declares it emits. */
  signals: Array<SignalDeclaration>;
  /** The structures it hosts. */
  structures: Array<Structure>;
};

/** A session representing a continuous interaction of an agent with the system. */
export type Session = {
  __typename?: 'Session';
  agent: Agent;
  id: Scalars['ID']['output'];
  patches: Array<Patch>;
  snapshots: Array<Snapshot>;
  /** When the session started. */
  startedAt: Scalars['DateTime']['output'];
};

export type SessionBoundary = {
  __typename?: 'SessionBoundary';
  endGlobalRevision?: Maybe<Scalars['Int']['output']>;
  endTime?: Maybe<Scalars['DateTime']['output']>;
  sessionId: Scalars['String']['output'];
  startGlobalRevision?: Maybe<Scalars['Int']['output']>;
  startTime?: Maybe<Scalars['DateTime']['output']>;
};

/** A way to filter sessions */
export type SessionFilter = {
  AND?: InputMaybe<SessionFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<SessionFilter>;
  OR?: InputMaybe<SessionFilter>;
  /** Filter by space */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
};

export type SessionOrder =
  /** When the session started. */
  { startedAt: Ordering; };

/** Put what a workflow created in a collaboration, as it is now */
export type ShareWorkflowInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** Only say what would be put in, and what left out */
  dryRun?: Scalars['Boolean']['input'];
  /** The collaboration's name, kept here when this puts the first things in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** The workflow: the id of the task a person started, the root of every task it caused */
  rootTask: Scalars['ID']['input'];
};

/** An object, by its structure and id */
export type SharedObject = {
  __typename?: 'SharedObject';
  /** The structure the object is known by: @mikro/scene */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The object's id */
  object: Scalars['ID']['output'];
};

export type ShelveInMemoryDrawerInput = {
  /** The description of the drawer. This is used to identify the drawer in the system. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The identifier of the drawer. This is used to identify the drawer in the system. */
  identifier: Scalars['Identifier']['input'];
  /** The label of the drawer. This is used to identify the drawer in the system. */
  label?: InputMaybe<Scalars['String']['input']>;
  /** The resource ID of the drawer. */
  resourceId: Scalars['String']['input'];
};

/** Shortcut to an action with preset arguments. */
export type Shortcut = {
  __typename?: 'Shortcut';
  /** The associated action. */
  action: Action;
  /** The agent the shortcut is pinned to (with `interface`): it runs there. Null when it is not pinned, or its agent is gone. */
  agent?: Maybe<Agent>;
  /** Allow quick execution without modification. */
  allowQuick: Scalars['Boolean']['output'];
  /** Input ports for the shortcut's action.dd */
  args: Array<ArgPort>;
  /** Which shortcut should be bound to this Action by default. 0 means no binding. */
  bindNumber?: Maybe<Scalars['Int']['output']>;
  /** Who an admin pinned this shortcut for, and where (app, client, device). */
  bindings: Array<ShortcutBinding>;
  /** Optional description. */
  description?: Maybe<Scalars['String']['output']>;
  /** Shortcut ID. */
  id: Scalars['ID']['output'];
  /** Implementation of the action. */
  implementation?: Maybe<Implementation>;
  /** The implementation interface on the pinned agent. */
  interface?: Maybe<Scalars['String']['output']>;
  /** Name of the shortcut. */
  name: Scalars['String']['output'];
  /** Whether an admin pinned this shortcut for the caller: one of its bindings matches who they are and where they call from. The caller cannot unpin it. */
  pinned: Scalars['Boolean']['output'];
  /** Return ports from the shortcut's action. */
  returns: Array<ReturnPort>;
  /** Saved arguments for the shortcut. */
  savedArgs: Scalars['AnyDefault']['output'];
  /** The toolbox this shortcut belongs to. */
  toolbox: Toolbox;
  /** If true, shortcut uses return values. */
  useReturns: Scalars['Boolean']['output'];
};

/** An admin's pin of a shortcut, for whoever matches it: each of user, app, client and device that is set must be the caller's. */
export type ShortcutBinding = {
  __typename?: 'ShortcutBinding';
  /** The identifier of the app it is pinned in; null for every app. */
  app?: Maybe<Scalars['String']['output']>;
  /** The admin who pinned it. */
  boundBy: User;
  /** The `client_id` of the client it is pinned in; null for every client. */
  client?: Maybe<Scalars['String']['output']>;
  /** When it was pinned. */
  createdAt: Scalars['DateTime']['output'];
  /** The `device_id` of the device it is pinned on; null for every device. */
  device?: Maybe<Scalars['String']['output']>;
  /** Binding ID. */
  id: Scalars['ID']['output'];
  /** The pinned shortcut. */
  shortcut: Shortcut;
  /** The user it is pinned for; null for every user. */
  user?: Maybe<User>;
};

/** Who to pin a shortcut for, and where: each field that is given must be the caller's; nothing given pins it for the whole organization. */
export type ShortcutBindingsInput = {
  /** The identifier of the app to pin it in; every app when not given. */
  app?: InputMaybe<Scalars['String']['input']>;
  /** The `client_id` of the client to pin it in; every client when not given. */
  client?: InputMaybe<Scalars['String']['input']>;
  /** The `device_id` of the device to pin it on; every device when not given. */
  device?: InputMaybe<Scalars['String']['input']>;
  /** The users (their `sub`) to pin the shortcut for, one binding each; every user when not given. */
  users?: InputMaybe<Array<Scalars['ID']['input']>>;
};

export type ShortcutFilter = {
  AND?: InputMaybe<ShortcutFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ShortcutFilter>;
  OR?: InputMaybe<ShortcutFilter>;
  /** Any of these demand sets: the rows that satisfy every demand of at least one set (each set as `demands`). One statement, so prefer it to `OR`-ing `demands`, which tests every row of the organization. An empty list is ignored; an empty set is an error. */
  anyDemands?: InputMaybe<Array<Array<PortDemandInput>>>;
  /** Whether an agent that can take the shortcut's action is connected now (`Action.assignable`). */
  assignable?: InputMaybe<Scalars['Boolean']['input']>;
  demands?: InputMaybe<Array<PortDemandInput>>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Whether an admin pinned the shortcut for the caller: a binding whose user, app, client and device are each the caller's or left open. */
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  toolbox?: InputMaybe<Scalars['ID']['input']>;
};

export type ShortcutOrder =
  /** Runnable first (DESC) or last (ASC) by the shortcut's `Action.assignable`; the order the filters set is the tie-break. */
  { assignable: Ordering; name?: never; pinned?: never; }
  |  { assignable?: never; name: Ordering; pinned?: never; }
  |  /** Pinned for the caller (an admin bound it to them, or to where they call from) first (DESC) or last (ASC). Put it before `assignable`, which adds the tie-break. */
  { assignable?: never; name?: never; pinned: Ordering; };

/** Something a service announced: an object of a structure was created, updated or deleted. */
export type Signal = {
  __typename?: 'Signal';
  /** The task the object was created in, verified from its provenance token. */
  causingTask?: Maybe<Task>;
  /** The object's descriptors (flat key → value). */
  descriptors: Scalars['AnyDefault']['output'];
  /** What became of every trigger that listened for it. Empty once processed: nobody listened. */
  firings: Array<Firing>;
  /** Unique ID of the signal. */
  id: Scalars['ID']['output'];
  /** The object's structure identifier, e.g. @mikro/arraydataset. */
  identifier: Scalars['String']['output'];
  /** What happened to the object. */
  kind: SignalKind;
  /** The object's id within its structure. */
  object: Scalars['String']['output'];
  /** When it happened, per the service. */
  occurredAt?: Maybe<Scalars['DateTime']['output']>;
  /** When triggers were matched against it. */
  processedAt?: Maybe<Scalars['DateTime']['output']>;
  /** When rekuest received it. */
  receivedAt: Scalars['DateTime']['output'];
  /** The runs this signal fired. */
  runs: Array<Task>;
  /** The service that sent it, as the hub catalogues it; null when it is no longer catalogued. */
  service?: Maybe<Service>;
  /** The name of the service that sent it. */
  serviceName: Scalars['String']['output'];
};

/** Slim snapshot of a signal for the change feed. */
export type SignalChange = {
  __typename?: 'SignalChange';
  /** How many triggers fired a run for it so far. */
  fired: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  identifier: Scalars['String']['output'];
  kind: SignalKind;
  object: Scalars['String']['output'];
  /** When triggers were matched against it; null = not yet. */
  processedAt?: Maybe<Scalars['DateTime']['output']>;
  receivedAt: Scalars['DateTime']['output'];
  service: Scalars['String']['output'];
};

/** A signal arrived (create), or triggers were matched against it (update). */
export type SignalChangeEvent = {
  __typename?: 'SignalChangeEvent';
  create?: Maybe<SignalChange>;
  update?: Maybe<SignalChange>;
};

/** A signal a service of this hub declares it emits (from its manifest). Hub-wide. */
export type SignalDeclaration = {
  __typename?: 'SignalDeclaration';
  /** What the service says about the signal. */
  description?: Maybe<Scalars['String']['output']>;
  /** The descriptor keys each signal carries — what trigger conditions may test. */
  descriptorKeys: Array<Scalars['String']['output']>;
  /** Unique ID of the declaration. */
  id: Scalars['ID']['output'];
  /** The structure identifier of the objects signalled. */
  identifier: Scalars['String']['output'];
  /** What happens to them. */
  kind: SignalKind;
  /** The service that emits it. */
  service: Service;
  /** Your organization's triggers that wait for this signal. */
  triggers: Array<Trigger>;
};

/** A way to filter signals */
export type SignalFilter = {
  AND?: InputMaybe<SignalFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<SignalFilter>;
  OR?: InputMaybe<SignalFilter>;
  /** Filter by the object's structure identifier */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by what happened to the object */
  kind?: InputMaybe<Array<SignalKind>>;
  /** Keep only signals that caused at least one run (true), or only those that caused none (false) */
  matched?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by the object's id within its structure */
  object?: InputMaybe<Scalars['String']['input']>;
  /** Keep only signals triggers were already matched against (true), or only those still waiting (false) */
  processed?: InputMaybe<Scalars['Boolean']['input']>;
  /** Only signals received after this timestamp */
  receivedAfter?: InputMaybe<Scalars['DateTime']['input']>;
  /** Only signals received before this timestamp */
  receivedBefore?: InputMaybe<Scalars['DateTime']['input']>;
  /** Keep signals that mention this text: in the structure identifier, the object's id, the sending service, or anywhere in the descriptors (keys and values) */
  search?: InputMaybe<Scalars['String']['input']>;
  /** Filter by the service that sent the signal */
  service?: InputMaybe<Scalars['String']['input']>;
};

/** What happened to the object a service signalled. */
export enum SignalKind {
  Created = 'CREATED',
  Deleted = 'DELETED',
  Updated = 'UPDATED'
}

export type SignalOrder =
  { occurredAt: Ordering; receivedAt?: never; }
  |  { occurredAt?: never; receivedAt: Ordering; };

/** Created in the workflow, but part of something made before it that is not shared: left out */
export type SkippedObject = {
  __typename?: 'SkippedObject';
  /** The structure the object is known by */
  identifier?: Maybe<Scalars['String']['output']>;
  /** The object's id */
  object: Scalars['ID']['output'];
  /** The id of what it is part of: put that in, and share the workflow again, to bring it */
  whole: Scalars['ID']['output'];
  /** The structure of what it is part of */
  wholeIdentifier?: Maybe<Scalars['String']['output']>;
};

export type SliderAssignWidget = AssignWidget & {
  __typename?: 'SliderAssignWidget';
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  max?: Maybe<Scalars['Float']['output']>;
  min?: Maybe<Scalars['Float']['output']>;
  step?: Maybe<Scalars['Float']['output']>;
};

/** A numeric slider for INT, FLOAT and QUANTITY ports. */
export type SliderAssignWidgetInput = {
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** The maximum value. */
  max?: InputMaybe<Scalars['Float']['input']>;
  /** The minimum value. */
  min?: InputMaybe<Scalars['Float']['input']>;
  /** The step between selectable values; must be positive. */
  step?: InputMaybe<Scalars['Float']['input']>;
};

export type Snapshot = {
  __typename?: 'Snapshot';
  /** Global revision this snapshot represents (global_rev). */
  globalRevision: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  /** The session identifier string this row belongs to. */
  sessionId?: Maybe<Scalars['String']['output']>;
  state: State;
  timestamp: Scalars['DateTime']['output'];
  value: Scalars['Args']['output'];
};

/** A room: where the organization keeps its devices. What a 3D view shows is the action's `<Space room=...>` blok; where each device stands is kept here, the same for everyone. */
export type Space = {
  __typename?: 'Space';
  createdAt: Scalars['DateTime']['output'];
  creator: User;
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  /** Where someone left each agent in this room. */
  placements: Array<Placement>;
  /** What finds the room again: a blok's `room`. */
  reference?: Maybe<Scalars['String']['output']>;
  updatedAt: Scalars['DateTime']['output'];
};


/** A room: where the organization keeps its devices. What a 3D view shows is the action's `<Space room=...>` blok; where each device stands is kept here, the same for everyone. */
export type SpacePlacementsArgs = {
  filters?: InputMaybe<PlacementFilter>;
  ordering?: Array<PlacementOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A way to filter spaces */
export type SpaceFilter = {
  AND?: InputMaybe<SpaceFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<SpaceFilter>;
  OR?: InputMaybe<SpaceFilter>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by reference (a blok's `room`) */
  reference?: InputMaybe<Scalars['String']['input']>;
  /** Search by name */
  search?: InputMaybe<Scalars['String']['input']>;
};

export type SpaceOrder =
  { createdAt: Ordering; name?: never; updatedAt?: never; }
  |  { createdAt?: never; name: Ordering; updatedAt?: never; }
  |  { createdAt?: never; name?: never; updatedAt: Ordering; };

/** A state an agent keeps up to date and shares, such as a stage's position. */
export type State = {
  __typename?: 'State';
  /** The agent to which this state belongs. */
  agent: Agent;
  /** The identifier of the app providing this state (defaults to the owning agent's app identifier). */
  appIdentifier?: Maybe<Scalars['String']['output']>;
  /** Timestamp when this state was created. */
  createdAt: Scalars['DateTime']['output'];
  /** The schema definition for this state. */
  definition: StateDefinition;
  id: Scalars['ID']['output'];
  /** The interface this state is associated with. */
  interface: Scalars['String']['output'];
  /** The stable identity key of this state, matched by state demands (defaults to the interface at registration). */
  key?: Maybe<Scalars['String']['output']>;
  /** Timestamp when this state was last updated. */
  updatedAt: Scalars['DateTime']['output'];
};

export type StateAccessor = {
  __typename?: 'StateAccessor';
  call?: Maybe<UtilCall>;
  optionKey: OptionKey;
  path?: Maybe<Scalars['String']['output']>;
};

export type StateAccessorInput = {
  /** Pure UtilCall returning the pointer string dynamically. May reference `state`, `value` and the widget's `dependencies`. Mutually exclusive with `path`. */
  call?: InputMaybe<UtilCallInput>;
  /** The part of the state accessor to use as the value for the assign widget (e.g. the key, the description, the logo, etc.) */
  optionKey: OptionKey;
  /** Static JSON pointer into the state value ('/x/y'). Omit for the whole value. Mutually exclusive with `call`. */
  path?: InputMaybe<Scalars['String']['input']>;
};

export type StateChoiceAssignWidget = AssignWidget & {
  __typename?: 'StateChoiceAssignWidget';
  dependencies?: Maybe<Array<Scalars['String']['output']>>;
  dependency?: Maybe<Scalars['String']['output']>;
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  stateAccessors?: Maybe<Array<StateAccessor>>;
  stateCall?: Maybe<UtilCall>;
  statePath?: Maybe<Scalars['String']['output']>;
};

/** A choice over entries of an agent's state. */
export type StateChoiceAssignWidgetInput = {
  /** The other ports (port paths, `..` traverses children) whose values the calls may reference. */
  dependencies?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The agent dependency (by key) whose state provides the choices; omitted: the implementing agent's own state. */
  dependency?: InputMaybe<Scalars['String']['input']>;
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** How to read label/description/logo/value out of each state entry; each accessor is a static pointer or a pure call. */
  stateAccessors?: InputMaybe<Array<StateAccessorInput>>;
  /** Pure UtilCall returning that pointer dynamically; may reference `state`, `value` and `dependencies`. Mutually exclusive with `state_path`. */
  stateCall?: InputMaybe<UtilCallInput>;
  /** Static JSON pointer into the state value that provides the choices. Mutually exclusive with `state_call`. */
  statePath?: InputMaybe<Scalars['String']['input']>;
};

export type StateDefinition = {
  __typename?: 'StateDefinition';
  hash: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  ports: Array<ReturnPort>;
};

/** A state schema is a blueprint for a state. It is composed of a definition, a list of dependencies, and a list of params. */
export type StateDefinitionInput = {
  /** The name of the state schema. This is used to uniquely identify the state schema */
  name: Scalars['String']['input'];
  /** The ports of the state schema. This is used to define the structure of the state */
  ports: Array<ReturnPortInput>;
};

/** Pure matching criteria for a state (app/key preferred; matches loosen). */
export type StateDemand = {
  __typename?: 'StateDemand';
  /** The identifier of the app providing the state. */
  app?: Maybe<Scalars['String']['output']>;
  /** The exact hash of the state definition. */
  hash?: Maybe<Scalars['ActionHash']['output']>;
  /** The state's identity key on the agent. */
  key?: Maybe<Scalars['String']['output']>;
  /** The matches the state definition's ports must satisfy. */
  matches?: Maybe<Array<PortMatch>>;
  /** Protocols (by name) the state must implement. */
  protocols?: Maybe<Array<Scalars['String']['output']>>;
};

/**
 * Pure matching criteria for a state definition: hash short-circuits, port
 *     matches and protocols. Used directly by query filters and, wrapped in a
 *     StateDependencyInput, by dependency declarations.
 */
export type StateDemandInput = {
  /** The identifier of the app providing the state. */
  app?: InputMaybe<Scalars['String']['input']>;
  /** The exact hash of the state definition. When set, matching short-circuits on the hash. */
  hash?: InputMaybe<Scalars['String']['input']>;
  /** The state's identity key on the agent (defaults to the interface at registration). */
  key?: InputMaybe<Scalars['String']['input']>;
  /** The matches the state definition's ports must satisfy. */
  matches?: InputMaybe<Array<PortMatchInput>>;
  /** Protocols (by name) the state must implement. */
  protocols?: InputMaybe<Array<Scalars['String']['input']>>;
};

/** A named state requirement of a dependency: a local slot key mapped to the demand the agent's state must satisfy. */
export type StateDependency = {
  __typename?: 'StateDependency';
  /** The matching criteria the agent's state must satisfy. */
  demand?: Maybe<StateDemand>;
  /** A description of the dependency. */
  description?: Maybe<Scalars['String']['output']>;
  /** The local slot key of this state requirement. */
  key: Scalars['String']['output'];
  /** Whether the dependency is optional. */
  optional: Scalars['Boolean']['output'];
};

/**
 * A named state requirement of a dependency: a slot key plus the demand the
 *     agent's state must satisfy, and resolution-lifecycle filters.
 */
export type StateDependencyInput = {
  /** Allow inactive nodes, defaults to true */
  allowInactive?: InputMaybe<Scalars['Boolean']['input']>;
  /** The matching criteria the agent's state must satisfy (app/key preferred; matches loosen). */
  demand?: InputMaybe<StateDemandInput>;
  /** The description of the dependency, why it is needed and what it is used for. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The local slot key of this state requirement — callers reference it when assigning. */
  key: Scalars['String']['input'];
  /** Whether the dependency is optional or not. If the dependency is optional, the agent doesn't have to provide it to be potentially callable */
  optional?: Scalars['Boolean']['input'];
};

/** A way to filter states */
export type StateFilter = {
  AND?: InputMaybe<StateFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<StateFilter>;
  OR?: InputMaybe<StateFilter>;
  /** Only the states of this agent. */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Only the states of the app with this identifier. */
  appIdentifier?: InputMaybe<Scalars['String']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Search by interface, key or the agent's name (case-insensitive substring). */
  search?: InputMaybe<Scalars['String']['input']>;
};

/** A state implementation is a blueprint for a state. It is composed of a definition, a list of dependencies, and a list of params. */
export type StateImplementationInput = {
  /** The identifier of the app providing this state. Defaults to the registering agent's app identifier when omitted. */
  app?: InputMaybe<Scalars['String']['input']>;
  /** The schema of the state implementation. This is used to define the structure of the state */
  definition: StateDefinitionInput;
  /** The key of the state implementation. This is used to uniquely identify the state implementation */
  interface: Scalars['String']['input'];
  /** The stable identity key of the state, matched by state demands. Defaults to the interface when omitted. */
  key?: InputMaybe<Scalars['String']['input']>;
};

export type StateOrder =
  { createdAt: Ordering; updatedAt?: never; }
  |  { createdAt?: never; updatedAt: Ordering; };

/** One update of a state, with no model cross-references. Its operations are applied in order and together: the state is at `globalRevision` once all of them are. */
export type StatePatchEvent = {
  __typename?: 'StatePatchEvent';
  agentId: Scalars['ID']['output'];
  globalRevision: Scalars['Int']['output'];
  interface: Scalars['String']['output'];
  /** Where in a task's or the agent's life the change was made, when not in its ordinary course: `cleanup` or `shutdown`. */
  lifecycle?: Maybe<Scalars['String']['output']>;
  ops: Array<JsonPatch>;
  /** What the app says the change was for: its own names. */
  qualifiers: Array<Scalars['String']['output']>;
  sessionId?: Maybe<Scalars['String']['output']>;
  stateId: Scalars['ID']['output'];
  /** The task that made the change, if one did. */
  taskId?: Maybe<Scalars['ID']['output']>;
  timestamp?: Maybe<Scalars['DateTime']['output']>;
};

/** What the agent's state must hold for the task to run: the value at `path` (an RFC 6901 pointer into the state `state`) compared with `value` by `operator`. The agent tests it with the task's locks held; on a mismatch the task ends FAILED with code STATE_PRECONDITION and nothing of it runs. */
export type StateRequirementInput = {
  /** How the value at `path` is compared with `value`. */
  operator: DescriptorOperator;
  /** An RFC 6901 pointer into the state's value, e.g. '/busy' or '/stage/position/0'. */
  path: Scalars['String']['input'];
  /** The state's interface on the agent. */
  state: Scalars['String']['input'];
  /** What the value is compared with: IN/NOT_IN take a list, LTE/GTE a number, EXISTS true or false. */
  value?: InputMaybe<Scalars['Arg']['input']>;
};

/** A plain snapshot of a state's current value. */
export type StateSnapshotEvent = {
  __typename?: 'StateSnapshotEvent';
  agentId: Scalars['ID']['output'];
  globalRevision: Scalars['Int']['output'];
  interface: Scalars['String']['output'];
  sessionId?: Maybe<Scalars['String']['output']>;
  stateId: Scalars['ID']['output'];
  timestamp?: Maybe<Scalars['DateTime']['output']>;
  value: Scalars['Args']['output'];
};

export type StateSnapshotEventStatePatchEvent = StatePatchEvent | StateSnapshotEvent;

export type StateValue = {
  __typename?: 'StateValue';
  /** The patches that can be applied to move backward from this state */
  backwardPatches: Array<Patch>;
  /** The patches that can be applied to move forward from this state */
  forwardPatches: Array<Patch>;
  /** The global revision of this state */
  globalRevision?: Maybe<Scalars['Int']['output']>;
  /** The ID of the state */
  stateId: Scalars['ID']['output'];
  /** The state value */
  value: Scalars['JSON']['output'];
};

/** How hot a store's bytes are kept. */
export enum StorageTier {
  Archive = 'ARCHIVE',
  Auto = 'AUTO',
  Cool = 'COOL',
  Hot = 'HOT'
}

export type StrFilterLookup = {
  contains?: InputMaybe<Scalars['String']['input']>;
  endsWith?: InputMaybe<Scalars['String']['input']>;
  exact?: InputMaybe<Scalars['String']['input']>;
  gt?: InputMaybe<Scalars['String']['input']>;
  gte?: InputMaybe<Scalars['String']['input']>;
  iContains?: InputMaybe<Scalars['String']['input']>;
  iEndsWith?: InputMaybe<Scalars['String']['input']>;
  iExact?: InputMaybe<Scalars['String']['input']>;
  iRegex?: InputMaybe<Scalars['String']['input']>;
  iStartsWith?: InputMaybe<Scalars['String']['input']>;
  inList?: InputMaybe<Array<Scalars['String']['input']>>;
  isNull?: InputMaybe<Scalars['Boolean']['input']>;
  lt?: InputMaybe<Scalars['String']['input']>;
  lte?: InputMaybe<Scalars['String']['input']>;
  range?: InputMaybe<Array<Scalars['String']['input']>>;
  regex?: InputMaybe<Scalars['String']['input']>;
  startsWith?: InputMaybe<Scalars['String']['input']>;
};

export type StringAssignWidget = AssignWidget & {
  __typename?: 'StringAssignWidget';
  asParagraph?: Maybe<Scalars['Boolean']['output']>;
  followValue?: Maybe<Scalars['String']['output']>;
  kind: AssignWidgetKind;
  placeholder?: Maybe<Scalars['String']['output']>;
};

/** A text input for STRING ports. */
export type StringAssignWidgetInput = {
  /** Render as a multi-line paragraph. */
  asParagraph?: InputMaybe<Scalars['Boolean']['input']>;
  /** Port path of another port whose value this widget follows and mirrors. */
  followValue?: InputMaybe<Scalars['String']['input']>;
  /** Which member of AssignWidgetInput this is. */
  kind: AssignWidgetKind;
  /** The placeholder text. */
  placeholder?: InputMaybe<Scalars['String']['input']>;
};

/** A structure (data type): referenced by an action's port, hosted by a service of this hub, or both. */
export type Structure = {
  __typename?: 'Structure';
  /** What the hosting service says about the structure. */
  description?: Maybe<Scalars['String']['output']>;
  /** The descriptors of its objects, as the hosting service declares them. Empty when nobody hosts it. */
  descriptors: Array<StructureDescriptor>;
  /** The hosted structure itself, as its service declares it; null when no service of this hub hosts it. */
  hosted?: Maybe<HostedStructure>;
  /** The full identifier, e.g. '@mikro/arraydataset'. */
  identifier: Scalars['ID']['output'];
  /** Usages of this structure as an input in actions (derived from the relational arg ports). */
  inputUsages: Array<PortUsage>;
  /** The local key (the part after '/'). */
  key: Scalars['String']['output'];
  /** What the hosting service calls one such object. */
  label?: Maybe<Scalars['String']['output']>;
  /** Usages of this structure as an output in actions (derived from the relational return ports). */
  outputUsages: Array<PortUsage>;
  /** The package this structure belongs to. */
  package: StructurePackage;
  /** The service of this hub that hosts the structure; null when none declares it. */
  service?: Maybe<Service>;
  /** The signals services declare they emit about this structure. */
  signals: Array<SignalDeclaration>;
};

/** A descriptor of a hosted structure's objects: a key action ports can require or provide, and triggers can test. Hub-wide. */
export type StructureDescriptor = {
  __typename?: 'StructureDescriptor';
  /** What the service says the descriptor means. */
  description?: Maybe<Scalars['String']['output']>;
  /** The hosted structure whose objects carry it. */
  hostedStructure: HostedStructure;
  /** Unique ID of the descriptor. */
  id: Scalars['ID']['output'];
  /** The descriptor key, e.g. '@mikro/n_channels'. */
  key: Scalars['String']['output'];
  /** The service that declares it. */
  service: Service;
  /** Other structures whose objects carry a descriptor of the same key. */
  sharedWith: Array<HostedStructure>;
  /** The structure whose objects carry it. */
  structure: Structure;
  /** What its value is: INT, FLOAT, STRING, BOOL, LIST, or ANY when the service does not say. */
  type: Scalars['String']['output'];
};

/** A way to filter descriptors */
export type StructureDescriptorFilter = {
  AND?: InputMaybe<StructureDescriptorFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<StructureDescriptorFilter>;
  OR?: InputMaybe<StructureDescriptorFilter>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by the exact descriptor key, e.g. '@mikro/n_channels' */
  key?: InputMaybe<Scalars['String']['input']>;
  /** Keep the descriptors of structures in this package, e.g. 'mikro' */
  package?: InputMaybe<Scalars['String']['input']>;
  /** Keep descriptors whose key or description contains this text, or whose description means something close to it. Ranked: an exact match, then a prefix, then other textual matches by trigram similarity, then by meaning; an explicit `ordering` replaces that ranking. */
  search?: InputMaybe<Scalars['String']['input']>;
  /** Keep the descriptors declared by this service, by its name */
  service?: InputMaybe<Scalars['String']['input']>;
  /** Keep the descriptors of this structure, by its identifier, e.g. '@mikro/arraydataset' */
  structure?: InputMaybe<Scalars['String']['input']>;
  /** Filter by what the value is: INT, FLOAT, STRING, BOOL, LIST or ANY */
  type?: InputMaybe<Array<Scalars['String']['input']>>;
};

export type StructureDescriptorOrder =
  { key: Ordering; type?: never; }
  |  { key?: never; type: Ordering; };

/** A package of structures/interfaces, derived from the '@package/' prefix of port identifiers. */
export type StructurePackage = {
  __typename?: 'StructurePackage';
  /** Interfaces of this package referenced by the org's ports. */
  interfaces: Array<Interface>;
  /** The package key (the part between '@' and '/'). */
  key: Scalars['ID']['output'];
  /** The service of this hub that hosts this package's structures, if one declares any. */
  service?: Maybe<Service>;
  /** Structures of this package: those the org's ports reference and those a service hosts. */
  structures: Array<Structure>;
};

/** Root subscription type for real-time event streams from the system. */
export type Subscription = {
  __typename?: 'Subscription';
  /**
   * Subscribe to task create/update for a specific agent.
   * @deprecated Follow the caller session's `agent:<agent>/tasks` topic on takt (`/session`) instead.
   */
  agentTasks: AgentTaskUpdate;
  /**
   * Subscribe to updates on agent connections and statuses.
   * @deprecated Follow the caller session's `agents:org` topic on takt (`/session`) instead.
   */
  agents: AgentChangeEvent;
  /** The organization's assets as they are stored (only those of `refs`, if given): an agent's declared asset becomes available the moment one with its ref arrives. */
  assets: AssetChange;
  /**
   * Subscribe to all descendant task changes of a task.
   * @deprecated Follow the caller session's `children:<task>` topic on takt (`/session`) instead.
   */
  childTasks: ChildTaskEvent;
  /** Subscribe to changes in implementations. */
  implementationChange: Implementation;
  /** Subscribe to creation or updates of implementations. */
  implementations: ImplementationUpdate;
  /**
   * The task an agent's action last ran as, whoever started it, kept current. Yields a `LatestTaskSnapshot` first, then that task's events (`TaskEventChange`: progress, results, its end) and, as a `TaskChange`, every task of the action that starts or ends: a started one with a higher id is the latest from then on. A snapshot without an implementation means the agent offers no action under that interface, and nothing follows.
   * @deprecated Follow the caller session's `latest:<agent>/<interface>` topic on takt (`/session`) instead.
   */
  latestTask: LatestTaskSnapshotTaskChangeTaskEventChange;
  /**
   * Subscribe to root tasks created by this client (caller-scoped).
   * @deprecated Follow the caller session's `tasks:mine` topic on takt (`/session`) instead.
   */
  mytasks: TaskChangeEvent;
  /**
   * Stream the events of one probe (caller-scoped, payload-carrying). Emits a state snapshot first when events already happened.
   * @deprecated Follow the caller session's `probe:<probe>` topic on takt (`/session`) instead.
   */
  probeEvents: ProbeEvent;
  /** Subscribe to the organization's schedules being created, changed (by a user or by their runs) or deleted. */
  schedules: RuleChangeEvent;
  /** Subscribe to the signals services send about the organization's objects: one arrived, or triggers were matched against it. */
  signals: SignalChangeEvent;
  /**
   * Subscribe to updates of state values and patches.
   * @deprecated Follow the caller session's `state:<agent>/<interface>` topic on takt (`/session`) instead.
   */
  stateUpdateEvents: State;
  /**
   * One task's events, whoever started it: those already recorded (all, or those newer than `after`), oldest first, then each new one as it is recorded, logs included. Replaces polling a task's event history.
   * @deprecated Follow the caller session's `task:<task>` topic on takt (`/session`) instead.
   */
  taskEvents: TaskEventChange;
  /**
   * Subscribe to root task changes across the whole organization.
   * @deprecated Follow the caller session's `tasks:org` topic on takt (`/session`) instead.
   */
  tasks: TaskChangeEvent;
  /** Subscribe to the organization's triggers being created, changed (by a user or by their firings) or deleted. */
  triggers: RuleChangeEvent;
  /**
   * Watch an agent: yields snapshots for all states then streams patches.
   * @deprecated Follow the caller session's `states:<agent>` topic on takt (`/session`) instead.
   */
  watchAgent: AgentSnapshotEventStatePatchEvent;
  /**
   * Watch a state: yields the current snapshot then streams patches.
   * @deprecated Follow the caller session's `state:<agent>/<interface>` topic on takt (`/session`) instead.
   */
  watchState: StateSnapshotEventStatePatchEvent;
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionAgentTasksArgs = {
  agent: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionAssetsArgs = {
  refs?: InputMaybe<Array<Scalars['String']['input']>>;
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionChildTasksArgs = {
  id: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionImplementationChangeArgs = {
  implementation: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionImplementationsArgs = {
  agent: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionLatestTaskArgs = {
  agent: Scalars['ID']['input'];
  interface: Scalars['String']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionProbeEventsArgs = {
  probe: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionStateUpdateEventsArgs = {
  stateId: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionTaskEventsArgs = {
  after?: InputMaybe<Scalars['ID']['input']>;
  afterSeq?: InputMaybe<Scalars['Int']['input']>;
  task: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionWatchAgentArgs = {
  agentId: Scalars['ID']['input'];
};


/** Root subscription type for real-time event streams from the system. */
export type SubscriptionWatchStateArgs = {
  agentId?: InputMaybe<Scalars['ID']['input']>;
  interface?: InputMaybe<Scalars['String']['input']>;
  stateId?: InputMaybe<Scalars['ID']['input']>;
};

/** An app that provisioned agents of the organization (a plugin engine, a launcher), as lok signed it into their tokens. Its agents are `agents(filters: {supervisor: identifier})`. */
export type Supervisor = {
  __typename?: 'Supervisor';
  /** How many of the organization's agents it provisioned (of those the filters keep). */
  agentCount: Scalars['Int']['output'];
  /** How many of those have a live connection now. */
  connectedCount: Scalars['Int']['output'];
  /** The app's identifier, as the agents carry it in `supervisor` (e.g. 'plugin_engine'). */
  identifier: Scalars['String']['output'];
};

/** Tracks the assignment of an implementation to a specific task. */
export type Task = {
  __typename?: 'Task';
  /** List of resources or entities this task acted upon. */
  actedOn: Array<Scalars['String']['output']>;
  /** Action assigned. */
  action: Action;
  /** Its action's own bloks (`Action.bloks`), at most one per context: how a client shows this run, with each dependency key bound by `dependencyAgents`. */
  actionBloks: Array<ActionBlok>;
  /** Agent responsible for this task. */
  agent?: Maybe<Agent>;
  /** Get a specific argument by key. */
  arg?: Maybe<Scalars['Args']['output']>;
  /** Arguments used in the task. */
  args: Scalars['AnyDefault']['output'];
  /** Canonical sha256 of the assign args — the replay-discovery key. */
  argsHash?: Maybe<Scalars['String']['output']>;
  /** The bloks this task showed a person, oldest first: asks it holds on (or held on) and informs. */
  bloks: Array<TaskBlok>;
  /** What the task occupies for its time (e.g. a setup). */
  bookings: Array<Booking>;
  /** What the parent calls this child; null for roots and for keyless agents. */
  callKey?: Maybe<Scalars['String']['output']>;
  /** Caller that created this task. */
  caller?: Maybe<Caller>;
  /** Indicates if the task is being captured for logging or debugging. */
  capture: Scalars['Boolean']['output'];
  /** Child tasks spawned from this one. */
  children: Array<Task>;
  /** Creation timestamp. */
  createdAt: Scalars['DateTime']['output'];
  /** Whether a window's session holds the task's dead man switch (it is armed). */
  deadmanArmed: Scalars['Boolean']['output'];
  /** The dead man switch: the task is cancelled when the window holding it has been gone this many seconds. Null: it never depends on a window. */
  deadmanSeconds?: Maybe<Scalars['Int']['output']>;
  /** The used dependencies for this assignemnet */
  dependencies: Scalars['AnyDefault']['output'];
  /** The dependency thats linked to the parents execution if applicable. */
  dependency?: Maybe<Scalars['String']['output']>;
  /** The agents this run got for its action's dependencies, by key: the top level of the tree resolved when it was assigned. What an action blok's `<At dependency>` anchors at. */
  dependencyAgents: Array<TaskDependencyAgent>;
  /** The method of the dependency that caused this task, if applicable. */
  dependencyMethod?: Maybe<Scalars['String']['output']>;
  /** Whether a person gave the duration (otherwise it is the estimate). */
  durationExplicit: Scalars['Boolean']['output'];
  /** How long the task is expected to take, in seconds: given on assign or reschedule, else the implementation's estimate. Null: not worked out. */
  durationSeconds?: Maybe<Scalars['Int']['output']>;
  /** The events */
  events: Array<TaskEvent>;
  /** Timestamp when the task was finished. */
  finishedAt?: Maybe<Scalars['DateTime']['output']>;
  /** The locks this task holds right now. */
  heldLocks: Array<Lock>;
  /** Unique ID of the task. */
  id: Scalars['ID']['output'];
  /** Implementation assigned to execute. Null until the task is mapped to one. */
  implementation?: Maybe<Implementation>;
  /** List of recent instructions for this task. */
  instructs: Array<TaskInstruct>;
  /** Indicates if the task is completed. */
  isDone: Scalars['Boolean']['output'];
  /** Type of the latest event. */
  latestEventKind: TaskEventKind;
  /** Last instruction type. */
  latestInstructKind: TaskInstructKind;
  /** Message of the latest event that carried one. */
  latestMessage?: Maybe<Scalars['String']['output']>;
  /** Progress (0-100) of the latest PROGRESS event that carried one. Kept as events are recorded: follow a task with this, not with its events. */
  latestProgress?: Maybe<Scalars['Int']['output']>;
  /** Returns of the latest YIELD event. */
  latestReturns?: Maybe<Scalars['AnyDefault']['output']>;
  /** The task is held back until then (a delayed task); null = dispatched on creation. */
  notBefore?: Maybe<Scalars['DateTime']['output']>;
  /** When the task takes its time on a calendar: notBefore, else its dispatch, else its creation (its bookings' start). */
  occupiesFrom: Scalars['DateTime']['output'];
  /** Until when: its end, else the later of now and occupiesFrom + duration (an hour when none) (its bookings' end). */
  occupiesUntil: Scalars['DateTime']['output'];
  /** Parent task that triggered this one. */
  parent?: Maybe<Task>;
  /** The parent's step this child took; null for roots and for children of agents without numbering. */
  parentStep?: Maybe<Scalars['Int']['output']>;
  /** Whether the work agents ask for under this task waits for a person (ASK) or runs without asking (AUTO, auto-mode). A root's is set on its assign; a child takes its parent's. */
  policy: TaskPolicy;
  /** Optional external reference for tracking. */
  reference?: Maybe<Scalars['String']['output']>;
  /** A scheduled task reminds this long before it starts. Null: the server's default (15 minutes); 0: never. */
  remindBeforeSeconds?: Maybe<Scalars['Int']['output']>;
  /** When the scheduled task reminded that it is upcoming; null until then. */
  remindedAt?: Maybe<Scalars['DateTime']['output']>;
  /** Resolution used to resolve dependencies for this task. */
  resolution?: Maybe<Resolution>;
  /** The resolved dependencies for this task. */
  resolvedDependencies: Array<ResolvedAgentDependency>;
  /** Monotonic per-task version, bumped by every write. Pairs with the change feeds: discard a TaskChange whose revision is not greater than the one you hold. */
  revision: Scalars['Int']['output'];
  /** Root task in the creation chain. */
  root?: Maybe<Task>;
  /** The schedule this task is a run of, if any. */
  schedule?: Maybe<Schedule>;
  /** The signal that caused this task, if a trigger fired it. */
  signal?: Maybe<Signal>;
  /** The space the caller started this run in (the assign's `space`): where a client draws the action's overlay. Null when none was named, or the space is gone. */
  space?: Maybe<Space>;
  /** The trigger that fired this task, if any. */
  trigger?: Maybe<Trigger>;
  /** What signals do to this task. */
  triggers: Array<TaskTrigger>;
  /** Last update timestamp. */
  updatedAt: Scalars['DateTime']['output'];
};


/** Tracks the assignment of an implementation to a specific task. */
export type TaskArgArgs = {
  key: Scalars['String']['input'];
};


/** Tracks the assignment of an implementation to a specific task. */
export type TaskChildrenArgs = {
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** Tracks the assignment of an implementation to a specific task. */
export type TaskEventsArgs = {
  filters?: InputMaybe<TaskEventFilter>;
  ordering?: Array<TaskEventOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A blok a task showed a person: to ask (the task holds until they answer through it) or to inform. */
export type TaskBlok = {
  __typename?: 'TaskBlok';
  /** When the task showed it. */
  createdAt: Scalars['DateTime']['output'];
  /** The user (sub) who answered or dismissed an ask. */
  decidedBy?: Maybe<Scalars['String']['output']>;
  /** What it shows: a materialization of scope TASK, opened on its args. */
  materializedBlok: MaterializedBlok;
  /** What the task said with it. */
  message?: Maybe<Scalars['String']['output']>;
  /** ASK or INFORM. */
  role: TaskBlokRole;
  /** Where it stands: an ask WAITING, ANSWERED, DISMISSED or GONE (the task ended first); an inform SHOWN. */
  status: TaskBlokStatus;
  /** The answer to an ask, by the blok's returns. */
  values?: Maybe<Scalars['Args']['output']>;
};

/** Why a task showed a blok: ASK holds the task until a person answers through it, INFORM shows it while the task carries on. */
export enum TaskBlokRole {
  Ask = 'ASK',
  Inform = 'INFORM'
}

/** Where a blok a task showed stands. WAITING: an ask nobody answered yet. ANSWERED / DISMISSED: a person answered it, or turned it down. GONE: the task ended before anyone did. SHOWN: an inform. */
export enum TaskBlokStatus {
  Answered = 'ANSWERED',
  Dismissed = 'DISMISSED',
  Gone = 'GONE',
  Shown = 'SHOWN',
  Waiting = 'WAITING'
}

export type TaskBoundary = {
  __typename?: 'TaskBoundary';
  correlationId: Scalars['String']['output'];
  endGlobalRevision?: Maybe<Scalars['Int']['output']>;
  endTime?: Maybe<Scalars['DateTime']['output']>;
  startGlobalRevision?: Maybe<Scalars['Int']['output']>;
  startTime?: Maybe<Scalars['DateTime']['output']>;
};

/** Slim, non-traversable snapshot of a task for change feeds. */
export type TaskChange = {
  __typename?: 'TaskChange';
  action: Scalars['ID']['output'];
  agent?: Maybe<Scalars['ID']['output']>;
  createdAt: Scalars['DateTime']['output'];
  finishedAt?: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  implementation?: Maybe<Scalars['ID']['output']>;
  isDone: Scalars['Boolean']['output'];
  latestEventKind: TaskEventKind;
  latestInstructKind: TaskInstructKind;
  parent?: Maybe<Scalars['ID']['output']>;
  reference?: Maybe<Scalars['String']['output']>;
  /** Monotonic per-task version. Changes are produced by several backends and may arrive out of order: apply one only if its revision is greater than the last you applied. */
  revision: Scalars['Int']['output'];
  root?: Maybe<Scalars['ID']['output']>;
  updatedAt: Scalars['DateTime']['output'];
};

export type TaskChangeEvent = {
  __typename?: 'TaskChangeEvent';
  create?: Maybe<TaskChange>;
  event?: Maybe<TaskEventChange>;
};

/** An agent a task got for one of its action's dependencies, as it was resolved when the task was assigned. */
export type TaskDependencyAgent = {
  __typename?: 'TaskDependencyAgent';
  /** The agent bound to it for this run. A key bound to several agents comes once per agent. */
  agent: Agent;
  /** The dependency key, as the action's implementation declares it and the action's bloks name it. */
  key: Scalars['String']['output'];
};

/** An event that occurred during a task. */
export type TaskEvent = {
  __typename?: 'TaskEvent';
  /** The session position (pos) of the report that wrote this event; null for server-written events and agents without numbering. */
  agentPos?: Maybe<Scalars['Int']['output']>;
  /** When the agent recorded the report; null for server-written events and agents without numbering. */
  agentTs?: Maybe<Scalars['DateTime']['output']>;
  /** Time when event was created. */
  createdAt: Scalars['DateTime']['output'];
  /** If this event was delegated, the task it was delegated to. */
  delegatedTo?: Maybe<Task>;
  /** EFFECT events: NOW, RANDOM, SLEEP or RECORD. */
  effect?: Maybe<Scalars['String']['output']>;
  /** Unique ID of the event. */
  id: Scalars['ID']['output'];
  /** EFFECT events: what the task calls this value; a replay matches values by key. */
  key?: Maybe<Scalars['String']['output']>;
  /** Kind of task event. */
  kind: TaskEventKind;
  /** Log level of the event (LOG events; INFO when unset). */
  level: LogLevel;
  /** Optional message associated with the event. */
  message?: Maybe<Scalars['String']['output']>;
  /** Progress percentage. */
  progress?: Maybe<Scalars['Int']['output']>;
  /** Reference string for the event. */
  reference?: Maybe<Scalars['String']['output']>;
  /** Optional return values. */
  returns?: Maybe<Scalars['AnyDefault']['output']>;
  /** The report's step within its task; a task's history in step order. Null for server-written events. */
  step?: Maybe<Scalars['Int']['output']>;
  /** Associated task. */
  task: Task;
  /** The event's number within its task (1, 2, 3 …) in commit order; the cursor to resume a task's events from. */
  taskSeq?: Maybe<Scalars['Int']['output']>;
  /** EFFECT events: the value the task took (NOW: epoch seconds, RANDOM: hex, SLEEP: deadline). HELD: what waits for a decision ({kind: "assign", prompt, action, agent, args, caller_task, caller_agent} for a child an agent asked for, with held: the child's id on its parent and root; {kind: "self", prompt, details} for a task's own hold). DECIDED: the decision ({approved, answer, auto, user}). DENIED: {answer, user}. FAILED: {code} when the failure has one the protocol names (STATE_PRECONDITION: the agent's state did not match the task's stateRequires, and nothing of it ran). LOST: what is known about the lost run. */
  value?: Maybe<Scalars['AnyDefault']['output']>;
};

/** Slim, non-traversable task event for change feeds. */
export type TaskEventChange = {
  __typename?: 'TaskEventChange';
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  kind: TaskEventKind;
  message?: Maybe<Scalars['String']['output']>;
  progress?: Maybe<Scalars['Int']['output']>;
  returns?: Maybe<Scalars['AnyDefault']['output']>;
  task: Scalars['ID']['output'];
  /** The event's number within its task (1, 2, 3 …) in commit order: resume from it with `afterSeq`, never from the id. */
  taskSeq?: Maybe<Scalars['Int']['output']>;
  /** EFFECT: the value taken. LOST: what is known (started, last_progress, effects, reason). */
  value?: Maybe<Scalars['AnyDefault']['output']>;
};

/** A way to filter task events */
export type TaskEventFilter = {
  AND?: InputMaybe<TaskEventFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TaskEventFilter>;
  OR?: InputMaybe<TaskEventFilter>;
  /** Filter by IDs of the task events */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by the kind of the event */
  kind?: InputMaybe<Array<TaskEventKind>>;
};

/** The event kind of the taskevent */
export enum TaskEventKind {
  Bound = 'BOUND',
  Cancelled = 'CANCELLED',
  Cancelling = 'CANCELLING',
  Completed = 'COMPLETED',
  Critical = 'CRITICAL',
  Decided = 'DECIDED',
  Delegate = 'DELEGATE',
  Denied = 'DENIED',
  Effect = 'EFFECT',
  Failed = 'FAILED',
  Held = 'HELD',
  Inform = 'INFORM',
  Interrupted = 'INTERRUPTED',
  Interrupting = 'INTERRUPTING',
  LateReport = 'LATE_REPORT',
  Log = 'LOG',
  Lost = 'LOST',
  Paused = 'PAUSED',
  Pausing = 'PAUSING',
  Progress = 'PROGRESS',
  Queued = 'QUEUED',
  Resumed = 'RESUMED',
  Resuming = 'RESUMING',
  Started = 'STARTED',
  Unassign = 'UNASSIGN',
  Yield = 'YIELD'
}

export type TaskEventOrder =
  { agentPos: Ordering; createdAt?: never; step?: never; }
  |  { agentPos?: never; createdAt: Ordering; step?: never; }
  |  { agentPos?: never; createdAt?: never; step: Ordering; };

/** Numeric/aggregatable fields of Task */
export enum TaskField {
  CreatedAt = 'CREATED_AT'
}

/** A way to filter tasks */
export type TaskFilter = {
  AND?: InputMaybe<TaskFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TaskFilter>;
  OR?: InputMaybe<TaskFilter>;
  /** Filter by the structures this task acted on */
  actedOn?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by the action the task was assigned to */
  action?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the agent executing the task */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Only tasks on agents of these kinds: HUMAN for what people were asked to do */
  agentKind?: InputMaybe<Array<AgentKind>>;
  /** Filter by the canonical args hash (the replay-discovery key) */
  argsHash?: InputMaybe<Scalars['String']['input']>;
  /** Filter by the caller that created the task: the ID of a Caller row (one client, user and organization), not a user. For a person use `user`. */
  caller?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the client ID of the app the executing agent is registered to */
  clientId?: InputMaybe<Scalars['ID']['input']>;
  /** Only tasks created after this timestamp */
  createdAfter?: InputMaybe<Scalars['DateTime']['input']>;
  /** Only tasks created before this timestamp */
  createdBefore?: InputMaybe<Scalars['DateTime']['input']>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  /** Open holds you are the one to decide (true): held tasks of runs you started */
  heldForMe?: InputMaybe<Scalars['Boolean']['input']>;
  /** Open tasks in your inbox: on your own human agent (true), or not (false) */
  humanForMe?: InputMaybe<Scalars['Boolean']['input']>;
  /** Keep only workflows someone started (true): root tasks no schedule ran and no trigger or signal fired: what a person would share (`shareWorkflow` takes any root task). False keeps every other task */
  humanInduced?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by IDs of the tasks */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by the implementation the task is currently mapped to */
  implementation?: InputMaybe<Scalars['ID']['input']>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by whether the task has finished */
  isDone?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by the direct parent task */
  parent?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the caller-supplied reference of the task */
  reference?: InputMaybe<Scalars['String']['input']>;
  /** Filter by the root task of the execution tree */
  root?: InputMaybe<Scalars['ID']['input']>;
  /** Keep only root tasks (true) or only descendants of a root (false) */
  rootIsnull?: InputMaybe<Scalars['Boolean']['input']>;
  /** Keep the runs of this schedule */
  schedule?: InputMaybe<Scalars['ID']['input']>;
  /** Keep the runs this signal caused */
  signal?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the latest lifecycle event of the task */
  state?: InputMaybe<Array<TaskEventKind>>;
  /** Keep the runs this trigger fired */
  trigger?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the user (their sub) on whose behalf the task was created, whatever client they used. */
  user?: InputMaybe<Scalars['ID']['input']>;
};

/** What is known of a task someone asked about: what its agent said of it, or, where the agent was not asked (it is away, or has not acknowledged the assign yet), what the server knows. */
export type TaskInquiry = {
  __typename?: 'TaskInquiry';
  /** Whether the agent was asked. */
  asked: Scalars['Boolean']['output'];
  /** Why the agent was not asked, or why there is no answer. */
  detail?: Maybe<Scalars['String']['output']>;
  /** The message of its last progress or log, as the agent has it. */
  message?: Maybe<Scalars['String']['output']>;
  /** What the task last said of its progress, as the agent has it. */
  progress?: Maybe<Scalars['Int']['output']>;
  /** When the task last reported anything, as the agent has it. */
  reportedAt?: Maybe<Scalars['DateTime']['output']>;
  /** What the agent said; ENDED for a task the server already closed. Null where the agent was not asked or did not answer: `detail` says why. */
  status?: Maybe<TaskStatus>;
  /** The last step the task reported, as the agent has it. */
  step?: Maybe<Scalars['Int']['output']>;
  task: Scalars['ID']['output'];
};

/** An instruct event for a specific task. */
export type TaskInstruct = {
  __typename?: 'TaskInstruct';
  /** Time when instruction was issued. */
  createdAt: Scalars['DateTime']['output'];
  /** Unique ID of the instruct event. */
  id: Scalars['ID']['output'];
  /** Type of instruction. */
  kind: TaskInstructKind;
  /** Task the instruction relates to. */
  task: Task;
};

/** The event kind of the taskevent */
export enum TaskInstructKind {
  Assign = 'ASSIGN',
  Cancel = 'CANCEL',
  Collect = 'COLLECT',
  Interrupt = 'INTERRUPT',
  Pause = 'PAUSE',
  Resume = 'RESUME'
}

export type TaskOrder =
  { createdAt: Ordering; finishedAt?: never; }
  |  { createdAt?: never; finishedAt: Ordering; };

/** Whether the work an agent asks for waits for a person. ASK: a child an agent assigns is held until a person approves it, and the task's own holds wait for a decision. AUTO: they are approved without asking (auto-mode). Set on a root assign; every child inherits its parent's. */
export enum TaskPolicy {
  Ask = 'ASK',
  Auto = 'AUTO'
}

export type TaskStats = {
  __typename?: 'TaskStats';
  /** Average */
  avg?: Maybe<Scalars['Float']['output']>;
  /** Total number of items in the selection */
  count: Scalars['Int']['output'];
  /** Number of distinct values for the field */
  distinctCount: Scalars['Int']['output'];
  /** Maximum */
  max?: Maybe<Scalars['Float']['output']>;
  /** Minimum */
  min?: Maybe<Scalars['Float']['output']>;
  /** Time-bucketed stats over a datetime field. */
  series: Array<TimeBucket>;
  /** Sum */
  sum?: Maybe<Scalars['Float']['output']>;
};


export type TaskStatsAvgArgs = {
  field: TaskField;
};


export type TaskStatsDistinctCountArgs = {
  field: TaskField;
};


export type TaskStatsMaxArgs = {
  field: TaskField;
};


export type TaskStatsMinArgs = {
  field: TaskField;
};


export type TaskStatsSeriesArgs = {
  by: Granularity;
  field: TaskField;
  timestampField: TaskTimestampField;
};


export type TaskStatsSumArgs = {
  field: TaskField;
};

/** What an agent says of a task it is asked about, from memory and at once. UNKNOWN: it has no such task (from the agent the task was given to, that ends the task LOST). WAITING: taken, not started yet. RUNNING: started, and at work. PAUSED: stopped at a pause point until it is resumed. HELD: waiting for a person's decision. ENDED: its end was reported. Not a column of a task: nothing sorts or filters by it. */
export enum TaskStatus {
  Ended = 'ENDED',
  Held = 'HELD',
  Paused = 'PAUSED',
  Running = 'RUNNING',
  Unknown = 'UNKNOWN',
  Waiting = 'WAITING'
}

/** Datetime fields of Task for bucketing */
export enum TaskTimestampField {
  CreatedAt = 'CREATED_AT'
}

/** What a signal does to one task: hold, reassign, cancel, interrupt or pause it. It changes only its own task, and lives as long as it. */
export type TaskTrigger = {
  __typename?: 'TaskTrigger';
  /** What the signal must be about: `resource` or an argument key. */
  about: Scalars['String']['output'];
  conditions: Scalars['AnyDefault']['output'];
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  identifier: Scalars['String']['output'];
  kind: SignalKind;
  lastFiredAt?: Maybe<Scalars['DateTime']['output']>;
  reaction: TaskTriggerReaction;
  task: Task;
};

/** What a signal does to the task: hold, reassign, cancel, interrupt or pause it. */
export type TaskTriggerInput = {
  /** What the signal must be about: `resource` (a thing the task books) or an argument key (the object in it, also nested in a list or model) */
  about: Scalars['String']['input'];
  /** Descriptor conditions the signal must meet (requires-style: key, operator, value) */
  conditions?: InputMaybe<Scalars['AnyDefault']['input']>;
  /** The structure identifier it reacts to, e.g. @mikro/entity */
  identifier: Scalars['String']['input'];
  /** The signal kind it reacts to */
  kind: SignalKind;
  /** What it does to the task */
  reaction: TaskTriggerReaction;
};

/** What a task trigger does to its own task. HOLD: a scheduled task waits for a person's decision. REASSIGN_IF_POSSIBLE: a scheduled task goes to another available agent of its action. CANCEL: the task is cancelled. INTERRUPT, PAUSE: a running task is interrupted or paused. A reaction that does not fit the task's state is skipped, and said so in its log. */
export enum TaskTriggerReaction {
  Cancel = 'CANCEL',
  Hold = 'HOLD',
  Interrupt = 'INTERRUPT',
  Pause = 'PAUSE',
  ReassignIfPossible = 'REASSIGN_IF_POSSIBLE'
}

/** Defines a test case comparing expected behavior for actions. */
export type TestCase = {
  __typename?: 'TestCase';
  /** Target action under test. */
  action: Action;
  /** Details of what this test case covers. */
  description: Scalars['String']['output'];
  /** Unique ID of the test case. */
  id: Scalars['ID']['output'];
  /** If true, measures performance rather than correctness. */
  isBenchmark: Scalars['Boolean']['output'];
  /** Short name for the test case. */
  name: Scalars['String']['output'];
  /** Results from running this test case. */
  results: Array<TestResult>;
  /** Action used to perform the test. */
  tester: Action;
};


/** Defines a test case comparing expected behavior for actions. */
export type TestCaseResultsArgs = {
  filters?: InputMaybe<TestResultFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A way to filter test cases */
export type TestCaseFilter = {
  AND?: InputMaybe<TestCaseFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TestCaseFilter>;
  OR?: InputMaybe<TestCaseFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  name?: InputMaybe<StrFilterLookup>;
};

/** Result from executing a test case with specific implementations. */
export type TestResult = {
  __typename?: 'TestResult';
  /** Associated test case. */
  case: TestCase;
  /** When the test was executed. */
  createdAt: Scalars['DateTime']['output'];
  /** ID of the test result. */
  id: Scalars['ID']['output'];
  /** Implementation under test. */
  implementation: Implementation;
  /** True if test passed. */
  passed: Scalars['Boolean']['output'];
  /** What the test produced, as JSON. */
  result?: Maybe<Scalars['AnyDefault']['output']>;
  /** Implementation running the test. */
  tester: Implementation;
};

/** A way to filter test results */
export type TestResultFilter = {
  AND?: InputMaybe<TestResultFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TestResultFilter>;
  OR?: InputMaybe<TestResultFilter>;
  /** Results of the test cases of this action */
  action?: InputMaybe<Scalars['ID']['input']>;
  /** Results of this test case */
  case?: InputMaybe<Scalars['ID']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Results for this implementation under test */
  implementation?: InputMaybe<Scalars['ID']['input']>;
  passed?: InputMaybe<Scalars['Boolean']['input']>;
  /** Results whose test case's name contains this */
  search?: InputMaybe<Scalars['String']['input']>;
};

/** A test target: the action a test action tests, identified by exact hash or by an (app, key, version) coordinate. app defaults to the registering agent's app; omitting version matches every version. */
export type TestTargetInput = {
  /** The app identifier owning the target action. Defaults to the registering agent's app. */
  app?: InputMaybe<Scalars['String']['input']>;
  /** The exact hash of the target action. */
  hash?: InputMaybe<Scalars['String']['input']>;
  /** The key of the target action. Matches every version unless version is given. */
  key?: InputMaybe<Scalars['String']['input']>;
  /** Restrict a key target to one specific version. */
  version?: InputMaybe<Scalars['String']['input']>;
};

export type TimeBucket = {
  __typename?: 'TimeBucket';
  avg?: Maybe<Scalars['Float']['output']>;
  count: Scalars['Int']['output'];
  distinctCount: Scalars['Int']['output'];
  max?: Maybe<Scalars['Float']['output']>;
  min?: Maybe<Scalars['Float']['output']>;
  sum?: Maybe<Scalars['Float']['output']>;
  ts: Scalars['DateTime']['output'];
};

/** A collection of shortcuts grouped as a toolbox. */
export type Toolbox = {
  __typename?: 'Toolbox';
  /** Description of the toolbox. */
  description: Scalars['String']['output'];
  /** Toolbox ID. */
  id: Scalars['ID']['output'];
  /** Name of the toolbox. */
  name: Scalars['String']['output'];
  /** List of shortcuts in this toolbox. */
  shortcuts: Array<Shortcut>;
};


/** A collection of shortcuts grouped as a toolbox. */
export type ToolboxShortcutsArgs = {
  filters?: InputMaybe<ShortcutFilter>;
  ordering?: Array<ShortcutOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

export type ToolboxFilter = {
  AND?: InputMaybe<ToolboxFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ToolboxFilter>;
  OR?: InputMaybe<ToolboxFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  name?: InputMaybe<StrFilterLookup>;
  search?: InputMaybe<Scalars['String']['input']>;
};

export type ToolboxOrder =
  { name: Ordering; };

/** A rule over signals: on a signal of this kind and structure whose descriptors match, run the action with the object in `port`. */
export type Trigger = {
  __typename?: 'Trigger';
  /** The action every run assigns. */
  action: Action;
  /** The agent runs are pinned to, if any. */
  agent?: Maybe<Agent>;
  /** The other args of every run. */
  args: Scalars['AnyDefault']['output'];
  /** The owner; runs are assigned as this identity. */
  caller: Caller;
  /** Extra descriptor conditions (key, operator, value), requires-style. */
  conditions: Scalars['AnyDefault']['output'];
  /** Firings in a row that could not create a run. */
  consecutiveFailures: Scalars['Int']['output'];
  /** Creation timestamp. */
  createdAt: Scalars['DateTime']['output'];
  /** Fires at most once per object within this many seconds. */
  debounceSeconds?: Maybe<Scalars['Int']['output']>;
  /** What the trigger is for. */
  description?: Maybe<Scalars['String']['output']>;
  /** A disabled trigger fires nothing. */
  enabled: Scalars['Boolean']['output'];
  /** Nothing fires after this moment. */
  endsAt?: Maybe<Scalars['DateTime']['output']>;
  /** Whether it stopped by itself: its end passed, or it created its last allowed run. */
  exhausted: Scalars['Boolean']['output'];
  /** What became of it for the most recent signals it listened for, newest first. */
  firings: Array<Firing>;
  /** Unique ID of the trigger. */
  id: Scalars['ID']['output'];
  /** The structure identifier it reacts to. */
  identifier: Scalars['String']['output'];
  /** The implementation interface on the pinned agent. */
  interface?: Maybe<Scalars['String']['output']>;
  /** The signal kind it reacts to. */
  kind: SignalKind;
  /** Why the last firing did not create a run. */
  lastError?: Maybe<Scalars['String']['output']>;
  /** When `lastError` was written. */
  lastErrorAt?: Maybe<Scalars['DateTime']['output']>;
  /** When it last created a run. */
  lastFiredAt?: Maybe<Scalars['DateTime']['output']>;
  /** When its newest run was created; null when it never fired (or its runs were since deleted by retention). */
  lastRunAt?: Maybe<Scalars['DateTime']['output']>;
  /** A dry run: the stored signals this trigger would fire on as it is now, newest first. Applies its conditions and its port's requires, like a real firing; fires nothing. */
  matchingSignals: Array<Signal>;
  /** Nothing fires once it created this many runs. */
  maxRuns?: Maybe<Scalars['Int']['output']>;
  /** Human-readable name. */
  name: Scalars['String']['output'];
  /** The policy of every run it fires: ASK holds a child an agent asks for until a person approves it, AUTO runs it unattended. */
  policy: TaskPolicy;
  /** The STRUCTURE argument that receives the signalled object. */
  port: Scalars['String']['output'];
  /** Runs it created so far. */
  runCount: Scalars['Int']['output'];
  /** The most recent runs, newest first. */
  runs: Array<Task>;
  /** Last update timestamp. */
  updatedAt: Scalars['DateTime']['output'];
  /** What the wiregram's document calls this trigger. */
  wireKey?: Maybe<Scalars['String']['output']>;
  /** The wiregram that owns this trigger, if it was imported with one. */
  wiregram?: Maybe<Wiregram>;
};


/** A rule over signals: on a signal of this kind and structure whose descriptors match, run the action with the object in `port`. */
export type TriggerFiringsArgs = {
  limit?: Scalars['Int']['input'];
};


/** A rule over signals: on a signal of this kind and structure whose descriptors match, run the action with the object in `port`. */
export type TriggerMatchingSignalsArgs = {
  limit?: Scalars['Int']['input'];
};


/** A rule over signals: on a signal of this kind and structure whose descriptors match, run the action with the object in `port`. */
export type TriggerRunsArgs = {
  limit?: Scalars['Int']['input'];
};

/** A way to filter triggers */
export type TriggerFilter = {
  AND?: InputMaybe<TriggerFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TriggerFilter>;
  OR?: InputMaybe<TriggerFilter>;
  /** Filter by the action the rule runs */
  action?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by the agent the rule's runs are pinned to */
  agent?: InputMaybe<Scalars['ID']['input']>;
  /** Keep only enabled (true) or only disabled (false) rules */
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  /** Keep only rules whose last run or firing failed (true), or only those in good standing (false) */
  failing?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter by the structure identifier the trigger reacts to */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** Filter by IDs */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by the signal kind the trigger reacts to */
  kind?: InputMaybe<SignalKind>;
  /** Keep triggers that mention this text: in their name or description, in the action or agent they run, its interface, the structure they listen for, its port, or the wiregram they came from */
  search?: InputMaybe<Scalars['String']['input']>;
};

/** Identify a trigger. */
export type TriggerIdInput = {
  id: Scalars['ID']['input'];
};

export type TriggerOrder =
  { consecutiveFailures: Ordering; createdAt?: never; name?: never; updatedAt?: never; }
  |  { consecutiveFailures?: never; createdAt: Ordering; name?: never; updatedAt?: never; }
  |  { consecutiveFailures?: never; createdAt?: never; name: Ordering; updatedAt?: never; }
  |  { consecutiveFailures?: never; createdAt?: never; name?: never; updatedAt: Ordering; };

/** Remove a shortcut's binding to a user. */
export type UnbindShortcutInput = {
  /** The binding to remove. */
  id: Scalars['ID']['input'];
};

/** The input for bouncing an agent. */
export type UnblockInput = {
  /** The agent ID to unblock. */
  agent: Scalars['ID']['input'];
};

export type UnshelveMemoryDrawerInput = {
  /** The drawer: its resource ID (as agent-minted drawers are referenced) or its ID. */
  id: Scalars['String']['input'];
};

/** The input for updating an agent. */
export type UpdateAgentInput = {
  /** The ID of the agent to update. */
  id: Scalars['ID']['input'];
  /** The new name for the agent. */
  name?: InputMaybe<Scalars['String']['input']>;
};

/** The input for updating a blok. Omitted (null) fields are left unchanged; list fields replace wholesale. */
export type UpdateBlokInput = {
  /**
   * The full component tree of the blok. Replaces the existing tree when provided.
   * @deprecated Use editBlok: it checks the write is made on the head you read, keeps a message with the revision, and has a dry run. updateBlok keeps name and description.
   */
  components?: InputMaybe<Array<ComponentNodeInput>>;
  /**
   * The full list of agent dependencies. When provided it replaces the existing set: keys not listed are deleted and their agent mappings on materialized bloks lose their dependency reference.
   * @deprecated Use editBlok: it checks the write is made on the head you read, keeps a message with the revision, and has a dry run. updateBlok keeps name and description.
   */
  dependencies?: InputMaybe<Array<AgentDependencyInput>>;
  /** The description of the blok and its purpose. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** The ID of the blok to update. */
  id: Scalars['ID']['input'];
  /**
   * Name of the module (in the caller's organization) this blok renders against. Created if missing.
   * @deprecated Use editBlok: it checks the write is made on the head you read, keeps a message with the revision, and has a dry run. updateBlok keeps name and description.
   */
  module?: InputMaybe<Scalars['String']['input']>;
  /** The name of the blok, used for identification in the system. */
  name?: InputMaybe<Scalars['String']['input']>;
  /**
   * The blok as BSX, which the server parses into the tree it replaces the existing one with: send it or `components`, not both.
   * @deprecated Use editBlok: it checks the write is made on the head you read, keeps a message with the revision, and has a dry run. updateBlok keeps name and description.
   */
  source?: InputMaybe<Scalars['String']['input']>;
};

/** Input for updating a materialized blok. This is used to update the properties of a materialized blok, such as its associated agent mappings. */
export type UpdateMaterializedBlokInput = {
  /** The list of mapped agents to update the materialized blok with. This is used to update the agent mappings of the materialized blok. */
  agentMappings?: InputMaybe<Array<MappedAgentInput>>;
  /** The ID of the materialized blok to update. */
  id: Scalars['ID']['input'];
};

/** Change a schedule. Giving intervalSeconds clears cron and vice versa. Give `agent: null` (with `interface: null`) to unpin it; give `endsAt` or `maxRuns` as null to lift it. A waiting run is re-planned; an executing one finishes first. */
export type UpdateScheduleInput = {
  action?: InputMaybe<Scalars['ID']['input']>;
  agent?: InputMaybe<Scalars['ID']['input']>;
  args?: InputMaybe<Scalars['Args']['input']>;
  catchUp?: InputMaybe<Scalars['Boolean']['input']>;
  cron?: InputMaybe<Scalars['String']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  endsAt?: InputMaybe<Scalars['DateTime']['input']>;
  ephemeralRuns?: InputMaybe<Scalars['Boolean']['input']>;
  id: Scalars['ID']['input'];
  interface?: InputMaybe<Scalars['String']['input']>;
  intervalSeconds?: InputMaybe<Scalars['Int']['input']>;
  maxRuns?: InputMaybe<Scalars['Int']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  overlap?: InputMaybe<ScheduleOverlap>;
  /** The policy of every run it creates: ASK (the default) holds a child an agent asks for until a person approves it; AUTO runs it unattended. A waiting run is re-planned with it. */
  policy?: InputMaybe<TaskPolicy>;
  timezone?: InputMaybe<Scalars['String']['input']>;
};

/** Change a trigger. Omitted fields stay as they are; the result is checked as a whole, like a new trigger. Give `agent: null` (with `interface: null`) to unpin it; give a policy as null to lift it. */
export type UpdateTriggerInput = {
  action?: InputMaybe<Scalars['ID']['input']>;
  agent?: InputMaybe<Scalars['ID']['input']>;
  args?: InputMaybe<Scalars['Args']['input']>;
  conditions?: InputMaybe<Scalars['AnyDefault']['input']>;
  debounceSeconds?: InputMaybe<Scalars['Int']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  endsAt?: InputMaybe<Scalars['DateTime']['input']>;
  id: Scalars['ID']['input'];
  identifier?: InputMaybe<Scalars['String']['input']>;
  interface?: InputMaybe<Scalars['String']['input']>;
  kind?: InputMaybe<SignalKind>;
  maxRuns?: InputMaybe<Scalars['Int']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  /** The policy of every run it fires: ASK (the default) holds a child an agent asks for until a person approves it; AUTO runs it unattended. */
  policy?: InputMaybe<TaskPolicy>;
  port?: InputMaybe<Scalars['String']['input']>;
};

/** Represents an authenticated user. */
export type User = {
  __typename?: 'User';
  /** Unique ID of the user. */
  id: Scalars['ID']['output'];
  /** The subject identifier of the user. */
  sub: Scalars['ID']['output'];
};

/** Defines a utility call that can be invoked within the system. */
export type UtilCall = {
  __typename?: 'UtilCall';
  arguments?: Maybe<Array<ActionArgument>>;
  operation: Scalars['String']['output'];
};

/** Defines a utility call that can be invoked within the system. */
export type UtilCallInput = {
  /** Key-value arguments map compiled for the target utility call. */
  arguments?: InputMaybe<Array<ActionArgumentInput>>;
  /** The function called (`str.upper`), or in a callback the effect (`ui.copy`, `task.answer`). */
  operation: Scalars['String']['input'];
};

export type Validator = {
  __typename?: 'Validator';
  call: UtilCall;
  /** The full call tree as raw JSON, so deep trees are not truncated by fragment depth. */
  callJson: Scalars['JSONSerializable']['output'];
  dependencies?: Maybe<Array<Scalars['String']['output']>>;
  errorMessage?: Maybe<Scalars['String']['output']>;
  label?: Maybe<Scalars['String']['output']>;
  source?: Maybe<Scalars['String']['output']>;
};

/**
 *
 * A validator for a port. `call` is a pure blok UtilCall evaluated client-side against the
 * catalog; it must return a boolean meaning 'valid'. Other ports the call references must be
 * listed in `dependencies` (the authoritative subscription list); `value` refers to the port's
 * own value. Use the .. syntax when traversing the tree of ports.
 *
 */
export type ValidatorInput = {
  /** The pure blok UtilCall, evaluated client-side against the catalog, that validates the port value. It must return a boolean meaning 'valid'. Argument value_paths may only reference names listed in `dependencies`, plus `value` for the port's own value. */
  call: UtilCallInput;
  /** The form-field subscription list of the validator: the keys of the other ports whose values the call may reference. This list is authoritative: a value_path in the call may only reference these names (plus `value` for the port's own value). Use the .. syntax to traverse the tree of ports, e.g. 'foo..bar' for the child 'bar' of port 'foo'. */
  dependencies?: InputMaybe<Array<Scalars['String']['input']>>;
  /** The error message to display when the validation fails */
  errorMessage?: InputMaybe<Scalars['String']['input']>;
  /** An optional human-readable label for the validator. */
  label?: InputMaybe<Scalars['String']['input']>;
  /** The authoring expression the call was compiled from (informational; never parsed or validated by the server). */
  source?: InputMaybe<Scalars['String']['input']>;
};

/** A catalog's default widget for ports matching a kind and/or structure identifier. A UI applies it when a port has no explicit widget; an identifier match beats a kind match. */
export type WidgetDefault = {
  __typename?: 'WidgetDefault';
  identifier?: Maybe<Scalars['String']['output']>;
  kind?: Maybe<PortKind>;
  returnWidget?: Maybe<ReturnWidget>;
  widget?: Maybe<AssignWidget>;
};

/** A catalog's default widget for ports matching a kind and/or structure identifier. A UI applies it when a port has no explicit widget; an identifier match beats a kind match. */
export type WidgetDefaultInput = {
  /** Structure identifier the default applies to, e.g. '@mikro/image'. */
  identifier?: InputMaybe<Scalars['String']['input']>;
  /** Port kind the default applies to. With `identifier`, both must match. */
  kind?: InputMaybe<PortKind>;
  /** The return widget to render for matching return ports that declare no widget of their own. */
  returnWidget?: InputMaybe<ReturnWidgetInput>;
  /** The assign widget to render for matching argument ports that declare no widget of their own. */
  widget?: InputMaybe<AssignWidgetInput>;
};

/** A schedule of a wiregram: run an agent's interface on an interval or a cron line. */
export type WireScheduleInput = {
  /** The name of the agent whose action runs, as the importing organization sees it (e.g. 'kuvert'). */
  agent: Scalars['String']['input'];
  /** The args every run is assigned with. */
  args?: InputMaybe<Scalars['Args']['input']>;
  /** Run slots missed during downtime late, in order, instead of skipping them. */
  catchUp?: Scalars['Boolean']['input'];
  /** A five-field cron line, read in `timezone` (exclusive with interval_seconds). */
  cron?: InputMaybe<Scalars['String']['input']>;
  /** What the rule is for. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** Whether the rule starts out enabled. An organization's own later switch is kept on re-import. */
  enabled?: Scalars['Boolean']['input'];
  /** The rule stops after this moment. */
  endsAt?: InputMaybe<Scalars['DateTime']['input']>;
  /** Create the runs as ephemeral tasks (housekeeping: retention may drop them early). */
  ephemeralRuns?: Scalars['Boolean']['input'];
  /** The interface of that agent to run (e.g. 'sync_all_mailboxes'). */
  interface: Scalars['String']['input'];
  /** Run every N seconds (exclusive with cron). */
  intervalSeconds?: InputMaybe<Scalars['Int']['input']>;
  /** What the document calls this rule. Unique among the document's rules of its kind; importing again updates the rule with this key. */
  key: Scalars['String']['input'];
  /** The rule stops once it created this many runs. */
  maxRuns?: InputMaybe<Scalars['Int']['input']>;
  /** A human-readable name. */
  name: Scalars['String']['input'];
  /** Whether a run may start while the previous one is open. */
  overlap?: ScheduleOverlap;
  /** The policy of every run the rule creates: ASK holds a child an agent asks for until a person approves it, AUTO runs it unattended. */
  policy?: TaskPolicy;
  /** The IANA zone the cron line is read in. */
  timezone?: Scalars['String']['input'];
};

/** A trigger of a wiregram: run an agent's interface when a service signals a matching object. */
export type WireTriggerInput = {
  /** The name of the agent whose action runs, as the importing organization sees it (e.g. 'kuvert'). */
  agent: Scalars['String']['input'];
  /** The args every run is assigned with. */
  args?: InputMaybe<Scalars['Args']['input']>;
  /** Extra descriptor conditions the signal must satisfy. */
  conditions?: InputMaybe<Array<RequiresInput>>;
  /** Fire at most once per object within this many seconds. */
  debounceSeconds?: InputMaybe<Scalars['Int']['input']>;
  /** What the rule is for. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** Whether the rule starts out enabled. An organization's own later switch is kept on re-import. */
  enabled?: Scalars['Boolean']['input'];
  /** The rule stops after this moment. */
  endsAt?: InputMaybe<Scalars['DateTime']['input']>;
  /** The structure identifier it reacts to, e.g. @mikro/arraydataset. */
  identifier: Scalars['String']['input'];
  /** The interface of that agent to run (e.g. 'sync_all_mailboxes'). */
  interface: Scalars['String']['input'];
  /** What the document calls this rule. Unique among the document's rules of its kind; importing again updates the rule with this key. */
  key: Scalars['String']['input'];
  /** The signal kind it reacts to. */
  kind: SignalKind;
  /** The rule stops once it created this many runs. */
  maxRuns?: InputMaybe<Scalars['Int']['input']>;
  /** A human-readable name. */
  name: Scalars['String']['input'];
  /** The policy of every run the rule creates: ASK holds a child an agent asks for until a person approves it, AUTO runs it unattended. */
  policy?: TaskPolicy;
  /** The STRUCTURE argument that receives the signalled object. */
  port: Scalars['String']['input'];
};

/** An automation document an organization imported, and the owner of the schedules and triggers it created. */
export type Wiregram = {
  __typename?: 'Wiregram';
  /** Who imported it last; the runs of its rules are assigned as this identity. */
  caller: Caller;
  /** When it was first imported. */
  createdAt: Scalars['DateTime']['output'];
  /** What the document says it is for. */
  description?: Maybe<Scalars['String']['output']>;
  /** The document as it was last imported: importable as it is. */
  document: Scalars['AnyDefault']['output'];
  /** Unique ID of the wiregram. */
  id: Scalars['ID']['output'];
  /** What the document calls itself; importing the same key again updates this wiregram. */
  key: Scalars['String']['output'];
  /** Human-readable name. */
  name: Scalars['String']['output'];
  /** The schedules it owns. */
  schedules: Array<Schedule>;
  /** The triggers it owns. */
  triggers: Array<Trigger>;
  /** When it was last imported. */
  updatedAt: Scalars['DateTime']['output'];
};


/** An automation document an organization imported, and the owner of the schedules and triggers it created. */
export type WiregramSchedulesArgs = {
  filters?: InputMaybe<ScheduleFilter>;
  ordering?: Array<ScheduleOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** An automation document an organization imported, and the owner of the schedules and triggers it created. */
export type WiregramTriggersArgs = {
  filters?: InputMaybe<TriggerFilter>;
  ordering?: Array<TriggerOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** Identify a wiregram. */
export type WiregramIdInput = {
  id: Scalars['ID']['input'];
};

/** A wiregram: one document of automation. Importing it creates its schedules and triggers; importing the same key again brings them in line with the new document. */
export type WiregramInput = {
  /** What the document is for. */
  description?: InputMaybe<Scalars['String']['input']>;
  /** What the document calls itself. Importing the same key again updates what the earlier import created. */
  key: Scalars['String']['input'];
  /** A human-readable name. */
  name: Scalars['String']['input'];
  /** The schedules it wants. */
  schedules?: InputMaybe<Array<WireScheduleInput>>;
  /** The triggers it wants. */
  triggers?: InputMaybe<Array<WireTriggerInput>>;
};

/** What sharing a workflow put in a collaboration here (or, tried, would put in) */
export type WorkflowShare = {
  __typename?: 'WorkflowShare';
  /** Put in, with what each needs to be seen */
  added: Array<SharedObject>;
  /** The collaboration's key */
  collaboration: Scalars['ID']['output'];
  /** How many parts came along with their whole, without being put in themselves */
  covered: Scalars['Int']['output'];
  /** Whether nothing was written */
  dryRun: Scalars['Boolean']['output'];
  /** Left out: parts of something made before the workflow and not shared */
  skipped: Array<SkippedObject>;
  /** Structures here that cannot say what created their objects: not looked at */
  unknown: Array<Scalars['String']['output']>;
};

export type _Entity = MediaStore | Session | User;

export type _Service = {
  __typename?: '_Service';
  sdl: Scalars['String']['output'];
};

export type ListActionFragment = { __typename?: 'Action', id: string, availability: ActionAvailability, name: string, description?: string | null, hash: any, kind: ActionKind, scope: ActionScope, stateful: boolean, key: string, version: string, logo?: (
    { __typename?: 'Blok' }
    & BlokLogoFragment
  ) | null, implementations: Array<{ __typename?: 'Implementation', id: string, agent: { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean } }>, app: { __typename?: 'App', identifier: string } };

export type BrowseActionFragment = (
  { __typename?: 'Action', definedAt: any, isDev: boolean, collections: Array<{ __typename?: 'Collection', id: string, name: string }> }
  & ListActionFragment
);

export type ProvidingImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean, blocked: boolean, lastSeen?: any | null } };

export type ActionTestCaseFragment = { __typename?: 'TestCase', id: string, name: string, description: string, isBenchmark: boolean, tester: { __typename?: 'Action', id: string, name: string, hash: any }, results: Array<{ __typename?: 'TestResult', id: string, passed: boolean, createdAt: any, implementation: { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string } }, tester: { __typename?: 'Implementation', id: string, interface: string } }> };

export type ActionOverviewFragment = { __typename?: 'Action', id: string, name: string, hash: any, key: string, version: string, kind: ActionKind, stateful: boolean, pure: boolean, idempotent: boolean, isDev: boolean, scope: ActionScope, definedAt: any, app: { __typename?: 'App', identifier: string }, protocols: Array<{ __typename?: 'Protocol', id: string, name: string }>, collections: Array<{ __typename?: 'Collection', id: string, name: string }>, implementations: Array<(
    { __typename?: 'Implementation' }
    & ProvidingImplementationFragment
  )>, testCases?: Array<(
    { __typename?: 'TestCase' }
    & ActionTestCaseFragment
  )> | null, tests: Array<{ __typename?: 'Action', id: string, name: string, description?: string | null, runs?: Array<{ __typename?: 'Task', latestEventKind: TaskEventKind, implementation_id?: any | null }> | null }> };

export type SearchActionFragment = { __typename?: 'Action', id: string, name: string, description?: string | null, hash: any, kind: ActionKind, scope: ActionScope };

export type GraphNodeActionFragment = (
  { __typename?: 'Action', name: string, description?: string | null, kind: ActionKind, hash: any, id: string, stateful: boolean, collections: Array<{ __typename?: 'Collection', id: string, name: string }>, protocols: Array<{ __typename?: 'Protocol', name: string }>, app: { __typename?: 'App', identifier: string } }
  & PortsFragment
);

export type DetailActionFragment = (
  { __typename?: 'Action', key: string, version: string, hash: any, allowProbe: boolean, logo?: (
    { __typename?: 'Blok' }
    & BlokLogoFragment
  ) | null, implementations: Array<(
    { __typename?: 'Implementation' }
    & MinimalImplementationFragment
  )>, app: { __typename?: 'App', identifier: string } }
  & GraphNodeActionFragment
);

export type PrimaryActionFragment = { __typename?: 'Action', id: string, stateful: boolean, name: string, hash: any, assignable: boolean, liveImplementations: number, hasFits: boolean, estimatedRuntimeSeconds?: number | null, description?: string | null, logo?: (
    { __typename?: 'Blok' }
    & BlokLogoFragment
  ) | null, implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, kind: AgentKind, active: boolean } }>, args: Array<{ __typename?: 'ArgPort', key: string, identifier?: any | null, kind: PortKind, nullable: boolean, default?: any | null }>, returns: Array<{ __typename?: 'ReturnPort', key: string, label?: string | null, identifier?: any | null, kind: PortKind }> };

export type HoverActionFragment = { __typename?: 'Action', id: string, name: string, description?: string | null, kind: ActionKind, stateful: boolean, logo?: (
    { __typename?: 'Blok' }
    & BlokLogoFragment
  ) | null, app: { __typename?: 'App', identifier: string }, implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean } }>, tasks: Array<{ __typename?: 'Task', id: string, latestEventKind: TaskEventKind, isDone: boolean, createdAt: any }> };

export type ActionBlokFragment = { __typename?: 'ActionBlok', id: string, context: ComponentContext, phase: ActionBlokPhase, blok: { __typename?: 'Blok', id: string, context: ComponentContext, heldByAction: boolean, componentTree: any, vocab: number, catalogs: Array<string>, app?: { __typename?: 'App', id: string, identifier: string } | null, resolvedLocals: Array<(
      { __typename?: 'ResolvedBlokLocal' }
      & ResolvedBlokLocalFragment
    )>, demo?: { __typename?: 'BlokDemo', deps?: any | null, args?: any | null, task?: any | null, queries?: any | null, subscriptions?: any | null } | null, queries: Array<{ __typename?: 'BlokQuery', key: string, service: string, document: string, poll?: number | null, more?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }>, subscriptions: Array<{ __typename?: 'BlokSubscription', key: string, service: string, document: string, keep?: number | null, history?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }> } };

export type TaskDependencyAgentFragment = { __typename?: 'TaskDependencyAgent', key: string, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean } };

export type RunTaskFragment = { __typename?: 'Task', id: string, args: any, latestEventKind: TaskEventKind, latestProgress?: number | null, latestMessage?: string | null, latestReturns?: any | null, isDone: boolean, events: Array<(
    { __typename?: 'TaskEvent' }
    & TaskEventFragment
  )>, action: { __typename?: 'Action', id: string, name: string }, implementation?: { __typename?: 'Implementation', id: string, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean } } | null, actionBloks: Array<(
    { __typename?: 'ActionBlok' }
    & ActionBlokFragment
  )>, dependencyAgents: Array<(
    { __typename?: 'TaskDependencyAgent' }
    & TaskDependencyAgentFragment
  )>, space?: { __typename?: 'Space', id: string, name: string } | null };

export type ProtocolAgentFragment = { __typename?: 'Agent', id: string, name: string, app: { __typename?: 'App', identifier: string }, states: Array<(
    { __typename?: 'State' }
    & StateFragment
  )>, implementations: Array<{ __typename?: 'Implementation', interface: string, action: { __typename?: 'Action', key: string, name: string, description?: string | null, args: Array<(
        { __typename?: 'ArgPort' }
        & ArgPortFragment
      )>, returns: Array<(
        { __typename?: 'ReturnPort' }
        & ReturnPortFragment
      )> } }> };

export type BlokLogoFragment = { __typename?: 'Blok', id: string, hash: string };

export type AgentLogoFragment = { __typename?: 'Agent', logo?: { __typename?: 'MaterializedBlok', id: string, blok: (
      { __typename?: 'Blok' }
      & BlokLogoFragment
    ) } | null };

export type AgentFragment = (
  { __typename?: 'Agent', id: string, hash: string, blocked: boolean, pinned: boolean, canStopTasks: boolean, name: string, declaredName: string, description?: string | null, kind: AgentKind, installedAt: any, active: boolean, connected: boolean, lastSeen?: any | null, supervisor?: string | null, implementations: Array<(
    { __typename?: 'Implementation' }
    & ListImplementationFragment
  )>, memoryShelve?: { __typename?: 'MemoryShelve', id: string } | null, states: Array<(
    { __typename?: 'State' }
    & StateFragment
  )>, client: { __typename?: 'Client', clientId: string, release?: { __typename?: 'Release', version: string, app: { __typename?: 'App', identifier: string } } | null, device?: { __typename?: 'Device', deviceId: string } | null }, user: { __typename?: 'User', sub: string }, hardware?: (
    { __typename?: 'AgentHardware' }
    & AgentHardwareFragment
  ) | null, tasks: Array<(
    { __typename?: 'Task' }
    & ListTaskFragment
  )>, placements: Array<(
    { __typename?: 'Placement' }
    & AgentPlacementFragment
  )> }
  & AgentLogoFragment
);

export type ListAgentFragment = (
  { __typename?: 'Agent', id: string, kind: AgentKind, active: boolean, connected: boolean, name: string, lastSeen?: any | null, pinned: boolean, blocked: boolean, supervisor?: string | null, client: { __typename?: 'Client', clientId: string }, user: { __typename?: 'User', sub: string }, app: { __typename?: 'App', identifier: string }, release: { __typename?: 'Release', version: string }, device?: { __typename?: 'Device', id: string, deviceId: string } | null }
  & AgentLogoFragment
);

export type SearchAgentFragment = { __typename?: 'Agent', id: string, name: string, connected: boolean, blocked: boolean, app: { __typename?: 'App', identifier: string }, release: { __typename?: 'Release', version: string } };

export type AgentChangeFragment = { __typename?: 'AgentChange', id: string, name: string, kind: AgentKind, connected: boolean, blocked: boolean, lastSeen?: any | null, client: string, user: string, organization: string, app: string, release: string };

export type AgentChangeEventFragment = { __typename?: 'AgentChangeEvent', delete?: string | null, create?: (
    { __typename?: 'AgentChange' }
    & AgentChangeFragment
  ) | null, update?: (
    { __typename?: 'AgentChange' }
    & AgentChangeFragment
  ) | null };

export type HoverAgentFragment = (
  { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean, blocked: boolean, pinned: boolean, lastSeen?: any | null, supervisor?: string | null, app: { __typename?: 'App', identifier: string }, release: { __typename?: 'Release', version: string }, user: { __typename?: 'User', sub: string }, implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', id: string, name: string } }> }
  & AgentLogoFragment
);

export type StoredAssetFragment = { __typename?: 'Asset', id: string, ref: string, kind: AssetKind, size: number, nodes: Array<string>, width?: number | null, height?: number | null, stats?: { __typename?: 'ModelStats', nodes: number, triangles: number, textures: number, animations: number } | null, file: { __typename?: 'KulisseStore', id: string, key: string, bucket: string } | { __typename?: 'MediaStore', id: string, key: string, bucket: string } };

export type AgentAssetFragment = { __typename?: 'AgentAsset', id: string, name: string, kind: AssetKind, ref: string, size?: number | null, source?: string | null, asset?: (
    { __typename?: 'Asset' }
    & StoredAssetFragment
  ) | null };

export type ModelPolicyFragment = { __typename?: 'ModelPolicy', maxSize: number, maxJson: number, maxNodes: number, maxTriangles: number, maxTextureSize: number, maxTextureMemory: number, maxAnimations: number, extensions: Array<string> };

export type ModelBlokFragment = { __typename?: 'Blok', id: string, name: string, description?: string | null, forNode?: string | null, materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & ListMaterializedBlokFragment
  )> };

export type ListScheduleFragment = { __typename?: 'Schedule', id: string, name: string, enabled: boolean, policy: TaskPolicy, cron?: string | null, intervalSeconds?: number | null, timezone: string, consecutiveFailures: number, lastError?: string | null, description?: string | null, runCount: number, lastRunAt?: any | null, lastErrorAt?: any | null, exhausted: boolean, endsAt?: any | null, maxRuns?: number | null, action: { __typename?: 'Action', id: string, name: string }, agent?: { __typename?: 'Agent', id: string, name: string } | null, nextRun?: { __typename?: 'Task', id: string, notBefore?: any | null, latestEventKind: TaskEventKind, isDone: boolean } | null };

export type DetailScheduleFragment = (
  { __typename?: 'Schedule', args: any, interface?: string | null, ephemeralRuns: boolean, overlap: ScheduleOverlap, catchUp: boolean, lastFiredAt?: any | null, upcoming: Array<any>, wireKey?: string | null, createdAt: any, updatedAt: any, wiregram?: { __typename?: 'Wiregram', id: string, name: string } | null, caller: { __typename?: 'Caller', id: string, user: { __typename?: 'User', id: string, sub: string } }, runs: Array<(
    { __typename?: 'Task' }
    & ListTaskFragment
  )> }
  & ListScheduleFragment
);

export type ListTriggerFragment = { __typename?: 'Trigger', id: string, name: string, enabled: boolean, policy: TaskPolicy, identifier: string, kind: SignalKind, port: string, conditions: any, consecutiveFailures: number, lastError?: string | null, description?: string | null, runCount: number, lastRunAt?: any | null, lastErrorAt?: any | null, exhausted: boolean, endsAt?: any | null, maxRuns?: number | null, debounceSeconds?: number | null, action: { __typename?: 'Action', id: string, name: string }, agent?: { __typename?: 'Agent', id: string, name: string } | null };

export type DetailTriggerFragment = (
  { __typename?: 'Trigger', args: any, interface?: string | null, lastFiredAt?: any | null, createdAt: any, updatedAt: any, wireKey?: string | null, caller: { __typename?: 'Caller', id: string, user: { __typename?: 'User', id: string, sub: string } }, wiregram?: { __typename?: 'Wiregram', id: string, name: string } | null, firings: Array<(
    { __typename?: 'Firing' }
    & ListFiringFragment
  )> }
  & ListTriggerFragment
);

export type ListSignalFragment = { __typename?: 'Signal', id: string, identifier: string, kind: SignalKind, object: string, serviceName: string, descriptors: any, occurredAt?: any | null, receivedAt: any, processedAt?: any | null, service?: { __typename?: 'Service', id: string, name: string } | null, causingTask?: { __typename?: 'Task', id: string, action: { __typename?: 'Action', id: string, name: string } } | null, runs: Array<{ __typename?: 'Task', id: string, action: { __typename?: 'Action', id: string, name: string }, trigger?: { __typename?: 'Trigger', id: string, name: string } | null }> };

export type SignalDeclarationFragment = { __typename?: 'SignalDeclaration', id: string, identifier: string, kind: SignalKind, description?: string | null, descriptorKeys: Array<string>, service: { __typename?: 'Service', id: string, name: string } };

export type ListFiringFragment = { __typename?: 'Firing', id: string, outcome: FiringOutcome, reason?: string | null, replay: boolean, createdAt: any, trigger: { __typename?: 'Trigger', id: string, name: string }, signal: { __typename?: 'Signal', id: string, identifier: string, object: string, kind: SignalKind, occurredAt?: any | null, receivedAt: any }, task?: (
    { __typename?: 'Task' }
    & ListTaskFragment
  ) | null };

export type DetailSignalFragment = (
  { __typename?: 'Signal', firings: Array<(
    { __typename?: 'Firing' }
    & ListFiringFragment
  )> }
  & ListSignalFragment
);

export type ListWiregramFragment = { __typename?: 'Wiregram', id: string, key: string, name: string, description?: string | null, updatedAt: any };

export type DetailWiregramFragment = (
  { __typename?: 'Wiregram', document: any, createdAt: any, caller: { __typename?: 'Caller', id: string, user: { __typename?: 'User', id: string, sub: string } }, schedules: Array<(
    { __typename?: 'Schedule' }
    & ListScheduleFragment
  )>, triggers: Array<(
    { __typename?: 'Trigger' }
    & ListTriggerFragment
  )> }
  & ListWiregramFragment
);

export type ListServiceFragment = { __typename?: 'Service', id: string, name: string, identifier?: string | null, description?: string | null, signals: Array<{ __typename?: 'SignalDeclaration', id: string }>, structures: Array<{ __typename?: 'Structure', id: string }> };

export type DetailServiceFragment = { __typename?: 'Service', id: string, name: string, identifier?: string | null, description?: string | null, signals: Array<(
    { __typename?: 'SignalDeclaration', triggers: Array<{ __typename?: 'Trigger', id: string, name: string }> }
    & SignalDeclarationFragment
  )>, structures: Array<{ __typename?: 'Structure', identifier: string, label?: string | null, description?: string | null, id: string, descriptors: Array<{ __typename?: 'StructureDescriptor', id: string, key: string, type: string, description?: string | null }> }> };

export type DetailFiringFragment = (
  { __typename?: 'Firing', trigger: { __typename?: 'Trigger', id: string, name: string, action: { __typename?: 'Action', id: string, name: string } }, signal: { __typename?: 'Signal', id: string, serviceName: string, descriptors: any } }
  & ListFiringFragment
);

export type RuleChangeFragment = { __typename?: 'RuleChange', id: string, name: string, enabled: boolean, consecutiveFailures: number, lastError?: string | null, runCount: number, lastFiredAt?: any | null, updatedAt: any };

export type SignalChangeFragment = { __typename?: 'SignalChange', id: string, service: string, kind: SignalKind, identifier: string, object: string, receivedAt: any, processedAt?: any | null, fired: number };

export type BlokAgentCallLeafFragment = { __typename?: 'AgentCall', dependency: string, operation: string, arguments?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallLeafArgumentFragment
  )> | null };

export type BlokArgumentInnerFragment = (
  { __typename?: 'ActionArgument', agentCall?: (
    { __typename?: 'AgentCall' }
    & BlokAgentCallLeafFragment
  ) | null }
  & PortCallInnerArgumentFragment
);

export type BlokArgumentFragment = (
  { __typename?: 'ActionArgument', utilCall?: { __typename?: 'UtilCall', operation: string, arguments?: Array<(
      { __typename?: 'ActionArgument' }
      & BlokArgumentInnerFragment
    )> | null } | null, agentCall?: { __typename?: 'AgentCall', dependency: string, operation: string, arguments?: Array<(
      { __typename?: 'ActionArgument' }
      & BlokArgumentInnerFragment
    )> | null } | null, valueList?: Array<(
    { __typename?: 'ActionArgument' }
    & BlokArgumentInnerFragment
  )> | null, valueDict?: Array<(
    { __typename?: 'ActionArgument' }
    & BlokArgumentInnerFragment
  )> | null }
  & PortCallLeafArgumentFragment
);

export type BlokComponentPropFragment = { __typename?: 'ComponentProp', key: string, staticValue?: any | null, declaresValue?: string | null, dynamicValue?: { __typename?: 'DynamicValue', path?: string | null, literal?: string | null } | null, agentCall?: { __typename?: 'AgentCall', dependency: string, operation: string, arguments?: Array<(
      { __typename?: 'ActionArgument' }
      & BlokArgumentFragment
    )> | null } | null, utilCall?: { __typename?: 'UtilCall', operation: string, arguments?: Array<(
      { __typename?: 'ActionArgument' }
      & BlokArgumentFragment
    )> | null } | null };

export type BlokLocalChoiceFragment = { __typename?: 'Choice', value: any, label: string, description?: string | null };

export type BlokLocalChildLeafFragment = { __typename?: 'ArgPort', key: string, label?: string | null, kind: PortKind, description?: string | null, identifier?: any | null, nullable: boolean, default?: any | null, choices?: Array<(
    { __typename?: 'Choice' }
    & BlokLocalChoiceFragment
  )> | null };

export type BlokLocalChildFragment = (
  { __typename?: 'ArgPort', children?: Array<(
    { __typename?: 'ArgPort' }
    & BlokLocalChildLeafFragment
  )> | null }
  & BlokLocalChildLeafFragment
);

export type ResolvedBlokLocalFragment = { __typename?: 'ResolvedBlokLocal', node: string, key: string, label?: string | null, kind: LocalKind, description?: string | null, identifier?: any | null, nullable: boolean, default?: any | null, persist: boolean, choices?: Array<(
    { __typename?: 'Choice' }
    & BlokLocalChoiceFragment
  )> | null, children?: Array<(
    { __typename?: 'ArgPort' }
    & BlokLocalChildFragment
  )> | null };

export type BlokDiagnosticFragment = { __typename?: 'Diagnostic', level: DiagnosticLevel, code: string, message: string, path?: string | null };

export type BlokFragment = { __typename?: 'Blok', id: string, name: string, pinned: boolean, description?: string | null, origin?: string | null, originHash?: string | null, provided: boolean, context: ComponentContext, hasLogo: boolean, hash: string, forModel?: string | null, forNode?: string | null, componentTree: any, vocab: number, catalogs: Array<string>, head?: { __typename?: 'BlokRevision', id: string, number: number } | null, app?: { __typename?: 'App', id: string, identifier: string } | null, providers: Array<{ __typename?: 'Agent', id: string, name: string, connected: boolean }>, materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & ListMaterializedBlokFragment
  )>, dependencies: Array<{ __typename?: 'BlokDependency', id: string, key: string, description?: string | null }>, module: { __typename?: 'Module', id: string, name: string, description?: string | null, isRegistered: boolean }, resolvedLocals: Array<(
    { __typename?: 'ResolvedBlokLocal' }
    & ResolvedBlokLocalFragment
  )>, demo?: { __typename?: 'BlokDemo', deps?: any | null, args?: any | null, task?: any | null, queries?: any | null, subscriptions?: any | null } | null, queries: Array<{ __typename?: 'BlokQuery', key: string, service: string, document: string, poll?: number | null, more?: string | null, variables: Array<(
      { __typename?: 'ActionArgument' }
      & BlokArgumentFragment
    )> }>, subscriptions: Array<{ __typename?: 'BlokSubscription', key: string, service: string, document: string, keep?: number | null, history?: string | null, variables: Array<(
      { __typename?: 'ActionArgument' }
      & BlokArgumentFragment
    )> }>, args: Array<(
    { __typename?: 'ArgPort' }
    & ArgPortFragment
  )>, returns: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnPortFragment
  )>, diagnostics: Array<(
    { __typename?: 'Diagnostic' }
    & BlokDiagnosticFragment
  )> };

export type MaterializedBlokFragment = { __typename?: 'MaterializedBlok', id: string, name?: string | null, pinned: boolean, isDefault: boolean, createdAt: any, unboundDependencies: Array<string>, args: any, taskRole?: TaskBlokRole | null, declaredBy?: { __typename?: 'Agent', id: string, name: string, connected: boolean } | null, blok: (
    { __typename?: 'Blok', hash: string, remixedFrom: Array<{ __typename?: 'MaterializedBlok', id: string, name?: string | null, declaredBy?: { __typename?: 'Agent', id: string, name: string } | null }> }
    & BlokFragment
  ), revision?: { __typename?: 'BlokRevision', id: string, number: number, componentTree: any, vocab: number, catalogs: Array<string>, resolvedLocals: Array<(
      { __typename?: 'ResolvedBlokLocal' }
      & ResolvedBlokLocalFragment
    )>, demo?: { __typename?: 'BlokDemo', deps?: any | null, args?: any | null, task?: any | null, queries?: any | null, subscriptions?: any | null } | null, queries: Array<{ __typename?: 'BlokQuery', key: string, service: string, document: string, poll?: number | null, more?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }>, subscriptions: Array<{ __typename?: 'BlokSubscription', key: string, service: string, document: string, keep?: number | null, history?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }> } | null, pinnedRevision?: { __typename?: 'BlokRevision', id: string, number: number } | null, remixes: Array<(
    { __typename?: 'Blok' }
    & RemixOfFragment
  )>, agentMappings: Array<{ __typename?: 'BlokAgentMapping', key: string, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean } }> };

export type ListBlokFragment = { __typename?: 'Blok', id: string, name: string, pinned: boolean, description?: string | null, context: ComponentContext, hash: string, hasLogo: boolean, provided: boolean, origin?: string | null, originHash?: string | null, app?: { __typename?: 'App', id: string, identifier: string } | null };

export type ListMaterializedBlokFragment = { __typename?: 'MaterializedBlok', id: string, name?: string | null, pinned: boolean, description?: string | null, isDefault: boolean, updatedAt: any, declaredBy?: { __typename?: 'Agent', id: string, name: string } | null, blok: { __typename?: 'Blok', id: string, name: string, description?: string | null, context: ComponentContext, hash: string, hasLogo: boolean }, agentMappings: Array<{ __typename?: 'BlokAgentMapping', key: string, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean } }> };

export type OpenableBlokFragment = { __typename?: 'MaterializedBlok', id: string, name?: string | null, description?: string | null, declaredBy?: { __typename?: 'Agent', id: string, name: string, connected: boolean } | null, blok: { __typename?: 'Blok', id: string, name: string, description?: string | null, args: Array<{ __typename?: 'ArgPort', key: string, identifier?: any | null, kind: PortKind, nullable: boolean }> } };

export type BlokEditorPortMatchLeafFragment = { __typename?: 'PortMatch', at?: number | null, key?: string | null, kind?: PortKind | null, identifier?: string | null, nullable?: boolean | null, dimension?: string | null };

export type BlokEditorPortMatchFragment = (
  { __typename?: 'PortMatch', children?: Array<(
    { __typename?: 'PortMatch', children?: Array<(
      { __typename?: 'PortMatch', children?: Array<{ __typename?: 'PortMatch', key?: string | null }> | null }
      & BlokEditorPortMatchLeafFragment
    )> | null }
    & BlokEditorPortMatchLeafFragment
  )> | null }
  & BlokEditorPortMatchLeafFragment
);

export type BlokEditorActionDependencyFragment = { __typename?: 'ActionDependency', key: string, description?: string | null, optional: boolean, demand?: { __typename?: 'ActionDemand', app?: string | null, forceArgLength?: number | null, forceReturnLength?: number | null, hash?: any | null, idempotent?: boolean | null, key?: string | null, name?: string | null, protocols?: Array<string> | null, pure?: boolean | null, stateful?: boolean | null, version?: string | null, argMatches?: Array<(
      { __typename?: 'PortMatch' }
      & BlokEditorPortMatchFragment
    )> | null, returnMatches?: Array<(
      { __typename?: 'PortMatch' }
      & BlokEditorPortMatchFragment
    )> | null } | null };

export type BlokEditorStateDependencyFragment = { __typename?: 'StateDependency', key: string, description?: string | null, optional: boolean, demand?: { __typename?: 'StateDemand', app?: string | null, hash?: any | null, key?: string | null, protocols?: Array<string> | null, matches?: Array<(
      { __typename?: 'PortMatch' }
      & BlokEditorPortMatchFragment
    )> | null } | null };

export type BlokEditorDependencyFragment = { __typename?: 'BlokDependency', id: string, key: string, description?: string | null, appFilter?: string | null, versionFilter?: string | null, optional: boolean, autoResolvable: boolean, minViableInstances?: number | null, maxViableInstances?: number | null, actionDependencies: Array<(
    { __typename?: 'ActionDependency' }
    & BlokEditorActionDependencyFragment
  )>, stateDependencies: Array<(
    { __typename?: 'StateDependency' }
    & BlokEditorStateDependencyFragment
  )> };

export type BlokEditorFragment = { __typename?: 'Blok', id: string, name: string, description?: string | null, context: ComponentContext, provided: boolean, componentTree: any, vocab: number, catalogs: Array<string>, head?: { __typename?: 'BlokRevision', id: string, number: number } | null, demo?: { __typename?: 'BlokDemo', deps?: any | null, args?: any | null, task?: any | null, queries?: any | null, subscriptions?: any | null } | null, args: Array<(
    { __typename?: 'ArgPort' }
    & ArgPortFragment
  )>, dependencies: Array<(
    { __typename?: 'BlokDependency' }
    & BlokEditorDependencyFragment
  )> };

export type BlokRevisionListItemFragment = { __typename?: 'BlokRevision', id: string, number: number, message?: string | null, createdAt: any, hash: string, author?: { __typename?: 'User', sub: string } | null, task?: { __typename?: 'Task', id: string } | null, parent?: { __typename?: 'BlokRevision', id: string } | null };

export type TaskBlokFragment = { __typename?: 'TaskBlok', role: TaskBlokRole, status: TaskBlokStatus, message?: string | null, values?: any | null, decidedBy?: string | null, createdAt: any, materializedBlok: (
    { __typename?: 'MaterializedBlok' }
    & MaterializedBlokFragment
  ) };

export type AgentOwnBlokFragment = { __typename?: 'MaterializedBlok', id: string, name?: string | null, description?: string | null, isDefault: boolean, blok: { __typename?: 'Blok', id: string, name: string, description?: string | null, context: ComponentContext, hash: string, hasLogo: boolean }, remixes: Array<(
    { __typename?: 'Blok' }
    & RemixOfFragment
  )> };

export type RemixCandidateFragment = { __typename?: 'MaterializedBlok', id: string, name?: string | null, blok: { __typename?: 'Blok', id: string, name: string, context: ComponentContext, hash: string, hasLogo: boolean }, declaredBy?: { __typename?: 'Agent', id: string, name: string, connected: boolean } | null };

export type RemixOfFragment = { __typename?: 'Blok', id: string, name: string, materializedBloks: Array<{ __typename?: 'MaterializedBlok', id: string }> };

export type CalendarTaskFragment = { __typename?: 'Task', id: string, reference?: string | null, isDone: boolean, latestEventKind: TaskEventKind, notBefore?: any | null, durationSeconds?: number | null, durationExplicit: boolean, occupiesFrom: any, occupiesUntil: any, args: any, action: { __typename?: 'Action', id: string, name: string }, agent?: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, user: { __typename?: 'User', sub: string } } | null, bookings: Array<{ __typename?: 'Booking', id: string, identifier: string, object: string, clashes: Array<{ __typename?: 'Booking', id: string, task: { __typename?: 'Task', id: string } }> }> };

export type PlannableAgentFragment = { __typename?: 'Agent', id: string, name: string, kind: AgentKind, active: boolean, blocked: boolean, user: { __typename?: 'User', sub: string }, implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', id: string, name: string, description?: string | null, args: Array<{ __typename?: 'ArgPort', key: string }> } }> };

export type ResourceBookingFragment = { __typename?: 'Booking', id: string, identifier: string, object: string, start: any, end: any, clashes: Array<{ __typename?: 'Booking', id: string }>, task: { __typename?: 'Task', id: string, isDone: boolean, latestEventKind: TaskEventKind, action: { __typename?: 'Action', id: string, name: string }, agent?: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, user: { __typename?: 'User', sub: string } } | null } };

export type CalendarRunFragment = { __typename?: 'Task', id: string, createdAt: any, finishedAt?: any | null, isDone: boolean, latestEventKind: TaskEventKind, notBefore?: any | null, action: { __typename?: 'Action', id: string, name: string }, caller?: { __typename?: 'Caller', id: string, user: { __typename?: 'User', sub: string } } | null };

export type ClientFragment = { __typename?: 'Client', id: string, clientId: string };

export type ListClientFragment = { __typename?: 'Client', id: string, clientId: string, release?: { __typename?: 'Release', id: string, version: string, app: { __typename?: 'App', id: string, identifier: string } } | null };

export type MediaUploadGrantFragment = { __typename?: 'MediaUploadGrant', accessKey: string, secretKey: string, sessionToken: string, path: string, key: string, bucket: string, expiresIn: number, maxBytes: number, store: string };

export type AssetUploadGrantFragment = { __typename?: 'AssetUploadGrant', accessKey: string, secretKey: string, sessionToken: string, path: string, key: string, bucket: string, region: string, expiresIn: number, maxBytes: number, store: string };

export type KulisseAccessGrantFragment = { __typename?: 'KulisseAccessGrant', accessKey: string, secretKey: string, sessionToken: string, expiresIn: number, region: string, path: string, key: string, bucket: string };

export type MediaAccessGrantFragment = { __typename?: 'MediaAccessGrant', accessKey: string, secretKey: string, sessionToken: string, expiresIn: number, region: string, path: string, key: string, bucket: string };

export type MediaStoreFragment = { __typename?: 'MediaStore', id: string, key: string, bucket: string };

export type DetailDependencyFragment = { __typename?: 'Dependency', id: string, key: string, appFilter?: string | null, versionFilter?: string | null, autoResolvable: boolean };

export type ListDependencyFragment = { __typename?: 'Dependency', id: string, key: string, description?: string | null, appFilter?: string | null, versionFilter?: string | null, autoResolvable: boolean, optional: boolean, minViableInstances?: number | null, maxViableInstances?: number | null, singular: boolean };

export type DependencyTreeNodeFragment = { __typename?: 'ResolvedAgentDependency', key: string, unmet?: string | null, dependency?: (
    { __typename?: 'Dependency' }
    & ListDependencyFragment
  ) | null };

export type DependencyTreeBindingFragment = { __typename?: 'ImplementationMapping', key: string, implementation: { __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', id: string, name: string } } };

export type DependencyTreeLevel4Fragment = (
  { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', agentId: string, agent: (
      { __typename?: 'Agent' }
      & ListAgentFragment
    ), mappedImplementations: Array<(
      { __typename?: 'ImplementationMapping' }
      & DependencyTreeBindingFragment
    )> }> }
  & DependencyTreeNodeFragment
);

export type DependencyTreeLevel3Fragment = (
  { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', agentId: string, agent: (
      { __typename?: 'Agent' }
      & ListAgentFragment
    ), mappedImplementations: Array<(
      { __typename?: 'ImplementationMapping', resolvedDependencies: Array<(
        { __typename?: 'ResolvedAgentDependency' }
        & DependencyTreeLevel4Fragment
      )> }
      & DependencyTreeBindingFragment
    )> }> }
  & DependencyTreeNodeFragment
);

export type DependencyTreeLevel2Fragment = (
  { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', agentId: string, agent: (
      { __typename?: 'Agent' }
      & ListAgentFragment
    ), mappedImplementations: Array<(
      { __typename?: 'ImplementationMapping', resolvedDependencies: Array<(
        { __typename?: 'ResolvedAgentDependency' }
        & DependencyTreeLevel3Fragment
      )> }
      & DependencyTreeBindingFragment
    )> }> }
  & DependencyTreeNodeFragment
);

export type DependencyTreeLevel1Fragment = (
  { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', agentId: string, agent: (
      { __typename?: 'Agent' }
      & ListAgentFragment
    ), mappedImplementations: Array<(
      { __typename?: 'ImplementationMapping', resolvedDependencies: Array<(
        { __typename?: 'ResolvedAgentDependency' }
        & DependencyTreeLevel2Fragment
      )> }
      & DependencyTreeBindingFragment
    )> }> }
  & DependencyTreeNodeFragment
);

export type DependencyTreeRootFragment = (
  { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', agentId: string, agent: (
      { __typename?: 'Agent' }
      & ListAgentFragment
    ), mappedImplementations: Array<(
      { __typename?: 'ImplementationMapping', resolvedDependencies: Array<(
        { __typename?: 'ResolvedAgentDependency' }
        & DependencyTreeLevel1Fragment
      )> }
      & DependencyTreeBindingFragment
    )> }> }
  & DependencyTreeNodeFragment
);

export type FrozenBindingFragment = { __typename?: 'ResolvedAgentDependency', key: string, mappedAgents: Array<{ __typename?: 'AgentMapping', agentId: string, agent: { __typename?: 'Agent', id: string, name: string, placements: Array<(
        { __typename?: 'Placement' }
        & AgentPlacementFragment
      )> } }> };

export type DetailImplementationFragment = { __typename?: 'Implementation', id: string, name: string, interface: string, execution: Execution, dynamicAsks: boolean, dynamicCalls: boolean, dynamicInforms: boolean, effects: Effects, codeHash?: string | null, needsToken: boolean, provenanceAudience?: Array<string> | null, params: any, higherOrderConfig: any, interactions: Array<(
    { __typename?: 'ImplementationInteraction' }
    & ImplementationInteractionFragment
  )>, estimatedRuntime?: (
    { __typename?: 'EstimatedRuntime' }
    & EstimatedRuntimeFragment
  ) | null, fits: Array<(
    { __typename?: 'ImplementationFit' }
    & ImplementationFitFragment
  )>, action: (
    { __typename?: 'Action' }
    & DetailActionFragment
  ), agent: { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean, blocked: boolean, kind: AgentKind, lastSeen?: any | null, hash: string, hardware?: (
      { __typename?: 'AgentHardware' }
      & AgentHardwareFragment
    ) | null, app: { __typename?: 'App', identifier: string }, client: { __typename?: 'Client', id: string } }, dependencies: Array<(
    { __typename?: 'Dependency' }
    & ListDependencyFragment
  )>, manipulates: Array<{ __typename?: 'State', id: string, interface: string, definition: { __typename?: 'StateDefinition', name: string } }>, resolutions: Array<{ __typename?: 'Resolution', id: string, name: string, resolvedAt: any }>, higherOrderFor?: { __typename?: 'Implementation', id: string, interface: string, name: string } | null, lowerOrderImplementations: Array<{ __typename?: 'Implementation', id: string, interface: string, name: string }>, tests: Array<{ __typename?: 'Implementation', id: string, interface: string, name: string }>, myLatestTask?: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) | null };

export type ListImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, execution: Execution, action: { __typename?: 'Action', id: string, description?: string | null, name: string, stateful: boolean, logo?: (
      { __typename?: 'Blok' }
      & BlokLogoFragment
    ) | null, assignBloks: Array<{ __typename?: 'ActionBlok', id: string }> }, agent: { __typename?: 'Agent', name: string, active: boolean } };

export type RunOnImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, fits: Array<(
    { __typename?: 'ImplementationFit' }
    & ImplementationFitFragment
  )>, action: { __typename?: 'Action', id: string, name: string }, agent: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, active: boolean, connected: boolean, hardware?: (
      { __typename?: 'AgentHardware' }
      & AgentHardwareFragment
    ) | null } };

export type ReplyerImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, active: boolean, connected: boolean, app: { __typename?: 'App', identifier: string }, release: { __typename?: 'Release', version: string }, device?: { __typename?: 'Device', deviceId: string } | null } };

export type EstimatedRuntimeFragment = { __typename?: 'EstimatedRuntime', callJson: any, source?: string | null, uiCallJson?: any | null, uiSource?: string | null };

export type ImplementationFitFragment = { __typename?: 'ImplementationFit', port: string, callJson: any, source?: string | null, compiledPath: string };

export type AgentHardwareFragment = { __typename?: 'AgentHardware', cpuCount?: number | null, memoryMib?: number | null, gpus: Array<{ __typename?: 'AgentGpu', name: string, memoryMib?: number | null }> };

export type MinimalImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, dependencies: Array<{ __typename?: 'Dependency', key: string }>, estimatedRuntime?: (
    { __typename?: 'EstimatedRuntime' }
    & EstimatedRuntimeFragment
  ) | null, fits: Array<(
    { __typename?: 'ImplementationFit' }
    & ImplementationFitFragment
  )>, agent: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, active: boolean, hardware?: (
      { __typename?: 'AgentHardware' }
      & AgentHardwareFragment
    ) | null } };

export type ImplementationStatsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ImplementationStatsQuery = { __typename?: 'Query', taskStats: { __typename?: 'TaskStats', count: number } };

export type HoverImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, execution: Execution, effects: Effects, action: { __typename?: 'Action', id: string, name: string, description?: string | null, kind: ActionKind, stateful: boolean, app: { __typename?: 'App', identifier: string }, args: Array<{ __typename?: 'ArgPort', key: string, label?: string | null, kind: PortKind, nullable: boolean, default?: any | null }> }, agent: { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean } };

export type InstallerImplementationFragment = { __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', id: string, name: string, args: Array<{ __typename?: 'ArgPort', key: string, nullable: boolean }> }, agent: { __typename?: 'Agent', id: string, name: string, active: boolean, connected: boolean, app: { __typename?: 'App', identifier: string }, device?: { __typename?: 'Device', id: string, deviceId: string } | null, user: { __typename?: 'User', sub: string } } };

export type ImplementationInteractionFragment = { __typename?: 'ImplementationInteraction', id: string, key: string, role: TaskBlokRole, description?: string | null, blok: { __typename?: 'Blok', id: string, context: ComponentContext, heldByAction: boolean, componentTree: any, vocab: number, catalogs: Array<string>, args: Array<{ __typename?: 'ArgPort', key: string, kind: PortKind, label?: string | null, nullable: boolean, identifier?: any | null }>, returns: Array<{ __typename?: 'ReturnPort', key: string, kind: PortKind, label?: string | null, nullable: boolean, identifier?: any | null }>, resolvedLocals: Array<(
      { __typename?: 'ResolvedBlokLocal' }
      & ResolvedBlokLocalFragment
    )>, demo?: { __typename?: 'BlokDemo', deps?: any | null, args?: any | null, task?: any | null, queries?: any | null, subscriptions?: any | null } | null, queries: Array<{ __typename?: 'BlokQuery', key: string, service: string, document: string, poll?: number | null, more?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }>, subscriptions: Array<{ __typename?: 'BlokSubscription', key: string, service: string, document: string, keep?: number | null, history?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }> } };

export type MemoryShelveFragment = { __typename?: 'MemoryShelve', id: string, name: string, agent: { __typename?: 'Agent', name: string }, drawers: Array<{ __typename?: 'MemoryDrawer', id: string, label: string, description?: string | null, resourceId: string }> };

export type ListMemoryShelveFragment = { __typename?: 'MemoryShelve', id: string, name: string, agent: { __typename?: 'Agent', name: string } };

export type PlacementFragment = { __typename?: 'Placement', id: string, name: string, affineMatrix?: any | null, agent: { __typename?: 'Agent', id: string } };

export type SpacePlacementFragment = { __typename?: 'Placement', id: string, name: string, role: string, affineMatrix?: any | null, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean } };

export type AgentPlacementFragment = { __typename?: 'Placement', id: string, name: string, affineMatrix?: any | null, space: { __typename?: 'Space', id: string, name: string } };

export type ListPlacementFragment = { __typename?: 'Placement', id: string, name: string, affineMatrix?: any | null };

export type StringAssignWidgetFragment = { __typename: 'StringAssignWidget', kind: AssignWidgetKind, followValue?: string | null, placeholder?: string | null, asParagraph?: boolean | null };

export type SliderAssignWidgetFragment = { __typename: 'SliderAssignWidget', kind: AssignWidgetKind, followValue?: string | null, min?: number | null, max?: number | null, step?: number | null };

export type StateChoiceAssignWidgetFragment = { __typename: 'StateChoiceAssignWidget', kind: AssignWidgetKind, followValue?: string | null, statePath?: string | null, dependency?: string | null, dependencies?: Array<string> | null, stateCall?: (
    { __typename?: 'UtilCall' }
    & PortCallFragment
  ) | null, stateAccessors?: Array<{ __typename?: 'StateAccessor', optionKey: OptionKey, path?: string | null, call?: (
      { __typename?: 'UtilCall' }
      & PortCallFragment
    ) | null }> | null };

export type ProxyWidgetFragment = { __typename: 'ProxyWidget', kind: AssignWidgetKind, followValue?: string | null, targetPort: string, targetAction: string, targetDependency?: string | null };

export type FilterPortFragment = { __typename: 'ArgPort', kind: PortKind, key: string, identifier?: any | null, description?: string | null, nullable: boolean, widget?: { __typename?: 'BlokAssignWidget' } | { __typename?: 'ChoiceAssignWidget' } | { __typename?: 'CustomAssignWidget' } | { __typename?: 'ProxyWidget' } | { __typename?: 'SearchAssignWidget', query: string } | { __typename?: 'SliderAssignWidget' } | { __typename?: 'StateChoiceAssignWidget' } | { __typename?: 'StringAssignWidget' } | null };

export type SearchAssignWidgetFragment = { __typename: 'SearchAssignWidget', kind: AssignWidgetKind, followValue?: string | null, query: string, ward: string, dependencies?: Array<string> | null, filters?: Array<(
    { __typename?: 'ArgPort' }
    & FilterPortFragment
  )> | null };

export type CustomAssignWidgetFragment = { __typename: 'CustomAssignWidget', kind: AssignWidgetKind, followValue?: string | null, component: string, children?: any | null, dependencies?: Array<string> | null, props?: Array<(
    { __typename?: 'ComponentProp' }
    & BlokComponentPropFragment
  )> | null, fallback?: { __typename: 'BlokAssignWidget', kind: AssignWidgetKind } | (
    { __typename: 'ChoiceAssignWidget', kind: AssignWidgetKind }
    & ChoiceAssignWidgetFragment
  ) | { __typename: 'CustomAssignWidget', kind: AssignWidgetKind } | (
    { __typename: 'ProxyWidget', kind: AssignWidgetKind }
    & ProxyWidgetFragment
  ) | (
    { __typename: 'SearchAssignWidget', kind: AssignWidgetKind }
    & SearchAssignWidgetFragment
  ) | (
    { __typename: 'SliderAssignWidget', kind: AssignWidgetKind }
    & SliderAssignWidgetFragment
  ) | (
    { __typename: 'StateChoiceAssignWidget', kind: AssignWidgetKind }
    & StateChoiceAssignWidgetFragment
  ) | (
    { __typename: 'StringAssignWidget', kind: AssignWidgetKind }
    & StringAssignWidgetFragment
  ) | null };

export type BlokAssignWidgetFragment = { __typename: 'BlokAssignWidget', kind: AssignWidgetKind, followValue?: string | null, source: string, vocab: number, fallback?: { __typename: 'BlokAssignWidget', kind: AssignWidgetKind } | (
    { __typename: 'ChoiceAssignWidget', kind: AssignWidgetKind }
    & ChoiceAssignWidgetFragment
  ) | { __typename: 'CustomAssignWidget', kind: AssignWidgetKind } | (
    { __typename: 'ProxyWidget', kind: AssignWidgetKind }
    & ProxyWidgetFragment
  ) | (
    { __typename: 'SearchAssignWidget', kind: AssignWidgetKind }
    & SearchAssignWidgetFragment
  ) | (
    { __typename: 'SliderAssignWidget', kind: AssignWidgetKind }
    & SliderAssignWidgetFragment
  ) | (
    { __typename: 'StateChoiceAssignWidget', kind: AssignWidgetKind }
    & StateChoiceAssignWidgetFragment
  ) | (
    { __typename: 'StringAssignWidget', kind: AssignWidgetKind }
    & StringAssignWidgetFragment
  ) | null };

export type ChoiceAssignWidgetFragment = { __typename: 'ChoiceAssignWidget', kind: AssignWidgetKind, followValue?: string | null, placeholder?: string | null };

export type ArgChildPortDeepFragment = { __typename: 'ArgPort', kind: PortKind, key: string, label?: string | null, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, description?: string | null, nullable: boolean, default?: any | null, requires?: Array<{ __typename?: 'Requires', key: string, operator: DescriptorOperator, value?: any | null }> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null, widget?: (
    { __typename?: 'BlokAssignWidget' }
    & AssignWidget_BlokAssignWidget_Fragment
  ) | (
    { __typename?: 'ChoiceAssignWidget' }
    & AssignWidget_ChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'CustomAssignWidget' }
    & AssignWidget_CustomAssignWidget_Fragment
  ) | (
    { __typename?: 'ProxyWidget' }
    & AssignWidget_ProxyWidget_Fragment
  ) | (
    { __typename?: 'SearchAssignWidget' }
    & AssignWidget_SearchAssignWidget_Fragment
  ) | (
    { __typename?: 'SliderAssignWidget' }
    & AssignWidget_SliderAssignWidget_Fragment
  ) | (
    { __typename?: 'StateChoiceAssignWidget' }
    & AssignWidget_StateChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'StringAssignWidget' }
    & AssignWidget_StringAssignWidget_Fragment
  ) | null, children?: Array<{ __typename: 'ArgPort', kind: PortKind, key: string, identifier?: any | null, nullable: boolean, requires?: Array<{ __typename?: 'Requires', key: string, operator: DescriptorOperator, value?: any | null }> | null, widget?: (
      { __typename?: 'BlokAssignWidget' }
      & AssignWidget_BlokAssignWidget_Fragment
    ) | (
      { __typename?: 'ChoiceAssignWidget' }
      & AssignWidget_ChoiceAssignWidget_Fragment
    ) | (
      { __typename?: 'CustomAssignWidget' }
      & AssignWidget_CustomAssignWidget_Fragment
    ) | (
      { __typename?: 'ProxyWidget' }
      & AssignWidget_ProxyWidget_Fragment
    ) | (
      { __typename?: 'SearchAssignWidget' }
      & AssignWidget_SearchAssignWidget_Fragment
    ) | (
      { __typename?: 'SliderAssignWidget' }
      & AssignWidget_SliderAssignWidget_Fragment
    ) | (
      { __typename?: 'StateChoiceAssignWidget' }
      & AssignWidget_StateChoiceAssignWidget_Fragment
    ) | (
      { __typename?: 'StringAssignWidget' }
      & AssignWidget_StringAssignWidget_Fragment
    ) | null }> | null };

export type ArgChildPortNestedFragment = { __typename: 'ArgPort', kind: PortKind, key: string, label?: string | null, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, description?: string | null, nullable: boolean, default?: any | null, requires?: Array<{ __typename?: 'Requires', key: string, operator: DescriptorOperator, value?: any | null }> | null, children?: Array<(
    { __typename?: 'ArgPort' }
    & ArgChildPortDeepFragment
  )> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null, widget?: (
    { __typename?: 'BlokAssignWidget' }
    & AssignWidget_BlokAssignWidget_Fragment
  ) | (
    { __typename?: 'ChoiceAssignWidget' }
    & AssignWidget_ChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'CustomAssignWidget' }
    & AssignWidget_CustomAssignWidget_Fragment
  ) | (
    { __typename?: 'ProxyWidget' }
    & AssignWidget_ProxyWidget_Fragment
  ) | (
    { __typename?: 'SearchAssignWidget' }
    & AssignWidget_SearchAssignWidget_Fragment
  ) | (
    { __typename?: 'SliderAssignWidget' }
    & AssignWidget_SliderAssignWidget_Fragment
  ) | (
    { __typename?: 'StateChoiceAssignWidget' }
    & AssignWidget_StateChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'StringAssignWidget' }
    & AssignWidget_StringAssignWidget_Fragment
  ) | null, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null, validators?: Array<(
    { __typename?: 'Validator' }
    & ValidatorFragment
  )> | null };

export type ArgChildPortFragment = { __typename: 'ArgPort', kind: PortKind, key: string, label?: string | null, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, nullable: boolean, description?: string | null, default?: any | null, requires?: Array<{ __typename?: 'Requires', key: string, operator: DescriptorOperator, value?: any | null }> | null, children?: Array<(
    { __typename?: 'ArgPort' }
    & ArgChildPortNestedFragment
  )> | null, widget?: (
    { __typename?: 'BlokAssignWidget' }
    & AssignWidget_BlokAssignWidget_Fragment
  ) | (
    { __typename?: 'ChoiceAssignWidget' }
    & AssignWidget_ChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'CustomAssignWidget' }
    & AssignWidget_CustomAssignWidget_Fragment
  ) | (
    { __typename?: 'ProxyWidget' }
    & AssignWidget_ProxyWidget_Fragment
  ) | (
    { __typename?: 'SearchAssignWidget' }
    & AssignWidget_SearchAssignWidget_Fragment
  ) | (
    { __typename?: 'SliderAssignWidget' }
    & AssignWidget_SliderAssignWidget_Fragment
  ) | (
    { __typename?: 'StateChoiceAssignWidget' }
    & AssignWidget_StateChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'StringAssignWidget' }
    & AssignWidget_StringAssignWidget_Fragment
  ) | null, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null, validators?: Array<(
    { __typename?: 'Validator' }
    & ValidatorFragment
  )> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null };

export type ReturnChildPortDeepFragment = { __typename: 'ReturnPort', kind: PortKind, key: string, label?: string | null, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, description?: string | null, nullable: boolean, provides?: Array<{ __typename?: 'Provides', key: string, operator: DescriptorOperator, value?: any | null }> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null, widget?: (
    { __typename?: 'ChoiceReturnWidget' }
    & ReturnWidget_ChoiceReturnWidget_Fragment
  ) | (
    { __typename?: 'CustomReturnWidget' }
    & ReturnWidget_CustomReturnWidget_Fragment
  ) | null, children?: Array<{ __typename: 'ReturnPort', kind: PortKind, key: string, identifier?: any | null, nullable: boolean, widget?: (
      { __typename?: 'ChoiceReturnWidget' }
      & ReturnWidget_ChoiceReturnWidget_Fragment
    ) | (
      { __typename?: 'CustomReturnWidget' }
      & ReturnWidget_CustomReturnWidget_Fragment
    ) | null }> | null };

export type ReturnChildPortNestedFragment = { __typename: 'ReturnPort', kind: PortKind, key: string, label?: string | null, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, description?: string | null, nullable: boolean, provides?: Array<{ __typename?: 'Provides', key: string, operator: DescriptorOperator, value?: any | null }> | null, children?: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnChildPortDeepFragment
  )> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null, widget?: (
    { __typename?: 'ChoiceReturnWidget' }
    & ReturnWidget_ChoiceReturnWidget_Fragment
  ) | (
    { __typename?: 'CustomReturnWidget' }
    & ReturnWidget_CustomReturnWidget_Fragment
  ) | null, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null };

export type ReturnChildPortFragment = { __typename: 'ReturnPort', kind: PortKind, key: string, label?: string | null, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, nullable: boolean, description?: string | null, provides?: Array<{ __typename?: 'Provides', key: string, operator: DescriptorOperator, value?: any | null }> | null, children?: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnChildPortNestedFragment
  )> | null, widget?: (
    { __typename?: 'ChoiceReturnWidget' }
    & ReturnWidget_ChoiceReturnWidget_Fragment
  ) | (
    { __typename?: 'CustomReturnWidget' }
    & ReturnWidget_CustomReturnWidget_Fragment
  ) | null, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null };

type BaseEffect_CustomEffect_Fragment = { __typename: 'CustomEffect', kind: EffectKind, dependencies: Array<string>, source?: string | null, call: (
    { __typename?: 'UtilCall' }
    & PortCallFragment
  ) };

type BaseEffect_HideEffect_Fragment = { __typename: 'HideEffect', kind: EffectKind, dependencies: Array<string>, source?: string | null, call: (
    { __typename?: 'UtilCall' }
    & PortCallFragment
  ) };

type BaseEffect_MessageEffect_Fragment = { __typename: 'MessageEffect', kind: EffectKind, dependencies: Array<string>, source?: string | null, call: (
    { __typename?: 'UtilCall' }
    & PortCallFragment
  ) };

export type BaseEffectFragment = BaseEffect_CustomEffect_Fragment | BaseEffect_HideEffect_Fragment | BaseEffect_MessageEffect_Fragment;

export type CustomEffectFragment = (
  { __typename: 'CustomEffect', kind: EffectKind }
  & BaseEffect_CustomEffect_Fragment
);

export type MessageEffectFragment = (
  { __typename: 'MessageEffect', kind: EffectKind, message: string }
  & BaseEffect_MessageEffect_Fragment
);

export type HideEffectFragment = (
  { __typename: 'HideEffect', fade: boolean }
  & BaseEffect_HideEffect_Fragment
);

type PortEffect_CustomEffect_Fragment = (
  { __typename?: 'CustomEffect' }
  & CustomEffectFragment
);

type PortEffect_HideEffect_Fragment = (
  { __typename?: 'HideEffect' }
  & HideEffectFragment
);

type PortEffect_MessageEffect_Fragment = (
  { __typename?: 'MessageEffect' }
  & MessageEffectFragment
);

export type PortEffectFragment = PortEffect_CustomEffect_Fragment | PortEffect_HideEffect_Fragment | PortEffect_MessageEffect_Fragment;

type AssignWidget_BlokAssignWidget_Fragment = (
  { __typename: 'BlokAssignWidget', kind: AssignWidgetKind }
  & BlokAssignWidgetFragment
);

type AssignWidget_ChoiceAssignWidget_Fragment = (
  { __typename: 'ChoiceAssignWidget', kind: AssignWidgetKind }
  & ChoiceAssignWidgetFragment
);

type AssignWidget_CustomAssignWidget_Fragment = (
  { __typename: 'CustomAssignWidget', kind: AssignWidgetKind }
  & CustomAssignWidgetFragment
);

type AssignWidget_ProxyWidget_Fragment = (
  { __typename: 'ProxyWidget', kind: AssignWidgetKind }
  & ProxyWidgetFragment
);

type AssignWidget_SearchAssignWidget_Fragment = (
  { __typename: 'SearchAssignWidget', kind: AssignWidgetKind }
  & SearchAssignWidgetFragment
);

type AssignWidget_SliderAssignWidget_Fragment = (
  { __typename: 'SliderAssignWidget', kind: AssignWidgetKind }
  & SliderAssignWidgetFragment
);

type AssignWidget_StateChoiceAssignWidget_Fragment = (
  { __typename: 'StateChoiceAssignWidget', kind: AssignWidgetKind }
  & StateChoiceAssignWidgetFragment
);

type AssignWidget_StringAssignWidget_Fragment = (
  { __typename: 'StringAssignWidget', kind: AssignWidgetKind }
  & StringAssignWidgetFragment
);

export type AssignWidgetFragment = AssignWidget_BlokAssignWidget_Fragment | AssignWidget_ChoiceAssignWidget_Fragment | AssignWidget_CustomAssignWidget_Fragment | AssignWidget_ProxyWidget_Fragment | AssignWidget_SearchAssignWidget_Fragment | AssignWidget_SliderAssignWidget_Fragment | AssignWidget_StateChoiceAssignWidget_Fragment | AssignWidget_StringAssignWidget_Fragment;

export type ValidatorFragment = { __typename?: 'Validator', dependencies?: Array<string> | null, label?: string | null, errorMessage?: string | null, source?: string | null, call: (
    { __typename?: 'UtilCall' }
    & PortCallFragment
  ) };

export type ArgPortFragment = { __typename: 'ArgPort', key: string, label?: string | null, nullable: boolean, description?: string | null, kind: PortKind, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, default?: any | null, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null, widget?: (
    { __typename?: 'BlokAssignWidget' }
    & AssignWidget_BlokAssignWidget_Fragment
  ) | (
    { __typename?: 'ChoiceAssignWidget' }
    & AssignWidget_ChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'CustomAssignWidget' }
    & AssignWidget_CustomAssignWidget_Fragment
  ) | (
    { __typename?: 'ProxyWidget' }
    & AssignWidget_ProxyWidget_Fragment
  ) | (
    { __typename?: 'SearchAssignWidget' }
    & AssignWidget_SearchAssignWidget_Fragment
  ) | (
    { __typename?: 'SliderAssignWidget' }
    & AssignWidget_SliderAssignWidget_Fragment
  ) | (
    { __typename?: 'StateChoiceAssignWidget' }
    & AssignWidget_StateChoiceAssignWidget_Fragment
  ) | (
    { __typename?: 'StringAssignWidget' }
    & AssignWidget_StringAssignWidget_Fragment
  ) | null, children?: Array<(
    { __typename?: 'ArgPort' }
    & ArgChildPortFragment
  )> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null, validators?: Array<(
    { __typename?: 'Validator' }
    & ValidatorFragment
  )> | null, requires?: Array<{ __typename?: 'Requires', key: string, operator: DescriptorOperator, value?: any | null }> | null };

export type ReturnPortFragment = { __typename: 'ReturnPort', key: string, label?: string | null, nullable: boolean, description?: string | null, kind: PortKind, identifier?: any | null, referenceUnit?: string | null, proposedUnits?: Array<string> | null, dimension?: string | null, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null, widget?: (
    { __typename?: 'ChoiceReturnWidget' }
    & ReturnWidget_ChoiceReturnWidget_Fragment
  ) | (
    { __typename?: 'CustomReturnWidget' }
    & ReturnWidget_CustomReturnWidget_Fragment
  ) | null, children?: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnChildPortFragment
  )> | null, choices?: Array<{ __typename?: 'Choice', value: any, label: string, description?: string | null }> | null, provides?: Array<{ __typename?: 'Provides', key: string, operator: DescriptorOperator, value?: any | null }> | null };

export type CustomReturnWidgetFragment = { __typename: 'CustomReturnWidget', kind: ReturnWidgetKind, component: string, props?: Array<(
    { __typename?: 'ComponentProp' }
    & BlokComponentPropFragment
  )> | null };

export type ChoiceReturnWidgetFragment = { __typename: 'ChoiceReturnWidget', kind: ReturnWidgetKind };

type ReturnWidget_ChoiceReturnWidget_Fragment = (
  { __typename: 'ChoiceReturnWidget', kind: ReturnWidgetKind }
  & ChoiceReturnWidgetFragment
);

type ReturnWidget_CustomReturnWidget_Fragment = (
  { __typename: 'CustomReturnWidget', kind: ReturnWidgetKind }
  & CustomReturnWidgetFragment
);

export type ReturnWidgetFragment = ReturnWidget_ChoiceReturnWidget_Fragment | ReturnWidget_CustomReturnWidget_Fragment;

export type PortGroupFragment = { __typename?: 'PortGroup', key: string, title?: string | null, description?: string | null, ports: Array<string>, effects?: Array<(
    { __typename?: 'CustomEffect' }
    & PortEffect_CustomEffect_Fragment
  ) | (
    { __typename?: 'HideEffect' }
    & PortEffect_HideEffect_Fragment
  ) | (
    { __typename?: 'MessageEffect' }
    & PortEffect_MessageEffect_Fragment
  )> | null };

export type PortsFragment = { __typename?: 'Action', args: Array<(
    { __typename?: 'ArgPort' }
    & ArgPortFragment
  )>, returns: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnPortFragment
  )>, portGroups: Array<(
    { __typename?: 'PortGroup' }
    & PortGroupFragment
  )> };

export type PortCallLeafArgumentFragment = { __typename?: 'ActionArgument', key?: string | null, valueLiteral?: any | null, valuePath?: string | null };

export type PortCallLeafFragment = { __typename?: 'UtilCall', operation: string, arguments?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallLeafArgumentFragment
  )> | null };

export type PortCallInnerArgumentFragment = (
  { __typename?: 'ActionArgument', utilCall?: (
    { __typename?: 'UtilCall' }
    & PortCallLeafFragment
  ) | null, valueList?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallLeafArgumentFragment
  )> | null, valueDict?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallLeafArgumentFragment
  )> | null }
  & PortCallLeafArgumentFragment
);

export type PortCallInnerFragment = { __typename?: 'UtilCall', operation: string, arguments?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallInnerArgumentFragment
  )> | null };

export type PortCallArgumentFragment = (
  { __typename?: 'ActionArgument', utilCall?: (
    { __typename?: 'UtilCall' }
    & PortCallInnerFragment
  ) | null, valueList?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallInnerArgumentFragment
  )> | null, valueDict?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallInnerArgumentFragment
  )> | null }
  & PortCallLeafArgumentFragment
);

export type PortCallFragment = { __typename?: 'UtilCall', operation: string, arguments?: Array<(
    { __typename?: 'ActionArgument' }
    & PortCallArgumentFragment
  )> | null };

export type ProbeFragment = { __typename?: 'Probe', id: string, agent: string, action: string, implementation: string, interface: string, reference?: string | null, kind: TaskEventKind, seq: number, isDone: boolean, returns?: any | null, error?: string | null, createdAt?: any | null };

export type ProbeEventFragment = { __typename?: 'ProbeEvent', probe: string, kind: TaskEventKind, seq: number, message?: string | null, progress?: number | null, returns?: any | null, createdAt: any };

export type ProbeStatsFragment = { __typename?: 'ProbeStats', totalLive: number, myInflight: number, maxInflight: number };

export type ResolutionFragment = { __typename?: 'Resolution', id: string, name: string, implementation: (
    { __typename?: 'Implementation' }
    & DetailImplementationFragment
  ), resolvedDependencies: Array<{ __typename?: 'ResolvedDependency', id: string, key: string, dependency: { __typename?: 'Dependency', id: string, key: string, description?: string | null }, implementation: { __typename?: 'Implementation', id: string, name: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string } }, downStreamResolution?: { __typename?: 'Resolution', id: string, name: string, resolvedDependencies: Array<{ __typename?: 'ResolvedDependency', id: string, key: string, implementation: { __typename?: 'Implementation', id: string, name: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string } }, dependency: { __typename?: 'Dependency', id: string, key: string, description?: string | null }, downStreamResolution?: { __typename?: 'Resolution', id: string, name: string, resolvedDependencies: Array<{ __typename?: 'ResolvedDependency', id: string, key: string, implementation: { __typename?: 'Implementation', id: string, name: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string } }, dependency: { __typename?: 'Dependency', id: string, key: string, description?: string | null }, downStreamResolution?: { __typename?: 'Resolution', id: string, name: string } | null }> } | null }> } | null }> };

export type ListResolutionFragment = { __typename?: 'Resolution', id: string, name: string, resolvedAt: any, creator: { __typename?: 'User', sub: string } };

export type SessionFragment = { __typename?: 'Session', id: string, startedAt: any, agent: { __typename?: 'Agent', id: string, name: string }, snapshots: Array<{ __typename?: 'Snapshot', id: string, value: any, timestamp: any }> };

export type ShortcutFragment = { __typename?: 'Shortcut', id: string, name: string, description?: string | null, interface?: string | null, bindNumber?: number | null, savedArgs: any, allowQuick: boolean, pinned: boolean, action: (
    { __typename?: 'Action' }
    & DetailActionFragment
  ), agent?: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, active: boolean } | null, args: Array<(
    { __typename?: 'ArgPort' }
    & ArgPortFragment
  )>, returns: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnPortFragment
  )>, bindings: Array<(
    { __typename?: 'ShortcutBinding' }
    & ShortcutBindingFragment
  )> };

export type ShortcutBindingFragment = { __typename?: 'ShortcutBinding', id: string, app?: string | null, client?: string | null, device?: string | null, createdAt: any, user?: { __typename?: 'User', id: string, sub: string } | null, boundBy: { __typename?: 'User', id: string, sub: string } };

export type ListShortcutFragment = { __typename?: 'Shortcut', id: string, name: string, description?: string | null, interface?: string | null, bindNumber?: number | null, savedArgs: any, allowQuick: boolean, pinned: boolean, action: { __typename?: 'Action', id: string, assignable: boolean, stateful: boolean, implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, kind: AgentKind, active: boolean } }>, logo?: (
      { __typename?: 'Blok' }
      & BlokLogoFragment
    ) | null }, agent?: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, active: boolean } | null, args: Array<(
    { __typename?: 'ArgPort' }
    & ArgPortFragment
  )>, returns: Array<(
    { __typename?: 'ReturnPort' }
    & ReturnPortFragment
  )> };

export type ShortcutPinFragment = { __typename?: 'Shortcut', id: string, pinned: boolean };

export type SpaceFragment = { __typename?: 'Space', id: string, name: string, reference?: string | null, placements: Array<(
    { __typename?: 'Placement' }
    & SpacePlacementFragment
  )> };

export type ListSpaceFragment = { __typename?: 'Space', id: string, name: string, reference?: string | null };

export type StateFragment = { __typename?: 'State', id: string, interface: string, updatedAt: any, agent: { __typename?: 'Agent', id: string }, definition: { __typename?: 'StateDefinition', hash: string, name: string, ports: Array<(
      { __typename?: 'ReturnPort' }
      & ReturnPortFragment
    )> } };

export type StateEventFragment = { __typename?: 'State', id: string, updatedAt: any };

export type PatchFragment = { __typename?: 'Patch', id: string, interface: string, timestamp: any, globalFutureRevision: number, ops: Array<{ __typename?: 'JSONPatch', op: JsonPatchOperation, path: string, value?: any | null }> };

export type StatePatchEventFragment = { __typename?: 'StatePatchEvent', stateId: string, agentId: string, globalRevision: number, sessionId?: string | null, timestamp?: any | null, interface: string, ops: Array<{ __typename?: 'JSONPatch', op: JsonPatchOperation, path: string, value?: any | null }> };

export type StateSnapshotEventFragment = { __typename?: 'StateSnapshotEvent', stateId: string, agentId: string, interface: string, value: any, globalRevision: number, sessionId?: string | null, timestamp?: any | null };

export type AgentSnapshotEventFragment = { __typename?: 'AgentSnapshotEvent', agentId: string, values: any, globalRevision: number, sessionId?: string | null, timestamp?: any | null };

export type ListStateFragment = { __typename?: 'State', id: string, interface: string, key?: string | null, appIdentifier?: string | null, updatedAt: any, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean }, definition: { __typename?: 'StateDefinition', name: string } };

export type ListPortUsageFragment = { __typename?: 'PortUsage', portKey: string, index: number, keyPath: string, modifiers: Array<string>, action: { __typename?: 'Action', id: string, name: string, description?: string | null } };

export type ListOutputStructureUsageFragment = (
  { __typename?: 'PortUsage' }
  & ListPortUsageFragment
);

export type ListInputStructureUsageFragment = (
  { __typename?: 'PortUsage' }
  & ListPortUsageFragment
);

export type ListInputInterfaceUsageFragment = (
  { __typename?: 'PortUsage' }
  & ListPortUsageFragment
);

export type ListOutputInterfaceUsageFragment = (
  { __typename?: 'PortUsage' }
  & ListPortUsageFragment
);

export type StructureFragment = { __typename?: 'Structure', identifier: string, key: string, label?: string | null, description?: string | null, id: string, package: { __typename?: 'StructurePackage', key: string }, service?: { __typename?: 'Service', id: string, name: string } | null, descriptors: Array<{ __typename?: 'StructureDescriptor', id: string, key: string, type: string, description?: string | null }>, signals: Array<(
    { __typename?: 'SignalDeclaration' }
    & SignalDeclarationFragment
  )>, outputUsages: Array<(
    { __typename?: 'PortUsage' }
    & ListOutputStructureUsageFragment
  )>, inputUsages: Array<(
    { __typename?: 'PortUsage' }
    & ListInputStructureUsageFragment
  )> };

export type ListStructureFragment = { __typename?: 'Structure', identifier: string, key: string, label?: string | null, description?: string | null, id: string, package: { __typename?: 'StructurePackage', key: string }, service?: { __typename?: 'Service', id: string, name: string } | null };

export type ListInterfaceFragment = { __typename?: 'Interface', identifier: string, key: string, id: string, package: { __typename?: 'StructurePackage', key: string } };

export type InterfaceFragment = { __typename?: 'Interface', identifier: string, key: string, id: string, package: { __typename?: 'StructurePackage', key: string }, outputUsages: Array<(
    { __typename?: 'PortUsage' }
    & ListOutputInterfaceUsageFragment
  )>, inputUsages: Array<(
    { __typename?: 'PortUsage' }
    & ListInputInterfaceUsageFragment
  )> };

export type StructurePackageFragment = { __typename?: 'StructurePackage', key: string, id: string, service?: { __typename?: 'Service', id: string, name: string } | null, structures: Array<(
    { __typename?: 'Structure' }
    & ListStructureFragment
  )>, interfaces: Array<(
    { __typename?: 'Interface' }
    & ListInterfaceFragment
  )> };

export type ListStructurePackageFragment = { __typename?: 'StructurePackage', key: string, id: string, service?: { __typename?: 'Service', id: string, name: string } | null, structures: Array<{ __typename?: 'Structure', id: string }>, interfaces: Array<{ __typename?: 'Interface', id: string }> };

export type PostmanTaskFragment = { __typename?: 'Task', id: string, policy: TaskPolicy, latestEventKind: TaskEventKind, latestProgress?: number | null, latestMessage?: string | null, latestReturns?: any | null, args: any, reference?: string | null, isDone: boolean, dependencyMethod?: string | null, dependency?: string | null, dependencies: any, createdAt: any, finishedAt?: any | null, events: Array<(
    { __typename?: 'TaskEvent' }
    & TaskEventFragment
  )>, action: (
    { __typename?: 'Action', hash: any, id: string, key: string, name: string, stateful: boolean }
    & PortsFragment
  ), agent?: { __typename?: 'Agent', id: string, kind: AgentKind, user: { __typename?: 'User', sub: string } } | null, implementation?: { __typename?: 'Implementation', id: string, interface: string, higherOrderFor?: { __typename?: 'Implementation', id: string, action: { __typename?: 'Action', id: string, key: string } } | null } | null };

export type LiveTaskFragment = { __typename?: 'Task', id: string, notBefore?: any | null, remindBeforeSeconds?: number | null, latestEventKind: TaskEventKind, latestProgress?: number | null, latestMessage?: string | null, latestReturns?: any | null, args: any, reference?: string | null, isDone: boolean, dependencyMethod?: string | null, dependency?: string | null, dependencies: any, createdAt: any, finishedAt?: any | null, events: Array<(
    { __typename?: 'TaskEvent' }
    & TaskEventFragment
  )>, action: { __typename?: 'Action', hash: any, id: string, name: string, stateful: boolean, args: Array<{ __typename?: 'ArgPort', key: string, kind: PortKind, identifier?: any | null }> }, agent?: { __typename?: 'Agent', id: string } | null, implementation?: { __typename?: 'Implementation', id: string, interface: string, higherOrderFor?: { __typename?: 'Implementation', id: string, action: { __typename?: 'Action', id: string, key: string } } | null } | null };

export type ChildTaskFragment = { __typename?: 'Task', id: string, reference?: string | null, latestEventKind: TaskEventKind, latestProgress?: number | null, latestMessage?: string | null, latestReturns?: any | null, args: any, isDone: boolean, createdAt: any, finishedAt?: any | null, parentStep?: number | null, callKey?: string | null, dependencyMethod?: string | null, dependency?: string | null, dependencies: any, events: Array<(
    { __typename?: 'TaskEvent' }
    & TaskEventFragment
  )>, action: { __typename?: 'Action', hash: any, id: string, name: string, stateful: boolean, args: Array<{ __typename?: 'ArgPort', key: string, kind: PortKind, identifier?: any | null }> }, agent?: { __typename?: 'Agent', id: string } | null, implementation?: { __typename?: 'Implementation', id: string, interface: string, higherOrderFor?: { __typename?: 'Implementation', id: string, action: { __typename?: 'Action', id: string, key: string } } | null } | null };

export type PastTaskFragment = { __typename?: 'Task', id: string, createdAt: any, implementation?: { __typename?: 'Implementation', id: string } | null, events: Array<{ __typename?: 'TaskEvent', id: string, kind: TaskEventKind, progress?: number | null, message?: string | null, returns?: any | null, createdAt: any }> };

export type MinimalTaskFragment = { __typename?: 'Task', id: string, reference?: string | null, latestEventKind: TaskEventKind, isDone: boolean, createdAt: any, action: { __typename?: 'Action', id: string, name: string }, implementation?: { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', name: string } } | null };

export type NoChildrenDetailTaskFragment = (
  { __typename?: 'Task', finishedAt?: any | null, parent?: { __typename?: 'Task', id: string } | null, implementation?: { __typename?: 'Implementation', agent: { __typename?: 'Agent', name: string, client: { __typename?: 'Client', clientId: string, device?: { __typename?: 'Device', deviceId: string } | null } } } | null }
  & PostmanTaskFragment
);

export type DetailTaskFragment = (
  { __typename?: 'Task', deadmanSeconds?: number | null, deadmanArmed: boolean, capture: boolean, notBefore?: any | null, finishedAt?: any | null, schedule?: { __typename?: 'Schedule', id: string, name: string } | null, trigger?: { __typename?: 'Trigger', id: string, name: string } | null, signal?: { __typename?: 'Signal', id: string, identifier: string, object: string, kind: SignalKind } | null, children: Array<(
    { __typename?: 'Task' }
    & ChildTaskFragment
  )>, parent?: { __typename?: 'Task', id: string } | null, root?: { __typename?: 'Task', id: string } | null, caller?: { __typename?: 'Caller', id: string, user: { __typename?: 'User', sub: string }, client: { __typename?: 'Client', clientId: string } } | null, space?: { __typename?: 'Space', id: string, name: string } | null, resolution?: { __typename?: 'Resolution', id: string, name: string } | null, heldLocks: Array<{ __typename?: 'Lock', id: string, key: string }>, implementation?: { __typename?: 'Implementation', execution: Execution, effects: Effects, agent: { __typename?: 'Agent', id: string, name: string, client: { __typename?: 'Client', clientId: string, device?: { __typename?: 'Device', deviceId: string } | null }, placements: Array<(
        { __typename?: 'Placement' }
        & AgentPlacementFragment
      )> }, dependencies: Array<{ __typename?: 'Dependency', id: string, key: string, appFilter?: string | null, versionFilter?: string | null, autoResolvable: boolean, actionDependencies: Array<{ __typename?: 'ActionDependency', key: string }> }> } | null, resolvedDependencies: Array<{ __typename?: 'ResolvedAgentDependency', key: string, values?: string | null, mappedAgents: Array<{ __typename?: 'AgentMapping', agent: { __typename?: 'Agent', id: string, name: string, placements: Array<(
          { __typename?: 'Placement' }
          & AgentPlacementFragment
        )> }, mappedImplementations: Array<{ __typename?: 'ImplementationMapping', key: string, implementation: { __typename?: 'Implementation', id: string }, resolvedDependencies: Array<(
          { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', mappedImplementations: Array<{ __typename?: 'ImplementationMapping', key: string, resolvedDependencies: Array<(
                { __typename?: 'ResolvedAgentDependency', mappedAgents: Array<{ __typename?: 'AgentMapping', mappedImplementations: Array<{ __typename?: 'ImplementationMapping', key: string, resolvedDependencies: Array<(
                      { __typename?: 'ResolvedAgentDependency' }
                      & FrozenBindingFragment
                    )> }> }> }
                & FrozenBindingFragment
              )> }> }> }
          & FrozenBindingFragment
        )> }> }> }> }
  & PostmanTaskFragment
);

export type TaskEventFragment = { __typename?: 'TaskEvent', id: string, taskSeq?: number | null, kind: TaskEventKind, level: LogLevel, returns?: any | null, progress?: number | null, reference?: string | null, createdAt: any, message?: string | null, step?: number | null, agentTs?: any | null, effect?: string | null, key?: string | null, value?: any | null, task: { __typename?: 'Task', id: string, reference?: string | null }, delegatedTo?: { __typename?: 'Task', id: string, action: { __typename?: 'Action', name: string }, implementation?: { __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', name: string } } | null } | null };

export type TaskChangeFragment = { __typename?: 'TaskChange', id: string, reference?: string | null, isDone: boolean, latestEventKind: TaskEventKind, latestInstructKind: TaskInstructKind, action: string, implementation?: string | null, agent?: string | null, root?: string | null, parent?: string | null, createdAt: any, updatedAt: any, finishedAt?: any | null };

export type TaskEventChangeFragment = { __typename?: 'TaskEventChange', id: string, task: string, taskSeq?: number | null, kind: TaskEventKind, message?: string | null, progress?: number | null, returns?: any | null, value?: any | null, createdAt: any };

export type TaskChangeEventFragment = { __typename?: 'TaskChangeEvent', create?: (
    { __typename?: 'TaskChange' }
    & TaskChangeFragment
  ) | null, event?: (
    { __typename?: 'TaskEventChange' }
    & TaskEventChangeFragment
  ) | null };

export type ChildTaskEventFragment = { __typename?: 'ChildTaskEvent', create?: (
    { __typename?: 'TaskChange' }
    & TaskChangeFragment
  ) | null, update?: (
    { __typename?: 'TaskChange' }
    & TaskChangeFragment
  ) | null };

export type ListTaskFragment = { __typename?: 'Task', id: string, reference?: string | null, latestEventKind: TaskEventKind, isDone: boolean, finishedAt?: any | null, createdAt: any, latestProgress?: number | null, latestMessage?: string | null, latestReturns?: any | null, action: { __typename?: 'Action', id: string, name: string, logo?: (
      { __typename?: 'Blok' }
      & BlokLogoFragment
    ) | null, returns: Array<{ __typename?: 'ReturnPort', key: string, identifier?: any | null, kind: PortKind }> }, implementation?: { __typename?: 'Implementation', id: string, interface: string } | null, agent?: { __typename?: 'Agent', id: string, name: string } | null, events: Array<{ __typename?: 'TaskEvent', id: string, kind: TaskEventKind, progress?: number | null, message?: string | null, createdAt: any }> };

export type HoverTaskFragment = { __typename?: 'Task', id: string, reference?: string | null, latestEventKind: TaskEventKind, isDone: boolean, createdAt: any, finishedAt?: any | null, action: { __typename?: 'Action', id: string, name: string }, implementation?: { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string } } | null, events: Array<{ __typename?: 'TaskEvent', id: string, kind: TaskEventKind, progress?: number | null, message?: string | null, createdAt: any }> };

export type InboxTaskFragment = { __typename?: 'Task', id: string, createdAt: any, notBefore?: any | null, remindedAt?: any | null, finishedAt?: any | null, isDone: boolean, latestEventKind: TaskEventKind, latestMessage?: string | null, latestProgress?: number | null, args: any, action: { __typename?: 'Action', id: string, key: string, name: string, logo?: (
      { __typename?: 'Blok' }
      & BlokLogoFragment
    ) | null, returns: Array<{ __typename?: 'ReturnPort', key: string, kind: PortKind, label?: string | null, identifier?: any | null }> }, implementation?: { __typename?: 'Implementation', id: string, interface: string } | null, agent?: { __typename?: 'Agent', id: string } | null, caller?: { __typename?: 'Caller', id: string, user: { __typename?: 'User', id: string, sub: string } } | null };

export type TestCaseFragment = { __typename?: 'TestCase', id: string, name: string, description: string, results: Array<(
    { __typename?: 'TestResult' }
    & ListTestResultFragment
  )>, tester: { __typename?: 'Action', hash: any } };

export type ListTestCaseFragment = (
  { __typename?: 'TestCase' }
  & TestCaseFragment
);

export type TestResultFragment = { __typename?: 'TestResult', id: string, passed: boolean, implementation: { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', name: string } }, tester: { __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', name: string } }, case: { __typename?: 'TestCase', id: string } };

export type ListTestResultFragment = (
  { __typename?: 'TestResult' }
  & TestResultFragment
);

export type ToolboxFragment = { __typename?: 'Toolbox', id: string, name: string, description: string };

export type ListToolboxFragment = { __typename?: 'Toolbox', id: string, name: string, description: string };

export type CatalogPropFragment = { __typename?: 'CatalogProp', key: string, required: boolean, description?: string | null, since: number, port?: { __typename?: 'CatalogPort', kind?: PortKind | null, tree: any } | null };

export type CatalogArgumentFragment = { __typename?: 'CatalogArgument', key: string, required: boolean, description?: string | null, port?: { __typename?: 'CatalogPort', kind?: PortKind | null, tree: any } | null };

export type CatalogComponentFragment = { __typename?: 'CatalogComponent', name: string, description?: string | null, acceptsChildren: boolean, context: ComponentContext, childrenContext?: ComponentContext | null, downstreamOf: Array<string>, notDownstreamOf: Array<string>, props: Array<(
    { __typename?: 'CatalogProp' }
    & CatalogPropFragment
  )> };

export type CatalogOperationFragment = { __typename?: 'CatalogOperation', name: string, description?: string | null, returns?: { __typename?: 'CatalogPort', kind?: PortKind | null, tree: any } | null, arguments: Array<(
    { __typename?: 'CatalogArgument' }
    & CatalogArgumentFragment
  )> };

export type ModuleFragment = { __typename?: 'Module', id: string, name: string, description?: string | null, isRegistered: boolean, catalogs: Array<string>, components: Array<(
    { __typename?: 'CatalogComponent' }
    & CatalogComponentFragment
  )>, operations: Array<(
    { __typename?: 'CatalogOperation' }
    & CatalogOperationFragment
  )> };

export type ListModuleFragment = { __typename?: 'Module', id: string, name: string, isRegistered: boolean };

export type CleanupActionsMutationVariables = Exact<{
  actionIds?: InputMaybe<Array<Scalars['ID']['input']>>;
}>;


export type CleanupActionsMutation = { __typename?: 'Mutation', cleanupActions: number };

export type PinAgentMutationVariables = Exact<{
  input: PinInput;
}>;


export type PinAgentMutation = { __typename?: 'Mutation', pinAgent: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type DeleteAgentMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteAgentMutation = { __typename?: 'Mutation', deleteAgent: string };

export type EnsureAgentMutationVariables = Exact<{
  input: AgentInput;
}>;


export type EnsureAgentMutation = { __typename?: 'Mutation', ensureAgent: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type ImplementAgentMutationVariables = Exact<{
  input: ImplementAgentInput;
}>;


export type ImplementAgentMutation = { __typename?: 'Mutation', implementAgent: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type UpdateAgentMutationVariables = Exact<{
  input: UpdateAgentInput;
}>;


export type UpdateAgentMutation = { __typename?: 'Mutation', updateAgent: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type BounceMutationVariables = Exact<{
  input: BounceInput;
}>;


export type BounceMutation = { __typename?: 'Mutation', bounce: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type KickMutationVariables = Exact<{
  input: KickInput;
}>;


export type KickMutation = { __typename?: 'Mutation', kick: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type BlockMutationVariables = Exact<{
  input: BlockInput;
}>;


export type BlockMutation = { __typename?: 'Mutation', block: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type UnblockMutationVariables = Exact<{
  input: UnblockInput;
}>;


export type UnblockMutation = { __typename?: 'Mutation', unblock: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type CancelAgentTasksMutationVariables = Exact<{
  input: AgentTasksInput;
}>;


export type CancelAgentTasksMutation = { __typename?: 'Mutation', cancelAgentTasks: Array<{ __typename?: 'Task', id: string }> };

export type InterruptAgentTasksMutationVariables = Exact<{
  input: AgentTasksInput;
}>;


export type InterruptAgentTasksMutation = { __typename?: 'Mutation', interruptAgentTasks: Array<{ __typename?: 'Task', id: string }> };

export type AllowActionMutationVariables = Exact<{
  input: AllowActionInput;
}>;


export type AllowActionMutation = { __typename?: 'Mutation', allowAction: (
    { __typename?: 'ActionAllowance' }
    & ActionAllowanceFragment
  ) };

export type RevokeAllowanceMutationVariables = Exact<{
  input: RevokeAllowanceInput;
}>;


export type RevokeAllowanceMutation = { __typename?: 'Mutation', revokeAllowance: string };

export type RequestAssetUploadMutationVariables = Exact<{
  input: RequestAssetUploadInput;
}>;


export type RequestAssetUploadMutation = { __typename?: 'Mutation', requestAssetUpload: (
    { __typename?: 'AssetUploadGrant' }
    & AssetUploadGrantFragment
  ) };

export type CreateAssetMutationVariables = Exact<{
  input: CreateAssetInput;
}>;


export type CreateAssetMutation = { __typename?: 'Mutation', createAsset: (
    { __typename?: 'Asset' }
    & StoredAssetFragment
  ) };

export type AssignMutationVariables = Exact<{
  input: AssignInput;
}>;


export type AssignMutation = { __typename?: 'Mutation', assign: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type CancelMutationVariables = Exact<{
  input: CancelInput;
}>;


export type CancelMutation = { __typename?: 'Mutation', cancel: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type InterruptMutationVariables = Exact<{
  input: InterruptInput;
}>;


export type InterruptMutation = { __typename?: 'Mutation', interrupt: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type PauseMutationVariables = Exact<{
  input: PauseInput;
}>;


export type PauseMutation = { __typename?: 'Mutation', pause: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type ResumeMutationVariables = Exact<{
  input: ResumeInput;
}>;


export type ResumeMutation = { __typename?: 'Mutation', resume: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type DecideMutationVariables = Exact<{
  input: DecideInput;
}>;


export type DecideMutation = { __typename?: 'Mutation', decide: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type CreateScheduleMutationVariables = Exact<{
  input: CreateScheduleInput;
}>;


export type CreateScheduleMutation = { __typename?: 'Mutation', createSchedule: (
    { __typename?: 'Schedule' }
    & DetailScheduleFragment
  ) };

export type UpdateScheduleMutationVariables = Exact<{
  input: UpdateScheduleInput;
}>;


export type UpdateScheduleMutation = { __typename?: 'Mutation', updateSchedule: (
    { __typename?: 'Schedule' }
    & DetailScheduleFragment
  ) };

export type DeleteScheduleMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteScheduleMutation = { __typename?: 'Mutation', deleteSchedule: string };

export type TriggerScheduleMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TriggerScheduleMutation = { __typename?: 'Mutation', triggerSchedule: (
    { __typename?: 'Task' }
    & ListTaskFragment
  ) };

export type CreateTriggerMutationVariables = Exact<{
  input: CreateTriggerInput;
}>;


export type CreateTriggerMutation = { __typename?: 'Mutation', createTrigger: (
    { __typename?: 'Trigger' }
    & DetailTriggerFragment
  ) };

export type UpdateTriggerMutationVariables = Exact<{
  input: UpdateTriggerInput;
}>;


export type UpdateTriggerMutation = { __typename?: 'Mutation', updateTrigger: (
    { __typename?: 'Trigger' }
    & DetailTriggerFragment
  ) };

export type DeleteTriggerMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteTriggerMutation = { __typename?: 'Mutation', deleteTrigger: string };

export type FireTriggerMutationVariables = Exact<{
  input: FireTriggerInput;
}>;


export type FireTriggerMutation = { __typename?: 'Mutation', fireTrigger: (
    { __typename?: 'Firing' }
    & ListFiringFragment
  ) };

export type ImportWiregramMutationVariables = Exact<{
  input: WiregramInput;
}>;


export type ImportWiregramMutation = { __typename?: 'Mutation', importWiregram: (
    { __typename?: 'Wiregram' }
    & DetailWiregramFragment
  ) };

export type ExportWiregramMutationVariables = Exact<{
  input: ExportWiregramInput;
}>;


export type ExportWiregramMutation = { __typename?: 'Mutation', exportWiregram: any };

export type DeleteWiregramMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteWiregramMutation = { __typename?: 'Mutation', deleteWiregram: string };

export type CreateBlokMutationVariables = Exact<{
  input: CreateBlokInput;
}>;


export type CreateBlokMutation = { __typename?: 'Mutation', createBlok: (
    { __typename?: 'Blok' }
    & BlokFragment
  ) };

export type MaterializeBlokMutationVariables = Exact<{
  input: MaterializeBlokInput;
}>;


export type MaterializeBlokMutation = { __typename?: 'Mutation', materializeBlok: (
    { __typename?: 'MaterializedBlok' }
    & MaterializedBlokFragment
  ) };

export type UpdateBlokMutationVariables = Exact<{
  input: UpdateBlokInput;
}>;


export type UpdateBlokMutation = { __typename?: 'Mutation', updateBlok: (
    { __typename?: 'Blok' }
    & BlokFragment
  ) };

export type CreateEditorBlokMutationVariables = Exact<{
  input: CreateBlokInput;
}>;


export type CreateEditorBlokMutation = { __typename?: 'Mutation', createBlok: (
    { __typename?: 'Blok' }
    & BlokEditorFragment
  ) };

export type UpdateEditorBlokMutationVariables = Exact<{
  input: UpdateBlokInput;
}>;


export type UpdateEditorBlokMutation = { __typename?: 'Mutation', updateBlok: (
    { __typename?: 'Blok' }
    & BlokEditorFragment
  ) };

export type EditBlokMutationVariables = Exact<{
  input: EditBlokInput;
}>;


export type EditBlokMutation = { __typename?: 'Mutation', editBlok: { __typename?: 'BlokEdit', applied: boolean, forked: boolean, blok: (
      { __typename?: 'Blok' }
      & BlokEditorFragment
    ), revision?: (
      { __typename?: 'BlokRevision' }
      & BlokRevisionListItemFragment
    ) | null, diagnostics: Array<(
      { __typename?: 'Diagnostic' }
      & BlokDiagnosticFragment
    )> } };

export type CheckBlokMutationVariables = Exact<{
  input: EditBlokInput;
}>;


export type CheckBlokMutation = { __typename?: 'Mutation', editBlok: { __typename?: 'BlokEdit', applied: boolean, diagnostics: Array<(
      { __typename?: 'Diagnostic' }
      & BlokDiagnosticFragment
    )>, resolvedLocals: Array<(
      { __typename?: 'ResolvedBlokLocal' }
      & ResolvedBlokLocalFragment
    )> } };

export type RevertBlokMutationVariables = Exact<{
  input: RevertBlokInput;
}>;


export type RevertBlokMutation = { __typename?: 'Mutation', revertBlok: (
    { __typename?: 'BlokRevision' }
    & BlokRevisionListItemFragment
  ) };

export type PinMaterializedBlokRevisionMutationVariables = Exact<{
  input: PinMaterializedBlokRevisionInput;
}>;


export type PinMaterializedBlokRevisionMutation = { __typename?: 'Mutation', pinMaterializedBlokRevision: (
    { __typename?: 'MaterializedBlok' }
    & MaterializedBlokFragment
  ) };

export type PinMaterializedBlokMutationVariables = Exact<{
  input: PinInput;
}>;


export type PinMaterializedBlokMutation = { __typename?: 'Mutation', pinMaterializedBlok: { __typename?: 'MaterializedBlok', id: string, pinned: boolean } };

export type PinBlokMutationVariables = Exact<{
  input: PinInput;
}>;


export type PinBlokMutation = { __typename?: 'Mutation', pinBlok: { __typename?: 'Blok', id: string, pinned: boolean } };

export type ForkBlokMutationVariables = Exact<{
  input: ForkBlokInput;
}>;


export type ForkBlokMutation = { __typename?: 'Mutation', forkBlok: (
    { __typename?: 'Blok' }
    & BlokFragment
  ) };

export type DeleteBlokMutationVariables = Exact<{
  input: DeleteBlokInput;
}>;


export type DeleteBlokMutation = { __typename?: 'Mutation', deleteBlok: boolean };

export type UpdateMaterializedBlokMutationVariables = Exact<{
  input: UpdateMaterializedBlokInput;
}>;


export type UpdateMaterializedBlokMutation = { __typename?: 'Mutation', updateMaterializedBlok: (
    { __typename?: 'MaterializedBlok' }
    & MaterializedBlokFragment
  ) };

export type DeleteMaterializedBlokMutationVariables = Exact<{
  input: DeleteMaterializedBlokInput;
}>;


export type DeleteMaterializedBlokMutation = { __typename?: 'Mutation', deleteMaterializedBlok: boolean };

export type RemixBlokMutationVariables = Exact<{
  input: RemixBlokInput;
}>;


export type RemixBlokMutation = { __typename?: 'Mutation', remixBlok: { __typename?: 'MaterializedBlok', id: string, name?: string | null } };

export type RequestMediaUploadMutationVariables = Exact<{
  input: RequestMediaUploadInput;
}>;


export type RequestMediaUploadMutation = { __typename?: 'Mutation', requestMediaUpload: (
    { __typename?: 'MediaUploadGrant' }
    & MediaUploadGrantFragment
  ) };

export type FinishMediaUploadMutationVariables = Exact<{
  input: FinishMediaUploadInput;
}>;


export type FinishMediaUploadMutation = { __typename?: 'Mutation', finishMediaUpload: (
    { __typename?: 'MediaStore' }
    & MediaStoreFragment
  ) };

export type RequestMediaAccessMutationVariables = Exact<{
  input: RequestMediaAccessInput;
}>;


export type RequestMediaAccessMutation = { __typename?: 'Mutation', requestMediaAccess: (
    { __typename?: 'MediaAccessGrant' }
    & MediaAccessGrantFragment
  ) };

export type EnsureHumanAgentMutationVariables = Exact<{ [key: string]: never; }>;


export type EnsureHumanAgentMutation = { __typename?: 'Mutation', ensureHumanAgent: (
    { __typename?: 'Agent' }
    & ListAgentFragment
  ) };

export type DoItMyselfMutationVariables = Exact<{
  input: DoItMyselfInput;
}>;


export type DoItMyselfMutation = { __typename?: 'Mutation', doItMyself: (
    { __typename?: 'Agent' }
    & ListAgentFragment
  ) };

export type ForgetByHandMutationVariables = Exact<{
  input: ForgetByHandInput;
}>;


export type ForgetByHandMutation = { __typename?: 'Mutation', forgetByHand: (
    { __typename?: 'Agent' }
    & ListAgentFragment
  ) };

export type StartHumanTaskMutationVariables = Exact<{
  input: HumanTaskInput;
}>;


export type StartHumanTaskMutation = { __typename?: 'Mutation', startHumanTask: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type CompleteHumanTaskMutationVariables = Exact<{
  input: CompleteHumanTaskInput;
}>;


export type CompleteHumanTaskMutation = { __typename?: 'Mutation', completeHumanTask: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type DeclineHumanTaskMutationVariables = Exact<{
  input: DeclineHumanTaskInput;
}>;


export type DeclineHumanTaskMutation = { __typename?: 'Mutation', declineHumanTask: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type HumanTaskTokenMutationVariables = Exact<{
  input: HumanTaskInput;
}>;


export type HumanTaskTokenMutation = { __typename?: 'Mutation', humanTaskToken?: string | null };

export type StartProbeMutationVariables = Exact<{
  input: ProbeInput;
}>;


export type StartProbeMutation = { __typename?: 'Mutation', probe: (
    { __typename?: 'Probe' }
    & ProbeFragment
  ) };

export type CancelProbeMutationVariables = Exact<{
  input: CancelProbeInput;
}>;


export type CancelProbeMutation = { __typename?: 'Mutation', cancelProbe: (
    { __typename?: 'Probe' }
    & ProbeFragment
  ) };

export type PauseProbeMutationVariables = Exact<{
  input: PauseProbeInput;
}>;


export type PauseProbeMutation = { __typename?: 'Mutation', pauseProbe: (
    { __typename?: 'Probe' }
    & ProbeFragment
  ) };

export type ResumeProbeMutationVariables = Exact<{
  input: ResumeProbeInput;
}>;


export type ResumeProbeMutation = { __typename?: 'Mutation', resumeProbe: (
    { __typename?: 'Probe' }
    & ProbeFragment
  ) };

export type AutoResolveMutationVariables = Exact<{
  input: AutoResolveInput;
}>;


export type AutoResolveMutation = { __typename?: 'Mutation', autoResolve: (
    { __typename?: 'Resolution' }
    & ResolutionFragment
  ) };

export type ShareWorkflowMutationVariables = Exact<{
  input: ShareWorkflowInput;
}>;


export type ShareWorkflowMutation = { __typename?: 'Mutation', shareWorkflow: { __typename?: 'WorkflowShare', collaboration: string, dryRun: boolean, covered: number, unknown: Array<string>, added: Array<{ __typename?: 'SharedObject', identifier?: string | null, object: string }>, skipped: Array<{ __typename?: 'SkippedObject', identifier?: string | null, object: string, wholeIdentifier?: string | null, whole: string }> } };

export type CreateShortcutMutationVariables = Exact<{
  input: CreateShortcutInput;
}>;


export type CreateShortcutMutation = { __typename?: 'Mutation', createShortcut: (
    { __typename?: 'Shortcut' }
    & ShortcutFragment
  ) };

export type DeleteShortcutMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteShortcutMutation = { __typename?: 'Mutation', deleteShortcut: string };

export type BindShortcutMutationVariables = Exact<{
  input: BindShortcutInput;
}>;


export type BindShortcutMutation = { __typename?: 'Mutation', bindShortcut: (
    { __typename?: 'Shortcut' }
    & ShortcutFragment
  ) };

export type UnbindShortcutMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type UnbindShortcutMutation = { __typename?: 'Mutation', unbindShortcut: string };

export type SavePlacementMutationVariables = Exact<{
  input: SavePlacementInput;
}>;


export type SavePlacementMutation = { __typename?: 'Mutation', savePlacement: (
    { __typename?: 'Placement' }
    & SpacePlacementFragment
  ) };

export type ResetPlacementMutationVariables = Exact<{
  input: ResetPlacementInput;
}>;


export type ResetPlacementMutation = { __typename?: 'Mutation', resetPlacement?: string | null };

export type DeleteImplementationMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteImplementationMutation = { __typename?: 'Mutation', deleteImplementation: string };

export type CreateHigherOrderImplementationMutationVariables = Exact<{
  input: CreateHigherOrderImplementationInput;
}>;


export type CreateHigherOrderImplementationMutation = { __typename?: 'Mutation', createHigherOrderImplementation: (
    { __typename?: 'Implementation' }
    & ListImplementationFragment
  ) };

export type RegisterModuleMutationVariables = Exact<{
  input: RegisterModuleInput;
}>;


export type RegisterModuleMutation = { __typename?: 'Mutation', registerModule: (
    { __typename?: 'Module' }
    & ModuleFragment
  ) };

export type ConstantActionQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ConstantActionQuery = { __typename?: 'Query', action: (
    { __typename?: 'Action' }
    & GraphNodeActionFragment
  ) };

export type ActionIdByHashQueryVariables = Exact<{
  hash: Scalars['ActionHash']['input'];
}>;


export type ActionIdByHashQuery = { __typename?: 'Query', action: { __typename?: 'Action', id: string, stateful: boolean, implementations: Array<{ __typename?: 'Implementation', id: string, agent: { __typename?: 'Agent', id: string, kind: AgentKind, active: boolean } }> } };

export type ActionStatefulByHashQueryVariables = Exact<{
  hash: Scalars['ActionHash']['input'];
}>;


export type ActionStatefulByHashQuery = { __typename?: 'Query', action: { __typename?: 'Action', id: string, name: string, hash: any, stateful: boolean } };

export type AllActionsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<ActionFilter>;
  ordering?: InputMaybe<Array<ActionOrder>>;
}>;


export type AllActionsQuery = { __typename?: 'Query', actions: Array<(
    { __typename?: 'Action' }
    & ListActionFragment
  )> };

export type ReplyerActionsQueryVariables = Exact<{
  filters?: InputMaybe<ActionFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ReplyerActionsQuery = { __typename?: 'Query', actions: Array<(
    { __typename?: 'Action', latestTask?: { __typename?: 'Task', id: string, args: any } | null, implementations: Array<(
      { __typename?: 'Implementation' }
      & ReplyerImplementationFragment
    )> }
    & ListActionFragment
  )> };

export type BrowseActionsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<ActionFilter>;
  ordering?: InputMaybe<Array<ActionOrder>>;
}>;


export type BrowseActionsQuery = { __typename?: 'Query', actions: Array<(
    { __typename?: 'Action' }
    & BrowseActionFragment
  )> };

export type ActionOverviewQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ActionOverviewQuery = { __typename?: 'Query', action: (
    { __typename?: 'Action' }
    & ActionOverviewFragment
  ) };

export type ActionHashQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ActionHashQuery = { __typename?: 'Query', action: { __typename?: 'Action', id: string, hash: any } };

export type AllPrimaryActionsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<ActionFilter>;
  ordering?: InputMaybe<Array<ActionOrder>>;
}>;


export type AllPrimaryActionsQuery = { __typename?: 'Query', actions: Array<(
    { __typename?: 'Action' }
    & PrimaryActionFragment
  )> };

export type DetailActionQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DetailActionQuery = { __typename?: 'Query', action: (
    { __typename?: 'Action' }
    & DetailActionFragment
  ) };

export type HoverActionQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type HoverActionQuery = { __typename?: 'Query', action: (
    { __typename?: 'Action' }
    & HoverActionFragment
  ) };

export type SimilarActionsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  limit: Scalars['Int']['input'];
}>;


export type SimilarActionsQuery = { __typename?: 'Query', similarActions: Array<(
    { __typename?: 'Action' }
    & ListActionFragment
  )> };

export type ActionSignatureByHashQueryVariables = Exact<{
  hash: Scalars['ActionHash']['input'];
}>;


export type ActionSignatureByHashQuery = { __typename?: 'Query', action: (
    { __typename?: 'Action', id: string, name: string, description?: string | null, hash: any, kind: ActionKind, key: string, version: string, app: { __typename?: 'App', identifier: string } }
    & PortsFragment
  ) };

export type RunTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type RunTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & RunTaskFragment
  ) };

export type ActionBloksQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ActionBloksQuery = { __typename?: 'Query', action: { __typename?: 'Action', id: string, bloks: Array<(
      { __typename?: 'ActionBlok' }
      & ActionBlokFragment
    )>, assignBloks: Array<(
      { __typename?: 'ActionBlok' }
      & ActionBlokFragment
    )> } };

export type AgentsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<AgentFilter>;
  ordering?: InputMaybe<Array<AgentOrder>>;
}>;


export type AgentsQuery = { __typename?: 'Query', agents: Array<(
    { __typename?: 'Agent' }
    & ListAgentFragment
  )> };

export type AgentCountsQueryVariables = Exact<{
  filters?: InputMaybe<AgentFilter>;
  online?: InputMaybe<AgentFilter>;
}>;


export type AgentCountsQuery = { __typename?: 'Query', total: { __typename?: 'AgentStats', count: number }, online: { __typename?: 'AgentStats', count: number } };

export type AgentQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type AgentQuery = { __typename?: 'Query', agent: (
    { __typename?: 'Agent' }
    & AgentFragment
  ) };

export type AgentsForProtocolQueryVariables = Exact<{
  ids: Array<Scalars['ID']['input']>;
}>;


export type AgentsForProtocolQuery = { __typename?: 'Query', agents: Array<(
    { __typename?: 'Agent' }
    & ProtocolAgentFragment
  )> };

export type AgentForProtocolQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type AgentForProtocolQuery = { __typename?: 'Query', agent: (
    { __typename?: 'Agent' }
    & ProtocolAgentFragment
  ) };

export type AgentOptionsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
  dependency?: InputMaybe<Scalars['ID']['input']>;
  requires?: InputMaybe<Array<RequiresInput>>;
}>;


export type AgentOptionsQuery = { __typename?: 'Query', options: Array<{ __typename?: 'Agent', value: string, label: string }> };

export type AgentForDependencyQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
  dependency?: InputMaybe<Scalars['ID']['input']>;
  blokDependency?: InputMaybe<Scalars['ID']['input']>;
}>;


export type AgentForDependencyQuery = { __typename?: 'Query', agents: Array<(
    { __typename?: 'Agent' }
    & ListAgentFragment
  )> };

export type HoverAgentQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type HoverAgentQuery = { __typename?: 'Query', agent: (
    { __typename?: 'Agent' }
    & HoverAgentFragment
  ) };

export type ProfileFeedAgentsQueryVariables = Exact<{
  filters?: InputMaybe<AgentFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ProfileFeedAgentsQuery = { __typename?: 'Query', agents: Array<(
    { __typename?: 'Agent', installedAt: any }
    & ListAgentFragment
  )> };

export type AgentOpenTasksQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
}>;


export type AgentOpenTasksQuery = { __typename?: 'Query', taskStats: { __typename?: 'TaskStats', count: number } };

export type ActionAllowanceFragment = { __typename?: 'ActionAllowance', id: string, key: string, askerKey?: string | null, createdAt: any, app: { __typename?: 'App', id: string, identifier: string }, action?: { __typename?: 'Action', id: string, name: string } | null, asker?: { __typename?: 'Action', id: string, name: string } | null };

export type MyAllowancesQueryVariables = Exact<{
  action?: InputMaybe<Scalars['ID']['input']>;
}>;


export type MyAllowancesQuery = { __typename?: 'Query', myAllowances: Array<(
    { __typename?: 'ActionAllowance' }
    & ActionAllowanceFragment
  )> };

export type AgentAssetsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type AgentAssetsQuery = { __typename?: 'Query', agent: { __typename?: 'Agent', id: string, assets: Array<(
      { __typename?: 'AgentAsset' }
      & AgentAssetFragment
    )> } };

export type AssetPolicyQueryVariables = Exact<{ [key: string]: never; }>;


export type AssetPolicyQuery = { __typename?: 'Query', assetPolicy: { __typename?: 'AssetPolicy', model: (
      { __typename?: 'ModelPolicy' }
      & ModelPolicyFragment
    ), image: { __typename?: 'ImagePolicy', maxSize: number, maxSide: number, formats: Array<string> } } };

export type BloksForModelsQueryVariables = Exact<{
  refs: Array<Scalars['String']['input']>;
}>;


export type BloksForModelsQuery = { __typename?: 'Query', bloksForModels: Array<(
    { __typename?: 'Blok', forModel?: string | null }
    & ModelBlokFragment
  )> };

export type AssetAccessQueryVariables = Exact<{
  ref: Scalars['String']['input'];
}>;


export type AssetAccessQuery = { __typename?: 'Query', asset?: { __typename?: 'Asset', id: string, file: { __typename?: 'KulisseStore', id: string, accessGrant: (
        { __typename?: 'KulisseAccessGrant' }
        & KulisseAccessGrantFragment
      ) } | { __typename?: 'MediaStore', id: string, accessGrant: (
        { __typename?: 'MediaAccessGrant' }
        & MediaAccessGrantFragment
      ) } } | null };

export type ListSchedulesQueryVariables = Exact<{
  filters?: InputMaybe<ScheduleFilter>;
  ordering?: InputMaybe<Array<ScheduleOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListSchedulesQuery = { __typename?: 'Query', schedules: Array<(
    { __typename?: 'Schedule' }
    & ListScheduleFragment
  )> };

export type ScheduleQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ScheduleQuery = { __typename?: 'Query', schedule: (
    { __typename?: 'Schedule' }
    & DetailScheduleFragment
  ) };

export type ScheduleEnabledQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ScheduleEnabledQuery = { __typename?: 'Query', schedule: { __typename?: 'Schedule', id: string, enabled: boolean } };

export type TriggerEnabledQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TriggerEnabledQuery = { __typename?: 'Query', trigger: { __typename?: 'Trigger', id: string, enabled: boolean } };

export type ListTriggersQueryVariables = Exact<{
  filters?: InputMaybe<TriggerFilter>;
  ordering?: InputMaybe<Array<TriggerOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListTriggersQuery = { __typename?: 'Query', triggers: Array<(
    { __typename?: 'Trigger' }
    & ListTriggerFragment
  )> };

export type TriggerQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TriggerQuery = { __typename?: 'Query', trigger: (
    { __typename?: 'Trigger' }
    & DetailTriggerFragment
  ) };

export type ListSignalsQueryVariables = Exact<{
  filters?: InputMaybe<SignalFilter>;
  ordering?: InputMaybe<Array<SignalOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListSignalsQuery = { __typename?: 'Query', signals: Array<(
    { __typename?: 'Signal' }
    & ListSignalFragment
  )> };

export type SignalQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type SignalQuery = { __typename?: 'Query', signal: (
    { __typename?: 'Signal' }
    & DetailSignalFragment
  ) };

export type ListFiringsQueryVariables = Exact<{
  filters?: InputMaybe<FiringFilter>;
  ordering?: InputMaybe<Array<FiringOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListFiringsQuery = { __typename?: 'Query', firings: Array<(
    { __typename?: 'Firing' }
    & ListFiringFragment
  )> };

export type ListWiregramsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListWiregramsQuery = { __typename?: 'Query', wiregrams: Array<(
    { __typename?: 'Wiregram' }
    & ListWiregramFragment
  )> };

export type WiregramQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type WiregramQuery = { __typename?: 'Query', wiregram: (
    { __typename?: 'Wiregram' }
    & DetailWiregramFragment
  ) };

export type FiringQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type FiringQuery = { __typename?: 'Query', firing: (
    { __typename?: 'Firing' }
    & DetailFiringFragment
  ) };

export type ListServicesQueryVariables = Exact<{ [key: string]: never; }>;


export type ListServicesQuery = { __typename?: 'Query', services: Array<(
    { __typename?: 'Service' }
    & ListServiceFragment
  )> };

export type ServiceQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ServiceQuery = { __typename?: 'Query', service: (
    { __typename?: 'Service' }
    & DetailServiceFragment
  ) };

export type TriggerMatchingSignalsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TriggerMatchingSignalsQuery = { __typename?: 'Query', trigger: { __typename?: 'Trigger', id: string, matchingSignals: Array<(
      { __typename?: 'Signal' }
      & ListSignalFragment
    )> } };

export type SignalDeclarationsQueryVariables = Exact<{
  identifier?: InputMaybe<Scalars['String']['input']>;
}>;


export type SignalDeclarationsQuery = { __typename?: 'Query', signalDeclarations: Array<(
    { __typename?: 'SignalDeclaration' }
    & SignalDeclarationFragment
  )> };

export type ScheduleActionOptionsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
}>;


export type ScheduleActionOptionsQuery = { __typename?: 'Query', options: Array<{ __typename?: 'Action', description?: string | null, value: string, label: string }> };

export type TriggerActionOptionsQueryVariables = Exact<{
  identifier: Scalars['String']['input'];
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
}>;


export type TriggerActionOptionsQuery = { __typename?: 'Query', options: Array<{ __typename?: 'Action', description?: string | null, value: string, label: string }> };

export type AutomationPinOptionsQueryVariables = Exact<{
  action: Scalars['ID']['input'];
}>;


export type AutomationPinOptionsQuery = { __typename?: 'Query', implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, agent: { __typename?: 'Agent', id: string, name: string, connected: boolean } }> };

export type MatchingSignalCountQueryVariables = Exact<{
  kind: SignalKind;
  identifier: Scalars['String']['input'];
  conditions?: InputMaybe<Scalars['AnyDefault']['input']>;
}>;


export type MatchingSignalCountQuery = { __typename?: 'Query', matchingSignalCount: number };

export type GetBlokQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetBlokQuery = { __typename?: 'Query', blok: (
    { __typename?: 'Blok' }
    & BlokFragment
  ) };

export type ListBloksQueryVariables = Exact<{
  filters?: InputMaybe<BlokFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListBloksQuery = { __typename?: 'Query', bloks: Array<(
    { __typename?: 'Blok' }
    & ListBlokFragment
  )> };

export type BlokNamesStartingWithQueryVariables = Exact<{
  prefix: Scalars['String']['input'];
}>;


export type BlokNamesStartingWithQuery = { __typename?: 'Query', bloks: Array<{ __typename?: 'Blok', id: string, name: string }> };

export type LogoBlokQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type LogoBlokQuery = { __typename?: 'Query', blok: { __typename?: 'Blok', id: string, hash: string, componentTree: any, vocab: number, catalogs: Array<string>, resolvedLocals: Array<(
      { __typename?: 'ResolvedBlokLocal' }
      & ResolvedBlokLocalFragment
    )>, demo?: { __typename?: 'BlokDemo', deps?: any | null, args?: any | null, task?: any | null, queries?: any | null, subscriptions?: any | null } | null, queries: Array<{ __typename?: 'BlokQuery', key: string, service: string, document: string, poll?: number | null, more?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }>, subscriptions: Array<{ __typename?: 'BlokSubscription', key: string, service: string, document: string, keep?: number | null, history?: string | null, variables: Array<(
        { __typename?: 'ActionArgument' }
        & BlokArgumentFragment
      )> }> } };

export type BlokEditorQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type BlokEditorQuery = { __typename?: 'Query', blok: (
    { __typename?: 'Blok' }
    & BlokEditorFragment
  ) };

export type BlokRevisionsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  limit: Scalars['Int']['input'];
  offset: Scalars['Int']['input'];
}>;


export type BlokRevisionsQuery = { __typename?: 'Query', blok: { __typename?: 'Blok', id: string, provided: boolean, head?: { __typename?: 'BlokRevision', id: string, number: number } | null, revisions: Array<(
      { __typename?: 'BlokRevision' }
      & BlokRevisionListItemFragment
    )> } };

export type LabCalendarQueryVariables = Exact<{
  start: Scalars['DateTime']['input'];
  end: Scalars['DateTime']['input'];
  agents?: InputMaybe<Array<Scalars['ID']['input']>>;
  agentKinds?: InputMaybe<Array<AgentKind>>;
  identifier?: InputMaybe<Scalars['String']['input']>;
  object?: InputMaybe<Scalars['ID']['input']>;
}>;


export type LabCalendarQuery = { __typename?: 'Query', calendar: Array<(
    { __typename?: 'Task' }
    & CalendarTaskFragment
  )> };

export type PlannableAgentsQueryVariables = Exact<{ [key: string]: never; }>;


export type PlannableAgentsQuery = { __typename?: 'Query', people: Array<(
    { __typename?: 'Agent' }
    & PlannableAgentFragment
  )>, apps: Array<(
    { __typename?: 'Agent' }
    & PlannableAgentFragment
  )> };

export type ResourceBookingsQueryVariables = Exact<{
  start: Scalars['DateTime']['input'];
  end: Scalars['DateTime']['input'];
  identifier?: InputMaybe<Scalars['String']['input']>;
  object?: InputMaybe<Scalars['ID']['input']>;
}>;


export type ResourceBookingsQuery = { __typename?: 'Query', bookings: Array<(
    { __typename?: 'Booking' }
    & ResourceBookingFragment
  )> };

export type CalendarRunsQueryVariables = Exact<{
  start: Scalars['DateTime']['input'];
  end: Scalars['DateTime']['input'];
  user?: InputMaybe<Scalars['ID']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
}>;


export type CalendarRunsQuery = { __typename?: 'Query', tasks: Array<(
    { __typename?: 'Task' }
    & CalendarRunFragment
  )> };

export type ClientsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<ClientFilter>;
  ordering?: InputMaybe<Array<ClientOrder>>;
}>;


export type ClientsQuery = { __typename?: 'Query', clients: Array<(
    { __typename?: 'Client' }
    & ListClientFragment
  )> };

export type BindingClientsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type BindingClientsQuery = { __typename?: 'Query', clients: Array<{ __typename?: 'Client', id: string, clientId: string, release?: { __typename?: 'Release', id: string, version: string, app: { __typename?: 'App', id: string, identifier: string } } | null, device?: { __typename?: 'Device', id: string, deviceId: string } | null }> };

export type DependencyQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DependencyQuery = { __typename?: 'Query', dependency: (
    { __typename?: 'Dependency' }
    & DetailDependencyFragment
  ) };

export type DependencyTreeQueryVariables = Exact<{
  input: DependencyTreeInput;
}>;


export type DependencyTreeQuery = { __typename?: 'Query', dependencyTree: { __typename?: 'DependencyTree', satisfied: boolean, dependencies: Array<(
      { __typename?: 'ResolvedAgentDependency' }
      & DependencyTreeRootFragment
    )> } };

export type SearchMemoryDrawerQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  implementation?: InputMaybe<Scalars['ID']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
  identifier?: InputMaybe<Scalars['String']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type SearchMemoryDrawerQuery = { __typename?: 'Query', options: Array<{ __typename?: 'MemoryDrawer', label: string, value: string }> };

export type GetMemoryDrawerQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetMemoryDrawerQuery = { __typename?: 'Query', memoryDrawer: { __typename?: 'MemoryDrawer', id: string, label: string, identifier: string } };

export type GlobalSearchQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  noActions: Scalars['Boolean']['input'];
  noAgents: Scalars['Boolean']['input'];
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type GlobalSearchQuery = { __typename?: 'Query', actions?: Array<(
    { __typename?: 'Action', logo?: (
      { __typename?: 'Blok' }
      & BlokLogoFragment
    ) | null }
    & SearchActionFragment
  )>, agents?: Array<(
    { __typename?: 'Agent' }
    & SearchAgentFragment
  )> };

export type HomePageStatsQueryVariables = Exact<{ [key: string]: never; }>;


export type HomePageStatsQuery = { __typename?: 'Query', actionStats: { __typename?: 'ActionStats', count: number }, taskStats: { __typename?: 'TaskStats', count: number } };

export type ActionsPageStatsQueryVariables = Exact<{
  filters?: InputMaybe<ActionFilter>;
  taskFilters?: InputMaybe<TaskFilter>;
  by: Granularity;
}>;


export type ActionsPageStatsQuery = { __typename?: 'Query', actionStats: { __typename?: 'ActionStats', count: number, series: Array<{ __typename?: 'TimeBucket', ts: any, count: number }> }, taskStats: { __typename?: 'TaskStats', count: number, series: Array<{ __typename?: 'TimeBucket', ts: any, count: number }> } };

export type ActionUsageStatsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  after?: InputMaybe<Scalars['DateTime']['input']>;
  by: Granularity;
}>;


export type ActionUsageStatsQuery = { __typename?: 'Query', total: { __typename?: 'TaskStats', count: number }, recent: { __typename?: 'TaskStats', count: number, series: Array<{ __typename?: 'TimeBucket', ts: any, count: number }> }, completed: { __typename?: 'TaskStats', count: number }, failed: { __typename?: 'TaskStats', count: number }, running: { __typename?: 'TaskStats', count: number } };

export type MyHumanAgentQueryVariables = Exact<{ [key: string]: never; }>;


export type MyHumanAgentQuery = { __typename?: 'Query', myHumanAgent?: (
    { __typename?: 'Agent', implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', id: string, name: string, description?: string | null } }> }
    & ListAgentFragment
  ) | null };

export type InboxCountQueryVariables = Exact<{ [key: string]: never; }>;


export type InboxCountQuery = { __typename?: 'Query', inboxCount: number };

export type PeopleQueryVariables = Exact<{ [key: string]: never; }>;


export type PeopleQuery = { __typename?: 'Query', agents: Array<{ __typename?: 'Agent', id: string, name: string, user: { __typename?: 'User', sub: string }, implementations: Array<{ __typename?: 'Implementation', id: string, interface: string, action: { __typename?: 'Action', id: string, name: string, description?: string | null, args: Array<{ __typename?: 'ArgPort', key: string, kind: PortKind, identifier?: any | null, nullable: boolean, children?: Array<{ __typename?: 'ArgPort', key: string, kind: PortKind, identifier?: any | null }> | null }> } }> }> };

export type TasksOnQueryVariables = Exact<{
  actedOn: Array<Scalars['String']['input']>;
}>;


export type TasksOnQuery = { __typename?: 'Query', tasks: Array<(
    { __typename?: 'Task', agent?: { __typename?: 'Agent', id: string, name: string, kind: AgentKind, user: { __typename?: 'User', sub: string } } | null }
    & ListTaskFragment
  )> };

export type InboxTasksQueryVariables = Exact<{ [key: string]: never; }>;


export type InboxTasksQuery = { __typename?: 'Query', open: Array<(
    { __typename?: 'Task' }
    & InboxTaskFragment
  )>, holds: Array<(
    { __typename?: 'Task' }
    & InboxTaskFragment
  )> };

export type InboxDoneQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
  limit?: InputMaybe<Scalars['Int']['input']>;
}>;


export type InboxDoneQuery = { __typename?: 'Query', tasks: Array<(
    { __typename?: 'Task' }
    & InboxTaskFragment
  )> };

export type ImplementationQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ImplementationQuery = { __typename?: 'Query', implementation: (
    { __typename?: 'Implementation' }
    & DetailImplementationFragment
  ) };

export type ImplementationsQueryVariables = Exact<{
  filters?: InputMaybe<ImplementationFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
  ordering?: InputMaybe<Array<ImplementationOrder>>;
}>;


export type ImplementationsQuery = { __typename?: 'Query', implementations: Array<(
    { __typename?: 'Implementation' }
    & DetailImplementationFragment
  )> };

export type RunOnImplementationsQueryVariables = Exact<{
  filters?: InputMaybe<ImplementationFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
  ordering?: InputMaybe<Array<ImplementationOrder>>;
}>;


export type RunOnImplementationsQuery = { __typename?: 'Query', implementations: Array<(
    { __typename?: 'Implementation' }
    & RunOnImplementationFragment
  )> };

export type ListImplementationsQueryVariables = Exact<{
  filters?: InputMaybe<ImplementationFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
  ordering?: InputMaybe<Array<ImplementationOrder>>;
}>;


export type ListImplementationsQuery = { __typename?: 'Query', implementations: Array<(
    { __typename?: 'Implementation' }
    & ListImplementationFragment
  )> };

export type ImplementationOptionsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
  dependency?: InputMaybe<Scalars['ID']['input']>;
}>;


export type ImplementationOptionsQuery = { __typename?: 'Query', options: Array<{ __typename?: 'Implementation', value: string, label: string }> };

export type ImplementationAtQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
  interface?: InputMaybe<Scalars['String']['input']>;
  demand?: InputMaybe<ActionDemandInput>;
}>;


export type ImplementationAtQuery = { __typename?: 'Query', implementationAt: (
    { __typename?: 'Implementation' }
    & DetailImplementationFragment
  ) };

export type HoverImplementationQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type HoverImplementationQuery = { __typename?: 'Query', implementation: (
    { __typename?: 'Implementation' }
    & HoverImplementationFragment
  ) };

export type ApprovalInstallersQueryVariables = Exact<{ [key: string]: never; }>;


export type ApprovalInstallersQuery = { __typename?: 'Query', implementations: Array<(
    { __typename?: 'Implementation' }
    & InstallerImplementationFragment
  )> };

export type GetInterfaceQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetInterfaceQuery = { __typename?: 'Query', interface: (
    { __typename?: 'Interface' }
    & InterfaceFragment
  ) };

export type ListInterfacesQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListInterfacesQuery = { __typename?: 'Query', interfaces: Array<(
    { __typename?: 'Interface' }
    & ListInterfaceFragment
  )> };

export type MaterializedBlokQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type MaterializedBlokQuery = { __typename?: 'Query', materializedBlok: (
    { __typename?: 'MaterializedBlok' }
    & MaterializedBlokFragment
  ) };

export type ListMaterializedBloksQueryVariables = Exact<{
  filters?: InputMaybe<MaterializedBlokFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
  ordering?: InputMaybe<Array<MaterializedBlokOrder>>;
}>;


export type ListMaterializedBloksQuery = { __typename?: 'Query', materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & ListMaterializedBlokFragment
  )> };

export type OpenableBloksQueryVariables = Exact<{
  filters?: InputMaybe<MaterializedBlokFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type OpenableBloksQuery = { __typename?: 'Query', materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & OpenableBlokFragment
  )> };

export type AgentBloksQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
}>;


export type AgentBloksQuery = { __typename?: 'Query', own: Array<(
    { __typename?: 'MaterializedBlok' }
    & AgentOwnBlokFragment
  )>, custom: Array<(
    { __typename?: 'MaterializedBlok' }
    & ListMaterializedBlokFragment
  )> };

export type RemixCandidatesQueryVariables = Exact<{
  contexts?: InputMaybe<Array<ComponentContext>>;
  search?: InputMaybe<Scalars['String']['input']>;
}>;


export type RemixCandidatesQuery = { __typename?: 'Query', materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & RemixCandidateFragment
  )> };

export type RemixSelectionQueryVariables = Exact<{
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
}>;


export type RemixSelectionQuery = { __typename?: 'Query', materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & RemixCandidateFragment
  )> };

export type AgentActionBloksQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
}>;


export type AgentActionBloksQuery = { __typename?: 'Query', agent: { __typename?: 'Agent', id: string, implementations: Array<{ __typename?: 'Implementation', id: string, action: { __typename?: 'Action', id: string, name: string, logo?: (
          { __typename?: 'Blok', name: string }
          & BlokLogoFragment
        ) | null, bloks: Array<{ __typename?: 'ActionBlok', id: string, context: ComponentContext, phase: ActionBlokPhase, blok: { __typename?: 'Blok', id: string, name: string, description?: string | null, context: ComponentContext, hash: string, hasLogo: boolean } }> } }> } };

export type BlokAgentsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
}>;


export type BlokAgentsQuery = { __typename?: 'Query', agents: Array<(
    { __typename?: 'Agent', id: string, name: string, connected: boolean }
    & AgentLogoFragment
  )> };

export type AgentBringsQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
}>;


export type AgentBringsQuery = { __typename?: 'Query', materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & RemixCandidateFragment
  )> };

export type MemoryShelvesQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<MemoryShelveFilter>;
  ordering?: InputMaybe<Array<MemoryShelveOrder>>;
}>;


export type MemoryShelvesQuery = { __typename?: 'Query', memoryShelves: Array<(
    { __typename?: 'MemoryShelve' }
    & ListMemoryShelveFragment
  )> };

export type MemoryShelveQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type MemoryShelveQuery = { __typename?: 'Query', memoryShelve: (
    { __typename?: 'MemoryShelve' }
    & MemoryShelveFragment
  ) };

export type PinnedQueryVariables = Exact<{ [key: string]: never; }>;


export type PinnedQuery = { __typename?: 'Query', agents: Array<(
    { __typename?: 'Agent' }
    & ListAgentFragment
  )>, materializedBloks: Array<(
    { __typename?: 'MaterializedBlok' }
    & ListMaterializedBlokFragment
  )> };

export type ProtocolOptionsQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  values?: InputMaybe<Array<Scalars['ID']['input']>>;
}>;


export type ProtocolOptionsQuery = { __typename?: 'Query', options: Array<{ __typename?: 'Protocol', value: string, label: string }> };

export type GetResolutionQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetResolutionQuery = { __typename?: 'Query', resolution: (
    { __typename?: 'Resolution' }
    & ResolutionFragment
  ) };

export type ListResolutionsQueryVariables = Exact<{ [key: string]: never; }>;


export type ListResolutionsQuery = { __typename?: 'Query', resolutions: Array<(
    { __typename?: 'Resolution' }
    & ResolutionFragment
  )> };

export type ShareWorkflowTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ShareWorkflowTaskQuery = { __typename?: 'Query', task: { __typename?: 'Task', id: string, createdAt: any, action: { __typename?: 'Action', id: string, name: string }, root?: { __typename?: 'Task', id: string, createdAt: any, action: { __typename?: 'Action', id: string, name: string } } | null } };

export type ShortcutsQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<ShortcutFilter>;
  ordering?: InputMaybe<Array<ShortcutOrder>>;
}>;


export type ShortcutsQuery = { __typename?: 'Query', shortcuts: Array<(
    { __typename?: 'Shortcut' }
    & ListShortcutFragment
  )> };

export type ShortcutQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ShortcutQuery = { __typename?: 'Query', shortcut: (
    { __typename?: 'Shortcut' }
    & ShortcutFragment
  ) };

export type SpacesQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<SpaceFilter>;
  ordering?: InputMaybe<Array<SpaceOrder>>;
}>;


export type SpacesQuery = { __typename?: 'Query', spaces: Array<(
    { __typename?: 'Space' }
    & ListSpaceFragment
  )> };

export type SpaceQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type SpaceQuery = { __typename?: 'Query', space: (
    { __typename?: 'Space' }
    & SpaceFragment
  ) };

export type SpaceByReferenceQueryVariables = Exact<{
  room: Scalars['String']['input'];
}>;


export type SpaceByReferenceQuery = { __typename?: 'Query', spaceByReference?: (
    { __typename?: 'Space' }
    & SpaceFragment
  ) | null };

export type GetStateQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetStateQuery = { __typename?: 'Query', state: (
    { __typename?: 'State' }
    & StateFragment
  ) };

export type CheckoutQueryVariables = Exact<{
  state: Scalars['ID']['input'];
  globalRevision?: InputMaybe<Scalars['Int']['input']>;
  timestamp?: InputMaybe<Scalars['DateTime']['input']>;
  sessionId?: InputMaybe<Scalars['ID']['input']>;
  forwardPatchCount?: InputMaybe<Scalars['Int']['input']>;
  backwardPatchCount?: InputMaybe<Scalars['Int']['input']>;
}>;


export type CheckoutQuery = { __typename?: 'Query', checkout: { __typename?: 'StateValue', stateId: string, value: any, globalRevision?: number | null, forwardPatches: Array<(
      { __typename?: 'Patch' }
      & PatchFragment
    )>, backwardPatches: Array<(
      { __typename?: 'Patch' }
      & PatchFragment
    )> } };

export type CheckoutAgentQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
  globalRevision?: InputMaybe<Scalars['Int']['input']>;
  timestamp?: InputMaybe<Scalars['DateTime']['input']>;
  sessionId?: InputMaybe<Scalars['ID']['input']>;
  forwardPatchCount?: InputMaybe<Scalars['Int']['input']>;
  backwardPatchCount?: InputMaybe<Scalars['Int']['input']>;
}>;


export type CheckoutAgentQuery = { __typename?: 'Query', checkoutAgent: { __typename?: 'AgentWithValues', agentId: string, values: any, globalRevision: number, forwardPatches: Array<(
      { __typename?: 'Patch' }
      & PatchFragment
    )>, backwardPatches: Array<(
      { __typename?: 'Patch' }
      & PatchFragment
    )> } };

export type CheckoutAgentRevisionQueryVariables = Exact<{
  agent: Scalars['ID']['input'];
  globalRevision?: InputMaybe<Scalars['Int']['input']>;
  timestamp?: InputMaybe<Scalars['DateTime']['input']>;
  sessionId?: InputMaybe<Scalars['ID']['input']>;
  forwardPatchCount?: InputMaybe<Scalars['Int']['input']>;
  backwardPatchCount?: InputMaybe<Scalars['Int']['input']>;
}>;


export type CheckoutAgentRevisionQuery = { __typename?: 'Query', checkoutAgent: { __typename?: 'AgentWithValues', agentId: string, values: any, globalRevision: number, forwardPatches: Array<(
      { __typename?: 'Patch', sessionId?: string | null }
      & PatchFragment
    )>, backwardPatches: Array<(
      { __typename?: 'Patch', sessionId?: string | null }
      & PatchFragment
    )> } };

export type SessionBoundariesQueryVariables = Exact<{
  sessionId: Scalars['ID']['input'];
}>;


export type SessionBoundariesQuery = { __typename?: 'Query', sessionBoundaries?: { __typename?: 'SessionBoundary', sessionId: string, startGlobalRevision?: number | null, endGlobalRevision?: number | null } | null };

export type ListStatesQueryVariables = Exact<{
  filters?: InputMaybe<StateFilter>;
  ordering?: InputMaybe<Array<StateOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListStatesQuery = { __typename?: 'Query', states: Array<(
    { __typename?: 'State' }
    & ListStateFragment
  )> };

export type GetStructureQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetStructureQuery = { __typename?: 'Query', structure: (
    { __typename?: 'Structure' }
    & StructureFragment
  ) };

export type ListStructuresQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListStructuresQuery = { __typename?: 'Query', structures: Array<(
    { __typename?: 'Structure' }
    & ListStructureFragment
  )> };

export type GetStructurePackageQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetStructurePackageQuery = { __typename?: 'Query', structurePackage: (
    { __typename?: 'StructurePackage' }
    & StructurePackageFragment
  ) };

export type ListStructurePackageQueryVariables = Exact<{
  search?: InputMaybe<Scalars['String']['input']>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListStructurePackageQuery = { __typename?: 'Query', structurePackages: Array<(
    { __typename?: 'StructurePackage' }
    & ListStructurePackageFragment
  )> };

export type MyTasksQueryVariables = Exact<{ [key: string]: never; }>;


export type MyTasksQuery = { __typename?: 'Query', myTasks: Array<(
    { __typename?: 'Task' }
    & LiveTaskFragment
  )> };

export type DetailTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DetailTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & DetailTaskFragment
  ) };

export type TaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & LiveTaskFragment
  ) };

export type ChildTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ChildTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & ChildTaskFragment
  ) };

export type FullTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type FullTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & PostmanTaskFragment
  ) };

export type ListTasksQueryVariables = Exact<{
  filter?: InputMaybe<TaskFilter>;
  ordering?: InputMaybe<Array<TaskOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListTasksQuery = { __typename?: 'Query', tasks: Array<(
    { __typename?: 'Task' }
    & ListTaskFragment
  )> };

export type PastTasksQueryVariables = Exact<{
  filter?: InputMaybe<TaskFilter>;
  ordering?: InputMaybe<Array<TaskOrder>>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type PastTasksQuery = { __typename?: 'Query', tasks: Array<(
    { __typename?: 'Task' }
    & PastTaskFragment
  )> };

export type NoChildrenDetailTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type NoChildrenDetailTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & NoChildrenDetailTaskFragment
  ) };

export type HoverTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type HoverTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & HoverTaskFragment
  ) };

export type TaskBloksQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TaskBloksQuery = { __typename?: 'Query', task: { __typename?: 'Task', id: string, isDone: boolean, latestEventKind: TaskEventKind, bloks: Array<(
      { __typename?: 'TaskBlok' }
      & TaskBlokFragment
    )> } };

export type ToolboxesQueryVariables = Exact<{
  pagination?: InputMaybe<OffsetPaginationInput>;
  filters?: InputMaybe<ToolboxFilter>;
  ordering?: InputMaybe<Array<ToolboxOrder>>;
}>;


export type ToolboxesQuery = { __typename?: 'Query', toolboxes: Array<(
    { __typename?: 'Toolbox' }
    & ListToolboxFragment
  )> };

export type ToolboxQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ToolboxQuery = { __typename?: 'Query', toolbox: (
    { __typename?: 'Toolbox' }
    & ToolboxFragment
  ) };

export type ModulesQueryVariables = Exact<{ [key: string]: never; }>;


export type ModulesQuery = { __typename?: 'Query', modules: Array<(
    { __typename?: 'Module' }
    & ModuleFragment
  )> };

export type WatchAssetsSubscriptionVariables = Exact<{
  refs?: InputMaybe<Array<Scalars['String']['input']>>;
}>;


export type WatchAssetsSubscription = { __typename?: 'Subscription', assets: { __typename?: 'AssetChange', id: string, ref: string, kind: string } };

export type WatchSchedulesSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type WatchSchedulesSubscription = { __typename?: 'Subscription', schedules: { __typename?: 'RuleChangeEvent', delete?: string | null, create?: (
      { __typename?: 'RuleChange' }
      & RuleChangeFragment
    ) | null, update?: (
      { __typename?: 'RuleChange' }
      & RuleChangeFragment
    ) | null } };

export type WatchTriggersSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type WatchTriggersSubscription = { __typename?: 'Subscription', triggers: { __typename?: 'RuleChangeEvent', delete?: string | null, create?: (
      { __typename?: 'RuleChange' }
      & RuleChangeFragment
    ) | null, update?: (
      { __typename?: 'RuleChange' }
      & RuleChangeFragment
    ) | null } };

export type WatchSignalsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type WatchSignalsSubscription = { __typename?: 'Subscription', signals: { __typename?: 'SignalChangeEvent', create?: (
      { __typename?: 'SignalChange' }
      & SignalChangeFragment
    ) | null, update?: (
      { __typename?: 'SignalChange' }
      & SignalChangeFragment
    ) | null } };

export type WatchImplementationSubscriptionVariables = Exact<{
  implementation: Scalars['ID']['input'];
}>;


export type WatchImplementationSubscription = { __typename?: 'Subscription', implementationChange: (
    { __typename?: 'Implementation' }
    & DetailImplementationFragment
  ) };

export type WatchImplementationsSubscriptionVariables = Exact<{
  agent: Scalars['ID']['input'];
}>;


export type WatchImplementationsSubscription = { __typename?: 'Subscription', implementations: { __typename?: 'ImplementationUpdate', delete?: string | null, create?: (
      { __typename?: 'Implementation' }
      & ListImplementationFragment
    ) | null, update?: (
      { __typename?: 'Implementation' }
      & ListImplementationFragment
    ) | null } };

export const BlokLogoFragmentDoc = gql`
    fragment BlokLogo on Blok {
  id
  hash
}
    `;
export const ListActionFragmentDoc = gql`
    fragment ListAction on Action {
  id
  availability
  logo {
    ...BlokLogo
  }
  name
  description
  hash
  kind
  scope
  stateful
  implementations {
    id
    agent {
      id
      name
      active
      connected
    }
  }
  key
  version
  app {
    identifier
  }
}
    ${BlokLogoFragmentDoc}`;
export const BrowseActionFragmentDoc = gql`
    fragment BrowseAction on Action {
  ...ListAction
  definedAt
  isDev
  collections {
    id
    name
  }
}
    ${ListActionFragmentDoc}`;
export const ProvidingImplementationFragmentDoc = gql`
    fragment ProvidingImplementation on Implementation {
  id
  interface
  agent {
    id
    name
    active
    connected
    blocked
    lastSeen
  }
}
    `;
export const ActionTestCaseFragmentDoc = gql`
    fragment ActionTestCase on TestCase {
  id
  name
  description
  isBenchmark
  tester {
    id
    name
    hash
  }
  results {
    id
    passed
    createdAt
    implementation {
      id
      interface
      agent {
        id
        name
      }
    }
    tester {
      id
      interface
    }
  }
}
    `;
export const ActionOverviewFragmentDoc = gql`
    fragment ActionOverview on Action {
  id
  name
  hash
  key
  version
  kind
  stateful
  pure
  idempotent
  isDev
  scope
  definedAt
  app {
    identifier
  }
  protocols {
    id
    name
  }
  collections {
    id
    name
  }
  implementations {
    ...ProvidingImplementation
  }
  testCases {
    ...ActionTestCase
  }
  tests {
    id
    name
    description
    runs {
      implementation_id: arg(key: "implementation")
      latestEventKind
    }
  }
}
    ${ProvidingImplementationFragmentDoc}
${ActionTestCaseFragmentDoc}`;
export const SearchActionFragmentDoc = gql`
    fragment SearchAction on Action {
  id
  name
  description
  hash
  kind
  scope
}
    `;
export const PrimaryActionFragmentDoc = gql`
    fragment PrimaryAction on Action {
  id
  logo {
    ...BlokLogo
  }
  stateful
  name
  hash
  assignable
  liveImplementations
  hasFits
  estimatedRuntimeSeconds
  implementations {
    id
    interface
    agent {
      id
      kind
      active
    }
  }
  args {
    key
    identifier
    kind
    nullable
    default
  }
  returns {
    key
    label
    identifier
    kind
  }
  description
}
    ${BlokLogoFragmentDoc}`;
export const HoverActionFragmentDoc = gql`
    fragment HoverAction on Action {
  id
  logo {
    ...BlokLogo
  }
  name
  description
  kind
  stateful
  app {
    identifier
  }
  implementations(pagination: {limit: 6}) {
    id
    interface
    agent {
      id
      name
      active
      connected
    }
  }
  tasks(pagination: {limit: 5}, ordering: {createdAt: DESC}) {
    id
    latestEventKind
    isDone
    createdAt
  }
}
    ${BlokLogoFragmentDoc}`;
export const TaskEventFragmentDoc = gql`
    fragment TaskEvent on TaskEvent {
  id
  taskSeq
  kind
  level
  returns
  task {
    id
    reference
  }
  progress
  reference
  createdAt
  message
  step
  agentTs
  effect
  key
  value
  delegatedTo {
    id
    action {
      name
    }
    implementation {
      id
      interface
      action {
        name
      }
    }
  }
}
    `;
export const BlokLocalChoiceFragmentDoc = gql`
    fragment BlokLocalChoice on Choice {
  value
  label
  description
}
    `;
export const BlokLocalChildLeafFragmentDoc = gql`
    fragment BlokLocalChildLeaf on ArgPort {
  key
  label
  kind
  description
  identifier
  nullable
  default
  choices {
    ...BlokLocalChoice
  }
}
    ${BlokLocalChoiceFragmentDoc}`;
export const BlokLocalChildFragmentDoc = gql`
    fragment BlokLocalChild on ArgPort {
  ...BlokLocalChildLeaf
  children {
    ...BlokLocalChildLeaf
  }
}
    ${BlokLocalChildLeafFragmentDoc}`;
export const ResolvedBlokLocalFragmentDoc = gql`
    fragment ResolvedBlokLocal on ResolvedBlokLocal {
  node
  key
  label
  kind
  description
  identifier
  nullable
  default
  persist
  choices {
    ...BlokLocalChoice
  }
  children {
    ...BlokLocalChild
  }
}
    ${BlokLocalChoiceFragmentDoc}
${BlokLocalChildFragmentDoc}`;
export const PortCallLeafArgumentFragmentDoc = gql`
    fragment PortCallLeafArgument on ActionArgument {
  key
  valueLiteral
  valuePath
}
    `;
export const PortCallLeafFragmentDoc = gql`
    fragment PortCallLeaf on UtilCall {
  operation
  arguments {
    ...PortCallLeafArgument
  }
}
    ${PortCallLeafArgumentFragmentDoc}`;
export const PortCallInnerArgumentFragmentDoc = gql`
    fragment PortCallInnerArgument on ActionArgument {
  ...PortCallLeafArgument
  utilCall {
    ...PortCallLeaf
  }
  valueList {
    ...PortCallLeafArgument
  }
  valueDict {
    ...PortCallLeafArgument
  }
}
    ${PortCallLeafArgumentFragmentDoc}
${PortCallLeafFragmentDoc}`;
export const BlokAgentCallLeafFragmentDoc = gql`
    fragment BlokAgentCallLeaf on AgentCall {
  dependency
  operation
  arguments {
    ...PortCallLeafArgument
  }
}
    ${PortCallLeafArgumentFragmentDoc}`;
export const BlokArgumentInnerFragmentDoc = gql`
    fragment BlokArgumentInner on ActionArgument {
  ...PortCallInnerArgument
  agentCall {
    ...BlokAgentCallLeaf
  }
}
    ${PortCallInnerArgumentFragmentDoc}
${BlokAgentCallLeafFragmentDoc}`;
export const BlokArgumentFragmentDoc = gql`
    fragment BlokArgument on ActionArgument {
  ...PortCallLeafArgument
  utilCall {
    operation
    arguments {
      ...BlokArgumentInner
    }
  }
  agentCall {
    dependency
    operation
    arguments {
      ...BlokArgumentInner
    }
  }
  valueList {
    ...BlokArgumentInner
  }
  valueDict {
    ...BlokArgumentInner
  }
}
    ${PortCallLeafArgumentFragmentDoc}
${BlokArgumentInnerFragmentDoc}`;
export const ActionBlokFragmentDoc = gql`
    fragment ActionBlok on ActionBlok {
  id
  context
  phase
  blok {
    id
    context
    heldByAction
    app {
      id
      identifier
    }
    componentTree
    vocab
    catalogs
    resolvedLocals {
      ...ResolvedBlokLocal
    }
    demo {
      deps
      args
      task
      queries
      subscriptions
    }
    queries {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      poll
      more
    }
    subscriptions {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      keep
      history
    }
  }
}
    ${ResolvedBlokLocalFragmentDoc}
${BlokArgumentFragmentDoc}`;
export const TaskDependencyAgentFragmentDoc = gql`
    fragment TaskDependencyAgent on TaskDependencyAgent {
  key
  agent {
    id
    name
    connected
  }
}
    `;
export const RunTaskFragmentDoc = gql`
    fragment RunTask on Task {
  id
  args
  latestEventKind
  latestProgress
  latestMessage
  latestReturns
  isDone
  events(ordering: {createdAt: DESC}) {
    ...TaskEvent
  }
  action {
    id
    name
  }
  implementation {
    id
    agent {
      id
      name
      connected
    }
  }
  actionBloks {
    ...ActionBlok
  }
  dependencyAgents {
    ...TaskDependencyAgent
  }
  space {
    id
    name
  }
}
    ${TaskEventFragmentDoc}
${ActionBlokFragmentDoc}
${TaskDependencyAgentFragmentDoc}`;
export const PortCallInnerFragmentDoc = gql`
    fragment PortCallInner on UtilCall {
  operation
  arguments {
    ...PortCallInnerArgument
  }
}
    ${PortCallInnerArgumentFragmentDoc}`;
export const PortCallArgumentFragmentDoc = gql`
    fragment PortCallArgument on ActionArgument {
  ...PortCallLeafArgument
  utilCall {
    ...PortCallInner
  }
  valueList {
    ...PortCallInnerArgument
  }
  valueDict {
    ...PortCallInnerArgument
  }
}
    ${PortCallLeafArgumentFragmentDoc}
${PortCallInnerFragmentDoc}
${PortCallInnerArgumentFragmentDoc}`;
export const PortCallFragmentDoc = gql`
    fragment PortCall on UtilCall {
  operation
  arguments {
    ...PortCallArgument
  }
}
    ${PortCallArgumentFragmentDoc}`;
export const BaseEffectFragmentDoc = gql`
    fragment BaseEffect on Effect {
  __typename
  kind
  dependencies
  source
  call {
    ...PortCall
  }
}
    ${PortCallFragmentDoc}`;
export const CustomEffectFragmentDoc = gql`
    fragment CustomEffect on CustomEffect {
  ...BaseEffect
  __typename
  kind
}
    ${BaseEffectFragmentDoc}`;
export const MessageEffectFragmentDoc = gql`
    fragment MessageEffect on MessageEffect {
  ...BaseEffect
  __typename
  kind
  message
}
    ${BaseEffectFragmentDoc}`;
export const HideEffectFragmentDoc = gql`
    fragment HideEffect on HideEffect {
  ...BaseEffect
  __typename
  fade
}
    ${BaseEffectFragmentDoc}`;
export const PortEffectFragmentDoc = gql`
    fragment PortEffect on Effect {
  ...CustomEffect
  ...MessageEffect
  ...HideEffect
}
    ${CustomEffectFragmentDoc}
${MessageEffectFragmentDoc}
${HideEffectFragmentDoc}`;
export const BlokComponentPropFragmentDoc = gql`
    fragment BlokComponentProp on ComponentProp {
  key
  staticValue
  declaresValue
  dynamicValue {
    path
    literal
  }
  agentCall {
    dependency
    operation
    arguments {
      ...BlokArgument
    }
  }
  utilCall {
    operation
    arguments {
      ...BlokArgument
    }
  }
}
    ${BlokArgumentFragmentDoc}`;
export const CustomReturnWidgetFragmentDoc = gql`
    fragment CustomReturnWidget on CustomReturnWidget {
  __typename
  kind
  component
  props {
    ...BlokComponentProp
  }
}
    ${BlokComponentPropFragmentDoc}`;
export const ChoiceReturnWidgetFragmentDoc = gql`
    fragment ChoiceReturnWidget on ChoiceReturnWidget {
  __typename
  kind
}
    `;
export const ReturnWidgetFragmentDoc = gql`
    fragment ReturnWidget on ReturnWidget {
  __typename
  kind
  ...CustomReturnWidget
  ...ChoiceReturnWidget
}
    ${CustomReturnWidgetFragmentDoc}
${ChoiceReturnWidgetFragmentDoc}`;
export const ReturnChildPortDeepFragmentDoc = gql`
    fragment ReturnChildPortDeep on ReturnPort {
  __typename
  provides {
    key
    operator
    value
  }
  kind
  key
  label
  identifier
  referenceUnit
  proposedUnits
  dimension
  choices {
    value
    label
    description
  }
  widget {
    ...ReturnWidget
  }
  description
  nullable
  children {
    __typename
    kind
    key
    identifier
    nullable
    widget {
      ...ReturnWidget
    }
  }
}
    ${ReturnWidgetFragmentDoc}`;
export const ReturnChildPortNestedFragmentDoc = gql`
    fragment ReturnChildPortNested on ReturnPort {
  __typename
  provides {
    key
    operator
    value
  }
  kind
  key
  label
  identifier
  referenceUnit
  proposedUnits
  dimension
  children {
    ...ReturnChildPortDeep
  }
  choices {
    value
    label
    description
  }
  widget {
    ...ReturnWidget
  }
  effects {
    ...PortEffect
  }
  description
  nullable
}
    ${ReturnChildPortDeepFragmentDoc}
${ReturnWidgetFragmentDoc}
${PortEffectFragmentDoc}`;
export const ReturnChildPortFragmentDoc = gql`
    fragment ReturnChildPort on ReturnPort {
  __typename
  provides {
    key
    operator
    value
  }
  kind
  key
  label
  identifier
  referenceUnit
  proposedUnits
  dimension
  children {
    ...ReturnChildPortNested
  }
  widget {
    ...ReturnWidget
  }
  effects {
    ...PortEffect
  }
  choices {
    value
    label
    description
  }
  nullable
  description
}
    ${ReturnChildPortNestedFragmentDoc}
${ReturnWidgetFragmentDoc}
${PortEffectFragmentDoc}`;
export const ReturnPortFragmentDoc = gql`
    fragment ReturnPort on ReturnPort {
  __typename
  key
  label
  nullable
  description
  effects {
    ...PortEffect
  }
  widget {
    ...ReturnWidget
  }
  kind
  identifier
  referenceUnit
  proposedUnits
  dimension
  children {
    ...ReturnChildPort
  }
  choices {
    value
    label
    description
  }
  nullable
  provides {
    key
    operator
    value
  }
}
    ${PortEffectFragmentDoc}
${ReturnWidgetFragmentDoc}
${ReturnChildPortFragmentDoc}`;
export const StateFragmentDoc = gql`
    fragment State on State {
  id
  agent {
    id
  }
  definition {
    hash
    name
    ports {
      ...ReturnPort
    }
  }
  interface
  updatedAt
}
    ${ReturnPortFragmentDoc}`;
export const StringAssignWidgetFragmentDoc = gql`
    fragment StringAssignWidget on StringAssignWidget {
  __typename
  kind
  followValue
  placeholder
  asParagraph
}
    `;
export const FilterPortFragmentDoc = gql`
    fragment FilterPort on ArgPort {
  __typename
  kind
  key
  identifier
  widget {
    ... on SearchAssignWidget {
      query
    }
  }
  description
  nullable
}
    `;
export const SearchAssignWidgetFragmentDoc = gql`
    fragment SearchAssignWidget on SearchAssignWidget {
  __typename
  kind
  followValue
  query
  ward
  filters {
    ...FilterPort
  }
  dependencies
}
    ${FilterPortFragmentDoc}`;
export const SliderAssignWidgetFragmentDoc = gql`
    fragment SliderAssignWidget on SliderAssignWidget {
  __typename
  kind
  followValue
  min
  max
  step
}
    `;
export const ChoiceAssignWidgetFragmentDoc = gql`
    fragment ChoiceAssignWidget on ChoiceAssignWidget {
  __typename
  kind
  followValue
  placeholder
}
    `;
export const ProxyWidgetFragmentDoc = gql`
    fragment ProxyWidget on ProxyWidget {
  __typename
  kind
  followValue
  targetPort
  targetAction
  targetDependency
}
    `;
export const StateChoiceAssignWidgetFragmentDoc = gql`
    fragment StateChoiceAssignWidget on StateChoiceAssignWidget {
  __typename
  kind
  followValue
  statePath
  stateCall {
    ...PortCall
  }
  stateAccessors {
    optionKey
    path
    call {
      ...PortCall
    }
  }
  dependency
  dependencies
}
    ${PortCallFragmentDoc}`;
export const CustomAssignWidgetFragmentDoc = gql`
    fragment CustomAssignWidget on CustomAssignWidget {
  __typename
  kind
  followValue
  component
  props {
    ...BlokComponentProp
  }
  children
  dependencies
  fallback {
    __typename
    kind
    ...StringAssignWidget
    ...SearchAssignWidget
    ...SliderAssignWidget
    ...ChoiceAssignWidget
    ...ProxyWidget
    ...StateChoiceAssignWidget
  }
}
    ${BlokComponentPropFragmentDoc}
${StringAssignWidgetFragmentDoc}
${SearchAssignWidgetFragmentDoc}
${SliderAssignWidgetFragmentDoc}
${ChoiceAssignWidgetFragmentDoc}
${ProxyWidgetFragmentDoc}
${StateChoiceAssignWidgetFragmentDoc}`;
export const BlokAssignWidgetFragmentDoc = gql`
    fragment BlokAssignWidget on BlokAssignWidget {
  __typename
  kind
  followValue
  source
  vocab
  fallback {
    __typename
    kind
    ...StringAssignWidget
    ...SearchAssignWidget
    ...SliderAssignWidget
    ...ChoiceAssignWidget
    ...ProxyWidget
    ...StateChoiceAssignWidget
  }
}
    ${StringAssignWidgetFragmentDoc}
${SearchAssignWidgetFragmentDoc}
${SliderAssignWidgetFragmentDoc}
${ChoiceAssignWidgetFragmentDoc}
${ProxyWidgetFragmentDoc}
${StateChoiceAssignWidgetFragmentDoc}`;
export const AssignWidgetFragmentDoc = gql`
    fragment AssignWidget on AssignWidget {
  __typename
  kind
  ...StringAssignWidget
  ...SearchAssignWidget
  ...SliderAssignWidget
  ...ChoiceAssignWidget
  ...ProxyWidget
  ...CustomAssignWidget
  ...BlokAssignWidget
  ...StateChoiceAssignWidget
}
    ${StringAssignWidgetFragmentDoc}
${SearchAssignWidgetFragmentDoc}
${SliderAssignWidgetFragmentDoc}
${ChoiceAssignWidgetFragmentDoc}
${ProxyWidgetFragmentDoc}
${CustomAssignWidgetFragmentDoc}
${BlokAssignWidgetFragmentDoc}
${StateChoiceAssignWidgetFragmentDoc}`;
export const ArgChildPortDeepFragmentDoc = gql`
    fragment ArgChildPortDeep on ArgPort {
  __typename
  requires {
    key
    operator
    value
  }
  kind
  key
  label
  identifier
  referenceUnit
  proposedUnits
  dimension
  choices {
    value
    label
    description
  }
  widget {
    ...AssignWidget
  }
  description
  nullable
  default
  children {
    __typename
    kind
    key
    identifier
    nullable
    requires {
      key
      operator
      value
    }
    widget {
      ...AssignWidget
    }
  }
}
    ${AssignWidgetFragmentDoc}`;
export const ValidatorFragmentDoc = gql`
    fragment Validator on Validator {
  call {
    ...PortCall
  }
  dependencies
  label
  errorMessage
  source
}
    ${PortCallFragmentDoc}`;
export const ArgChildPortNestedFragmentDoc = gql`
    fragment ArgChildPortNested on ArgPort {
  __typename
  requires {
    key
    operator
    value
  }
  kind
  key
  label
  identifier
  referenceUnit
  proposedUnits
  dimension
  children {
    ...ArgChildPortDeep
  }
  choices {
    value
    label
    description
  }
  widget {
    ...AssignWidget
  }
  effects {
    ...PortEffect
  }
  validators {
    ...Validator
  }
  description
  nullable
  default
}
    ${ArgChildPortDeepFragmentDoc}
${AssignWidgetFragmentDoc}
${PortEffectFragmentDoc}
${ValidatorFragmentDoc}`;
export const ArgChildPortFragmentDoc = gql`
    fragment ArgChildPort on ArgPort {
  __typename
  requires {
    key
    operator
    value
  }
  kind
  key
  label
  identifier
  referenceUnit
  proposedUnits
  dimension
  children {
    ...ArgChildPortNested
  }
  widget {
    ...AssignWidget
  }
  effects {
    ...PortEffect
  }
  validators {
    ...Validator
  }
  choices {
    value
    label
    description
  }
  nullable
  description
  default
}
    ${ArgChildPortNestedFragmentDoc}
${AssignWidgetFragmentDoc}
${PortEffectFragmentDoc}
${ValidatorFragmentDoc}`;
export const ArgPortFragmentDoc = gql`
    fragment ArgPort on ArgPort {
  __typename
  key
  label
  nullable
  description
  effects {
    ...PortEffect
  }
  widget {
    ...AssignWidget
  }
  kind
  identifier
  referenceUnit
  proposedUnits
  dimension
  children {
    ...ArgChildPort
  }
  choices {
    value
    label
    description
  }
  default
  nullable
  validators {
    ...Validator
  }
  requires {
    key
    operator
    value
  }
}
    ${PortEffectFragmentDoc}
${AssignWidgetFragmentDoc}
${ArgChildPortFragmentDoc}
${ValidatorFragmentDoc}`;
export const ProtocolAgentFragmentDoc = gql`
    fragment ProtocolAgent on Agent {
  id
  app {
    identifier
  }
  name
  states {
    ...State
  }
  implementations {
    interface
    action {
      key
      name
      description
      args {
        ...ArgPort
      }
      returns {
        ...ReturnPort
      }
    }
  }
}
    ${StateFragmentDoc}
${ArgPortFragmentDoc}
${ReturnPortFragmentDoc}`;
export const AgentLogoFragmentDoc = gql`
    fragment AgentLogo on Agent {
  logo: defaultBlok(context: LOGO) {
    id
    blok {
      ...BlokLogo
    }
  }
}
    ${BlokLogoFragmentDoc}`;
export const ListImplementationFragmentDoc = gql`
    fragment ListImplementation on Implementation {
  id
  interface
  execution
  action {
    id
    logo {
      ...BlokLogo
    }
    description
    name
    stateful
    assignBloks {
      id
    }
  }
  agent {
    name
    active
  }
}
    ${BlokLogoFragmentDoc}`;
export const AgentHardwareFragmentDoc = gql`
    fragment AgentHardware on AgentHardware {
  cpuCount
  memoryMib
  gpus {
    name
    memoryMib
  }
}
    `;
export const ListTaskFragmentDoc = gql`
    fragment ListTask on Task {
  id
  reference
  latestEventKind
  isDone
  finishedAt
  createdAt
  latestProgress
  latestMessage
  latestReturns
  action {
    id
    name
    logo {
      ...BlokLogo
    }
    returns {
      key
      identifier
      kind
    }
  }
  implementation {
    id
    interface
  }
  agent {
    id
    name
  }
  events(pagination: {limit: 3}, ordering: {createdAt: DESC}) {
    id
    kind
    progress
    message
    createdAt
  }
}
    ${BlokLogoFragmentDoc}`;
export const AgentPlacementFragmentDoc = gql`
    fragment AgentPlacement on Placement {
  id
  name
  space {
    id
    name
  }
  affineMatrix
}
    `;
export const AgentFragmentDoc = gql`
    fragment Agent on Agent {
  id
  hash
  ...AgentLogo
  implementations {
    ...ListImplementation
  }
  memoryShelve {
    id
  }
  states {
    ...State
  }
  client {
    clientId
    release {
      version
      app {
        identifier
      }
    }
    device {
      deviceId
    }
  }
  user {
    sub
  }
  blocked
  pinned
  canStopTasks
  name
  declaredName
  description
  kind
  installedAt
  active
  connected
  lastSeen
  supervisor
  hardware {
    ...AgentHardware
  }
  tasks(pagination: {limit: 5}, ordering: {createdAt: DESC}) {
    ...ListTask
  }
  placements(pagination: {limit: 1}, ordering: {createdAt: DESC}) {
    ...AgentPlacement
  }
}
    ${AgentLogoFragmentDoc}
${ListImplementationFragmentDoc}
${StateFragmentDoc}
${AgentHardwareFragmentDoc}
${ListTaskFragmentDoc}
${AgentPlacementFragmentDoc}`;
export const SearchAgentFragmentDoc = gql`
    fragment SearchAgent on Agent {
  id
  name
  connected
  blocked
  app {
    identifier
  }
  release {
    version
  }
}
    `;
export const AgentChangeFragmentDoc = gql`
    fragment AgentChange on AgentChange {
  id
  name
  kind
  connected
  blocked
  lastSeen
  client
  user
  organization
  app
  release
}
    `;
export const AgentChangeEventFragmentDoc = gql`
    fragment AgentChangeEvent on AgentChangeEvent {
  create {
    ...AgentChange
  }
  update {
    ...AgentChange
  }
  delete
}
    ${AgentChangeFragmentDoc}`;
export const HoverAgentFragmentDoc = gql`
    fragment HoverAgent on Agent {
  id
  ...AgentLogo
  name
  active
  connected
  blocked
  pinned
  lastSeen
  supervisor
  app {
    identifier
  }
  release {
    version
  }
  user {
    sub
  }
  implementations(pagination: {limit: 6}) {
    id
    interface
    action {
      id
      name
    }
  }
}
    ${AgentLogoFragmentDoc}`;
export const StoredAssetFragmentDoc = gql`
    fragment StoredAsset on Asset {
  id
  ref
  kind
  size
  nodes
  stats {
    nodes
    triangles
    textures
    animations
  }
  width
  height
  file {
    ... on KulisseStore {
      id
      key
      bucket
    }
    ... on MediaStore {
      id
      key
      bucket
    }
  }
}
    `;
export const AgentAssetFragmentDoc = gql`
    fragment AgentAsset on AgentAsset {
  id
  name
  kind
  ref
  size
  source
  asset {
    ...StoredAsset
  }
}
    ${StoredAssetFragmentDoc}`;
export const ModelPolicyFragmentDoc = gql`
    fragment ModelPolicy on ModelPolicy {
  maxSize
  maxJson
  maxNodes
  maxTriangles
  maxTextureSize
  maxTextureMemory
  maxAnimations
  extensions
}
    `;
export const ListMaterializedBlokFragmentDoc = gql`
    fragment ListMaterializedBlok on MaterializedBlok {
  id
  name
  pinned
  description
  isDefault
  updatedAt
  declaredBy {
    id
    name
  }
  blok {
    id
    name
    description
    context
    hash
    hasLogo
  }
  agentMappings {
    key
    agent {
      id
      name
      connected
    }
  }
}
    `;
export const ModelBlokFragmentDoc = gql`
    fragment ModelBlok on Blok {
  id
  name
  description
  forNode
  materializedBloks {
    ...ListMaterializedBlok
  }
}
    ${ListMaterializedBlokFragmentDoc}`;
export const ListScheduleFragmentDoc = gql`
    fragment ListSchedule on Schedule {
  id
  name
  enabled
  policy
  cron
  intervalSeconds
  timezone
  consecutiveFailures
  lastError
  action {
    id
    name
  }
  agent {
    id
    name
  }
  nextRun {
    id
    notBefore
    latestEventKind
    isDone
  }
  description
  runCount
  lastRunAt
  lastErrorAt
  exhausted
  endsAt
  maxRuns
}
    `;
export const DetailScheduleFragmentDoc = gql`
    fragment DetailSchedule on Schedule {
  ...ListSchedule
  args
  interface
  ephemeralRuns
  overlap
  catchUp
  lastFiredAt
  upcoming(count: 5)
  wireKey
  wiregram {
    id
    name
  }
  createdAt
  updatedAt
  caller {
    id
    user {
      id
      sub
    }
  }
  runs(limit: 24) {
    ...ListTask
  }
}
    ${ListScheduleFragmentDoc}
${ListTaskFragmentDoc}`;
export const ListTriggerFragmentDoc = gql`
    fragment ListTrigger on Trigger {
  id
  name
  enabled
  policy
  identifier
  kind
  port
  conditions
  consecutiveFailures
  lastError
  action {
    id
    name
  }
  agent {
    id
    name
  }
  description
  runCount
  lastRunAt
  lastErrorAt
  exhausted
  endsAt
  maxRuns
  debounceSeconds
}
    `;
export const ListFiringFragmentDoc = gql`
    fragment ListFiring on Firing {
  id
  outcome
  reason
  replay
  createdAt
  trigger {
    id
    name
  }
  signal {
    id
    identifier
    object
    kind
    occurredAt
    receivedAt
  }
  task {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export const DetailTriggerFragmentDoc = gql`
    fragment DetailTrigger on Trigger {
  ...ListTrigger
  args
  interface
  lastFiredAt
  createdAt
  updatedAt
  caller {
    id
    user {
      id
      sub
    }
  }
  wireKey
  wiregram {
    id
    name
  }
  firings(limit: 24) {
    ...ListFiring
  }
}
    ${ListTriggerFragmentDoc}
${ListFiringFragmentDoc}`;
export const ListSignalFragmentDoc = gql`
    fragment ListSignal on Signal {
  id
  identifier
  kind
  object
  serviceName
  service {
    id
    name
  }
  descriptors
  occurredAt
  receivedAt
  processedAt
  causingTask {
    id
    action {
      id
      name
    }
  }
  runs {
    id
    action {
      id
      name
    }
    trigger {
      id
      name
    }
  }
}
    `;
export const DetailSignalFragmentDoc = gql`
    fragment DetailSignal on Signal {
  ...ListSignal
  firings {
    ...ListFiring
  }
}
    ${ListSignalFragmentDoc}
${ListFiringFragmentDoc}`;
export const ListWiregramFragmentDoc = gql`
    fragment ListWiregram on Wiregram {
  id
  key
  name
  description
  updatedAt
}
    `;
export const DetailWiregramFragmentDoc = gql`
    fragment DetailWiregram on Wiregram {
  ...ListWiregram
  document
  createdAt
  caller {
    id
    user {
      id
      sub
    }
  }
  schedules {
    ...ListSchedule
  }
  triggers {
    ...ListTrigger
  }
}
    ${ListWiregramFragmentDoc}
${ListScheduleFragmentDoc}
${ListTriggerFragmentDoc}`;
export const ListServiceFragmentDoc = gql`
    fragment ListService on Service {
  id
  name
  identifier
  description
  signals {
    id
  }
  structures {
    id: identifier
  }
}
    `;
export const SignalDeclarationFragmentDoc = gql`
    fragment SignalDeclaration on SignalDeclaration {
  id
  identifier
  kind
  service {
    id
    name
  }
  description
  descriptorKeys
}
    `;
export const DetailServiceFragmentDoc = gql`
    fragment DetailService on Service {
  id
  name
  identifier
  description
  signals {
    ...SignalDeclaration
    triggers {
      id
      name
    }
  }
  structures {
    id: identifier
    identifier
    label
    description
    descriptors {
      id
      key
      type
      description
    }
  }
}
    ${SignalDeclarationFragmentDoc}`;
export const DetailFiringFragmentDoc = gql`
    fragment DetailFiring on Firing {
  ...ListFiring
  trigger {
    id
    name
    action {
      id
      name
    }
  }
  signal {
    id
    serviceName
    descriptors
  }
}
    ${ListFiringFragmentDoc}`;
export const RuleChangeFragmentDoc = gql`
    fragment RuleChange on RuleChange {
  id
  name
  enabled
  consecutiveFailures
  lastError
  runCount
  lastFiredAt
  updatedAt
}
    `;
export const SignalChangeFragmentDoc = gql`
    fragment SignalChange on SignalChange {
  id
  service
  kind
  identifier
  object
  receivedAt
  processedAt
  fired
}
    `;
export const ListBlokFragmentDoc = gql`
    fragment ListBlok on Blok {
  id
  name
  pinned
  description
  context
  hash
  hasLogo
  provided
  origin
  originHash
  app {
    id
    identifier
  }
}
    `;
export const OpenableBlokFragmentDoc = gql`
    fragment OpenableBlok on MaterializedBlok {
  id
  name
  description
  declaredBy {
    id
    name
    connected
  }
  blok {
    id
    name
    description
    args {
      key
      identifier
      kind
      nullable
    }
  }
}
    `;
export const BlokEditorPortMatchLeafFragmentDoc = gql`
    fragment BlokEditorPortMatchLeaf on PortMatch {
  at
  key
  kind
  identifier
  nullable
  dimension
}
    `;
export const BlokEditorPortMatchFragmentDoc = gql`
    fragment BlokEditorPortMatch on PortMatch {
  ...BlokEditorPortMatchLeaf
  children {
    ...BlokEditorPortMatchLeaf
    children {
      ...BlokEditorPortMatchLeaf
      children {
        key
      }
    }
  }
}
    ${BlokEditorPortMatchLeafFragmentDoc}`;
export const BlokEditorActionDependencyFragmentDoc = gql`
    fragment BlokEditorActionDependency on ActionDependency {
  key
  description
  optional
  demand {
    app
    argMatches {
      ...BlokEditorPortMatch
    }
    forceArgLength
    forceReturnLength
    hash
    idempotent
    key
    name
    protocols
    pure
    returnMatches {
      ...BlokEditorPortMatch
    }
    stateful
    version
  }
}
    ${BlokEditorPortMatchFragmentDoc}`;
export const BlokEditorStateDependencyFragmentDoc = gql`
    fragment BlokEditorStateDependency on StateDependency {
  key
  description
  optional
  demand {
    app
    hash
    key
    matches {
      ...BlokEditorPortMatch
    }
    protocols
  }
}
    ${BlokEditorPortMatchFragmentDoc}`;
export const BlokEditorDependencyFragmentDoc = gql`
    fragment BlokEditorDependency on BlokDependency {
  id
  key
  description
  appFilter
  versionFilter
  optional
  autoResolvable
  minViableInstances
  maxViableInstances
  actionDependencies {
    ...BlokEditorActionDependency
  }
  stateDependencies {
    ...BlokEditorStateDependency
  }
}
    ${BlokEditorActionDependencyFragmentDoc}
${BlokEditorStateDependencyFragmentDoc}`;
export const BlokEditorFragmentDoc = gql`
    fragment BlokEditor on Blok {
  id
  name
  description
  context
  provided
  head {
    id
    number
  }
  componentTree
  vocab
  catalogs
  demo {
    deps
    args
    task
    queries
    subscriptions
  }
  args {
    ...ArgPort
  }
  dependencies {
    ...BlokEditorDependency
  }
}
    ${ArgPortFragmentDoc}
${BlokEditorDependencyFragmentDoc}`;
export const BlokRevisionListItemFragmentDoc = gql`
    fragment BlokRevisionListItem on BlokRevision {
  id
  number
  message
  createdAt
  hash
  author {
    sub
  }
  task {
    id
  }
  parent {
    id
  }
}
    `;
export const BlokDiagnosticFragmentDoc = gql`
    fragment BlokDiagnostic on Diagnostic {
  level
  code
  message
  path
}
    `;
export const BlokFragmentDoc = gql`
    fragment Blok on Blok {
  id
  name
  pinned
  description
  origin
  originHash
  provided
  head {
    id
    number
  }
  app {
    id
    identifier
  }
  providers {
    id
    name
    connected
  }
  materializedBloks {
    ...ListMaterializedBlok
  }
  dependencies {
    id
    key
    description
  }
  module {
    id
    name
    description
    isRegistered
  }
  context
  hasLogo
  hash
  forModel
  forNode
  componentTree
  vocab
  catalogs
  resolvedLocals {
    ...ResolvedBlokLocal
  }
  demo {
    deps
    args
    task
    queries
    subscriptions
  }
  queries {
    key
    service
    document
    variables {
      ...BlokArgument
    }
    poll
    more
  }
  subscriptions {
    key
    service
    document
    variables {
      ...BlokArgument
    }
    keep
    history
  }
  args {
    ...ArgPort
  }
  returns {
    ...ReturnPort
  }
  diagnostics {
    ...BlokDiagnostic
  }
}
    ${ListMaterializedBlokFragmentDoc}
${ResolvedBlokLocalFragmentDoc}
${BlokArgumentFragmentDoc}
${ArgPortFragmentDoc}
${ReturnPortFragmentDoc}
${BlokDiagnosticFragmentDoc}`;
export const RemixOfFragmentDoc = gql`
    fragment RemixOf on Blok {
  id
  name
  materializedBloks(pagination: {limit: 1}) {
    id
  }
}
    `;
export const MaterializedBlokFragmentDoc = gql`
    fragment MaterializedBlok on MaterializedBlok {
  id
  name
  pinned
  isDefault
  createdAt
  declaredBy {
    id
    name
    connected
  }
  blok {
    ...Blok
    hash
    remixedFrom {
      id
      name
      declaredBy {
        id
        name
      }
    }
  }
  revision {
    id
    number
    componentTree
    vocab
    catalogs
    resolvedLocals {
      ...ResolvedBlokLocal
    }
    demo {
      deps
      args
      task
      queries
      subscriptions
    }
    queries {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      poll
      more
    }
    subscriptions {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      keep
      history
    }
  }
  pinnedRevision {
    id
    number
  }
  unboundDependencies
  args
  taskRole
  remixes {
    ...RemixOf
  }
  agentMappings {
    key
    agent {
      id
      name
      connected
    }
  }
}
    ${BlokFragmentDoc}
${ResolvedBlokLocalFragmentDoc}
${BlokArgumentFragmentDoc}
${RemixOfFragmentDoc}`;
export const TaskBlokFragmentDoc = gql`
    fragment TaskBlok on TaskBlok {
  role
  status
  message
  values
  decidedBy
  createdAt
  materializedBlok {
    ...MaterializedBlok
  }
}
    ${MaterializedBlokFragmentDoc}`;
export const AgentOwnBlokFragmentDoc = gql`
    fragment AgentOwnBlok on MaterializedBlok {
  id
  name
  description
  isDefault
  blok {
    id
    name
    description
    context
    hash
    hasLogo
  }
  remixes {
    ...RemixOf
  }
}
    ${RemixOfFragmentDoc}`;
export const RemixCandidateFragmentDoc = gql`
    fragment RemixCandidate on MaterializedBlok {
  id
  name
  blok {
    id
    name
    context
    hash
    hasLogo
  }
  declaredBy {
    id
    name
    connected
  }
}
    `;
export const CalendarTaskFragmentDoc = gql`
    fragment CalendarTask on Task {
  id
  reference
  isDone
  latestEventKind
  notBefore
  durationSeconds
  durationExplicit
  occupiesFrom
  occupiesUntil
  args
  action {
    id
    name
  }
  agent {
    id
    name
    kind
    user {
      sub
    }
  }
  bookings {
    id
    identifier
    object
    clashes {
      id
      task {
        id
      }
    }
  }
}
    `;
export const PlannableAgentFragmentDoc = gql`
    fragment PlannableAgent on Agent {
  id
  name
  kind
  active
  blocked
  user {
    sub
  }
  implementations {
    id
    interface
    action {
      id
      name
      description
      args {
        key
      }
    }
  }
}
    `;
export const ResourceBookingFragmentDoc = gql`
    fragment ResourceBooking on Booking {
  id
  identifier
  object
  start
  end
  clashes {
    id
  }
  task {
    id
    isDone
    latestEventKind
    action {
      id
      name
    }
    agent {
      id
      name
      kind
      user {
        sub
      }
    }
  }
}
    `;
export const CalendarRunFragmentDoc = gql`
    fragment CalendarRun on Task {
  id
  createdAt
  finishedAt
  isDone
  latestEventKind
  notBefore
  action {
    id
    name
  }
  caller {
    id
    user {
      sub
    }
  }
}
    `;
export const ClientFragmentDoc = gql`
    fragment Client on Client {
  id
  clientId
}
    `;
export const ListClientFragmentDoc = gql`
    fragment ListClient on Client {
  id
  clientId
  release {
    id
    version
    app {
      id
      identifier
    }
  }
}
    `;
export const MediaUploadGrantFragmentDoc = gql`
    fragment MediaUploadGrant on MediaUploadGrant {
  accessKey
  secretKey
  sessionToken
  path
  key
  bucket
  expiresIn
  maxBytes
  store
}
    `;
export const AssetUploadGrantFragmentDoc = gql`
    fragment AssetUploadGrant on AssetUploadGrant {
  accessKey
  secretKey
  sessionToken
  path
  key
  bucket
  region
  expiresIn
  maxBytes
  store
}
    `;
export const KulisseAccessGrantFragmentDoc = gql`
    fragment KulisseAccessGrant on KulisseAccessGrant {
  accessKey
  secretKey
  sessionToken
  expiresIn
  region
  path
  key
  bucket
}
    `;
export const MediaAccessGrantFragmentDoc = gql`
    fragment MediaAccessGrant on MediaAccessGrant {
  accessKey
  secretKey
  sessionToken
  expiresIn
  region
  path
  key
  bucket
}
    `;
export const MediaStoreFragmentDoc = gql`
    fragment MediaStore on MediaStore {
  id
  key
  bucket
}
    `;
export const DetailDependencyFragmentDoc = gql`
    fragment DetailDependency on Dependency {
  id
  key
  appFilter
  versionFilter
  autoResolvable
}
    `;
export const ListDependencyFragmentDoc = gql`
    fragment ListDependency on Dependency {
  id
  key
  description
  appFilter
  versionFilter
  autoResolvable
  optional
  minViableInstances
  maxViableInstances
  singular
}
    `;
export const DependencyTreeNodeFragmentDoc = gql`
    fragment DependencyTreeNode on ResolvedAgentDependency {
  key
  unmet
  dependency {
    ...ListDependency
  }
}
    ${ListDependencyFragmentDoc}`;
export const ListAgentFragmentDoc = gql`
    fragment ListAgent on Agent {
  id
  ...AgentLogo
  kind
  active
  connected
  name
  lastSeen
  pinned
  blocked
  supervisor
  client {
    clientId
  }
  user {
    sub
  }
  app {
    identifier
  }
  release {
    version
  }
  device {
    id
    deviceId
  }
  user {
    sub
  }
}
    ${AgentLogoFragmentDoc}`;
export const DependencyTreeBindingFragmentDoc = gql`
    fragment DependencyTreeBinding on ImplementationMapping {
  key
  implementation {
    id
    interface
    action {
      id
      name
    }
  }
}
    `;
export const DependencyTreeLevel4FragmentDoc = gql`
    fragment DependencyTreeLevel4 on ResolvedAgentDependency {
  ...DependencyTreeNode
  mappedAgents {
    agentId
    agent {
      ...ListAgent
    }
    mappedImplementations {
      ...DependencyTreeBinding
    }
  }
}
    ${DependencyTreeNodeFragmentDoc}
${ListAgentFragmentDoc}
${DependencyTreeBindingFragmentDoc}`;
export const DependencyTreeLevel3FragmentDoc = gql`
    fragment DependencyTreeLevel3 on ResolvedAgentDependency {
  ...DependencyTreeNode
  mappedAgents {
    agentId
    agent {
      ...ListAgent
    }
    mappedImplementations {
      ...DependencyTreeBinding
      resolvedDependencies {
        ...DependencyTreeLevel4
      }
    }
  }
}
    ${DependencyTreeNodeFragmentDoc}
${ListAgentFragmentDoc}
${DependencyTreeBindingFragmentDoc}
${DependencyTreeLevel4FragmentDoc}`;
export const DependencyTreeLevel2FragmentDoc = gql`
    fragment DependencyTreeLevel2 on ResolvedAgentDependency {
  ...DependencyTreeNode
  mappedAgents {
    agentId
    agent {
      ...ListAgent
    }
    mappedImplementations {
      ...DependencyTreeBinding
      resolvedDependencies {
        ...DependencyTreeLevel3
      }
    }
  }
}
    ${DependencyTreeNodeFragmentDoc}
${ListAgentFragmentDoc}
${DependencyTreeBindingFragmentDoc}
${DependencyTreeLevel3FragmentDoc}`;
export const DependencyTreeLevel1FragmentDoc = gql`
    fragment DependencyTreeLevel1 on ResolvedAgentDependency {
  ...DependencyTreeNode
  mappedAgents {
    agentId
    agent {
      ...ListAgent
    }
    mappedImplementations {
      ...DependencyTreeBinding
      resolvedDependencies {
        ...DependencyTreeLevel2
      }
    }
  }
}
    ${DependencyTreeNodeFragmentDoc}
${ListAgentFragmentDoc}
${DependencyTreeBindingFragmentDoc}
${DependencyTreeLevel2FragmentDoc}`;
export const DependencyTreeRootFragmentDoc = gql`
    fragment DependencyTreeRoot on ResolvedAgentDependency {
  ...DependencyTreeNode
  mappedAgents {
    agentId
    agent {
      ...ListAgent
    }
    mappedImplementations {
      ...DependencyTreeBinding
      resolvedDependencies {
        ...DependencyTreeLevel1
      }
    }
  }
}
    ${DependencyTreeNodeFragmentDoc}
${ListAgentFragmentDoc}
${DependencyTreeBindingFragmentDoc}
${DependencyTreeLevel1FragmentDoc}`;
export const ImplementationFitFragmentDoc = gql`
    fragment ImplementationFit on ImplementationFit {
  port
  callJson
  source
  compiledPath
}
    `;
export const RunOnImplementationFragmentDoc = gql`
    fragment RunOnImplementation on Implementation {
  id
  interface
  fits {
    ...ImplementationFit
  }
  action {
    id
    name
  }
  agent {
    id
    name
    kind
    active
    connected
    hardware {
      ...AgentHardware
    }
  }
}
    ${ImplementationFitFragmentDoc}
${AgentHardwareFragmentDoc}`;
export const ReplyerImplementationFragmentDoc = gql`
    fragment ReplyerImplementation on Implementation {
  id
  interface
  agent {
    id
    name
    kind
    active
    connected
    app {
      identifier
    }
    release {
      version
    }
    device {
      deviceId
    }
  }
}
    `;
export const HoverImplementationFragmentDoc = gql`
    fragment HoverImplementation on Implementation {
  id
  interface
  execution
  effects
  action {
    id
    name
    description
    kind
    stateful
    app {
      identifier
    }
    args {
      key
      label
      kind
      nullable
      default
    }
  }
  agent {
    id
    name
    active
    connected
  }
}
    `;
export const InstallerImplementationFragmentDoc = gql`
    fragment InstallerImplementation on Implementation {
  id
  interface
  action {
    id
    name
    args {
      key
      nullable
    }
  }
  agent {
    id
    name
    active
    connected
    app {
      identifier
    }
    device {
      id
      deviceId
    }
    user {
      sub
    }
  }
}
    `;
export const MemoryShelveFragmentDoc = gql`
    fragment MemoryShelve on MemoryShelve {
  agent {
    name
  }
  id
  name
  drawers {
    id
    label
    description
    resourceId
  }
}
    `;
export const ListMemoryShelveFragmentDoc = gql`
    fragment ListMemoryShelve on MemoryShelve {
  agent {
    name
  }
  id
  name
}
    `;
export const PlacementFragmentDoc = gql`
    fragment Placement on Placement {
  id
  name
  agent {
    id
  }
  affineMatrix
}
    `;
export const ListPlacementFragmentDoc = gql`
    fragment ListPlacement on Placement {
  id
  name
  affineMatrix
}
    `;
export const ProbeFragmentDoc = gql`
    fragment Probe on Probe {
  id
  agent
  action
  implementation
  interface
  reference
  kind
  seq
  isDone
  returns
  error
  createdAt
}
    `;
export const ProbeEventFragmentDoc = gql`
    fragment ProbeEvent on ProbeEvent {
  probe
  kind
  seq
  message
  progress
  returns
  createdAt
}
    `;
export const ProbeStatsFragmentDoc = gql`
    fragment ProbeStats on ProbeStats {
  totalLive
  myInflight
  maxInflight
}
    `;
export const ImplementationInteractionFragmentDoc = gql`
    fragment ImplementationInteraction on ImplementationInteraction {
  id
  key
  role
  description
  blok {
    id
    context
    heldByAction
    componentTree
    vocab
    catalogs
    args {
      key
      kind
      label
      nullable
      identifier
    }
    returns {
      key
      kind
      label
      nullable
      identifier
    }
    resolvedLocals {
      ...ResolvedBlokLocal
    }
    demo {
      deps
      args
      task
      queries
      subscriptions
    }
    queries {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      poll
      more
    }
    subscriptions {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      keep
      history
    }
  }
}
    ${ResolvedBlokLocalFragmentDoc}
${BlokArgumentFragmentDoc}`;
export const EstimatedRuntimeFragmentDoc = gql`
    fragment EstimatedRuntime on EstimatedRuntime {
  callJson
  source
  uiCallJson
  uiSource
}
    `;
export const PortGroupFragmentDoc = gql`
    fragment PortGroup on PortGroup {
  key
  title
  description
  effects {
    ...PortEffect
  }
  ports
}
    ${PortEffectFragmentDoc}`;
export const PortsFragmentDoc = gql`
    fragment Ports on Action {
  args {
    ...ArgPort
  }
  returns {
    ...ReturnPort
  }
  portGroups {
    ...PortGroup
  }
}
    ${ArgPortFragmentDoc}
${ReturnPortFragmentDoc}
${PortGroupFragmentDoc}`;
export const GraphNodeActionFragmentDoc = gql`
    fragment GraphNodeAction on Action {
  name
  description
  kind
  hash
  id
  stateful
  collections {
    id
    name
  }
  ...Ports
  protocols {
    name
  }
  app {
    identifier
  }
}
    ${PortsFragmentDoc}`;
export const MinimalImplementationFragmentDoc = gql`
    fragment MinimalImplementation on Implementation {
  id
  interface
  dependencies {
    key
  }
  estimatedRuntime {
    ...EstimatedRuntime
  }
  fits {
    ...ImplementationFit
  }
  agent {
    id
    name
    kind
    active
    hardware {
      ...AgentHardware
    }
  }
}
    ${EstimatedRuntimeFragmentDoc}
${ImplementationFitFragmentDoc}
${AgentHardwareFragmentDoc}`;
export const DetailActionFragmentDoc = gql`
    fragment DetailAction on Action {
  ...GraphNodeAction
  logo {
    ...BlokLogo
  }
  implementations {
    ...MinimalImplementation
  }
  key
  version
  app {
    identifier
  }
  hash
  allowProbe
}
    ${GraphNodeActionFragmentDoc}
${BlokLogoFragmentDoc}
${MinimalImplementationFragmentDoc}`;
export const PostmanTaskFragmentDoc = gql`
    fragment PostmanTask on Task {
  id
  policy
  latestEventKind
  latestProgress
  latestMessage
  latestReturns
  args
  reference
  isDone
  events(ordering: {createdAt: DESC}) {
    ...TaskEvent
  }
  action {
    hash
    id
    key
    name
    stateful
    ...Ports
  }
  agent {
    id
    kind
    user {
      sub
    }
  }
  dependencyMethod
  dependency
  dependencies
  implementation {
    id
    interface
    higherOrderFor {
      id
      action {
        id
        key
      }
    }
  }
  createdAt
  finishedAt
}
    ${TaskEventFragmentDoc}
${PortsFragmentDoc}`;
export const DetailImplementationFragmentDoc = gql`
    fragment DetailImplementation on Implementation {
  id
  name
  interface
  execution
  dynamicAsks
  dynamicCalls
  dynamicInforms
  interactions {
    ...ImplementationInteraction
  }
  effects
  codeHash
  needsToken
  provenanceAudience
  params
  higherOrderConfig
  estimatedRuntime {
    ...EstimatedRuntime
  }
  fits {
    ...ImplementationFit
  }
  action {
    ...DetailAction
  }
  agent {
    id
    name
    hardware {
      ...AgentHardware
    }
    active
    connected
    blocked
    kind
    lastSeen
    hash
    app {
      identifier
    }
    client {
      id
    }
  }
  dependencies {
    ...ListDependency
  }
  manipulates {
    id
    interface
    definition {
      name
    }
  }
  resolutions {
    id
    name
    resolvedAt
  }
  higherOrderFor {
    id
    interface
    name
  }
  lowerOrderImplementations {
    id
    interface
    name
  }
  tests {
    id
    interface
    name
  }
  myLatestTask {
    ...PostmanTask
  }
}
    ${ImplementationInteractionFragmentDoc}
${EstimatedRuntimeFragmentDoc}
${ImplementationFitFragmentDoc}
${DetailActionFragmentDoc}
${AgentHardwareFragmentDoc}
${ListDependencyFragmentDoc}
${PostmanTaskFragmentDoc}`;
export const ResolutionFragmentDoc = gql`
    fragment Resolution on Resolution {
  id
  name
  implementation {
    ...DetailImplementation
  }
  resolvedDependencies {
    id
    key
    dependency {
      id
      key
      description
    }
    implementation {
      id
      name
      interface
      agent {
        id
        name
      }
    }
    downStreamResolution {
      id
      name
      resolvedDependencies {
        id
        key
        implementation {
          id
          name
          interface
          agent {
            id
            name
          }
        }
        dependency {
          id
          key
          description
        }
        downStreamResolution {
          id
          name
          resolvedDependencies {
            id
            key
            implementation {
              id
              name
              interface
              agent {
                id
                name
              }
            }
            dependency {
              id
              key
              description
            }
            downStreamResolution {
              id
              name
            }
          }
        }
      }
    }
  }
}
    ${DetailImplementationFragmentDoc}`;
export const ListResolutionFragmentDoc = gql`
    fragment ListResolution on Resolution {
  id
  name
  resolvedAt
  creator {
    sub
  }
}
    `;
export const SessionFragmentDoc = gql`
    fragment Session on Session {
  id
  agent {
    id
    name
  }
  snapshots {
    id
    value
    timestamp
  }
  startedAt
}
    `;
export const ShortcutBindingFragmentDoc = gql`
    fragment ShortcutBinding on ShortcutBinding {
  id
  app
  client
  device
  createdAt
  user {
    id
    sub
  }
  boundBy {
    id
    sub
  }
}
    `;
export const ShortcutFragmentDoc = gql`
    fragment Shortcut on Shortcut {
  id
  name
  description
  action {
    ...DetailAction
  }
  interface
  agent {
    id
    name
    kind
    active
  }
  bindNumber
  savedArgs
  args {
    ...ArgPort
  }
  returns {
    ...ReturnPort
  }
  allowQuick
  pinned
  bindings {
    ...ShortcutBinding
  }
}
    ${DetailActionFragmentDoc}
${ArgPortFragmentDoc}
${ReturnPortFragmentDoc}
${ShortcutBindingFragmentDoc}`;
export const ListShortcutFragmentDoc = gql`
    fragment ListShortcut on Shortcut {
  id
  name
  description
  action {
    id
    assignable
    stateful
    implementations {
      id
      interface
      agent {
        id
        kind
        active
      }
    }
    logo {
      ...BlokLogo
    }
  }
  interface
  agent {
    id
    name
    kind
    active
  }
  bindNumber
  savedArgs
  args {
    ...ArgPort
  }
  returns {
    ...ReturnPort
  }
  allowQuick
  pinned
}
    ${BlokLogoFragmentDoc}
${ArgPortFragmentDoc}
${ReturnPortFragmentDoc}`;
export const ShortcutPinFragmentDoc = gql`
    fragment ShortcutPin on Shortcut {
  id
  pinned
}
    `;
export const SpacePlacementFragmentDoc = gql`
    fragment SpacePlacement on Placement {
  id
  name
  role
  agent {
    id
    name
    connected
  }
  affineMatrix
}
    `;
export const SpaceFragmentDoc = gql`
    fragment Space on Space {
  id
  name
  reference
  placements {
    ...SpacePlacement
  }
}
    ${SpacePlacementFragmentDoc}`;
export const ListSpaceFragmentDoc = gql`
    fragment ListSpace on Space {
  id
  name
  reference
}
    `;
export const StateEventFragmentDoc = gql`
    fragment StateEvent on State {
  id
  updatedAt
}
    `;
export const PatchFragmentDoc = gql`
    fragment Patch on Patch {
  id
  ops {
    op
    path
    value
  }
  interface
  timestamp
  globalFutureRevision
}
    `;
export const StatePatchEventFragmentDoc = gql`
    fragment StatePatchEvent on StatePatchEvent {
  stateId
  agentId
  ops {
    op
    path
    value
  }
  globalRevision
  sessionId
  timestamp
  interface
}
    `;
export const StateSnapshotEventFragmentDoc = gql`
    fragment StateSnapshotEvent on StateSnapshotEvent {
  stateId
  agentId
  interface
  value
  globalRevision
  sessionId
  timestamp
}
    `;
export const AgentSnapshotEventFragmentDoc = gql`
    fragment AgentSnapshotEvent on AgentSnapshotEvent {
  agentId
  values
  globalRevision
  sessionId
  timestamp
}
    `;
export const ListStateFragmentDoc = gql`
    fragment ListState on State {
  id
  interface
  key
  appIdentifier
  updatedAt
  agent {
    id
    name
    connected
  }
  definition {
    name
  }
}
    `;
export const ListPortUsageFragmentDoc = gql`
    fragment ListPortUsage on PortUsage {
  portKey
  index
  keyPath
  modifiers
  action {
    id
    name
    description
  }
}
    `;
export const ListOutputStructureUsageFragmentDoc = gql`
    fragment ListOutputStructureUsage on PortUsage {
  ...ListPortUsage
}
    ${ListPortUsageFragmentDoc}`;
export const ListInputStructureUsageFragmentDoc = gql`
    fragment ListInputStructureUsage on PortUsage {
  ...ListPortUsage
}
    ${ListPortUsageFragmentDoc}`;
export const StructureFragmentDoc = gql`
    fragment Structure on Structure {
  id: identifier
  identifier
  key
  label
  description
  package {
    key
  }
  service {
    id
    name
  }
  descriptors {
    id
    key
    type
    description
  }
  signals {
    ...SignalDeclaration
  }
  outputUsages {
    ...ListOutputStructureUsage
  }
  inputUsages {
    ...ListInputStructureUsage
  }
}
    ${SignalDeclarationFragmentDoc}
${ListOutputStructureUsageFragmentDoc}
${ListInputStructureUsageFragmentDoc}`;
export const ListOutputInterfaceUsageFragmentDoc = gql`
    fragment ListOutputInterfaceUsage on PortUsage {
  ...ListPortUsage
}
    ${ListPortUsageFragmentDoc}`;
export const ListInputInterfaceUsageFragmentDoc = gql`
    fragment ListInputInterfaceUsage on PortUsage {
  ...ListPortUsage
}
    ${ListPortUsageFragmentDoc}`;
export const InterfaceFragmentDoc = gql`
    fragment Interface on Interface {
  id: identifier
  identifier
  key
  package {
    key
  }
  outputUsages {
    ...ListOutputInterfaceUsage
  }
  inputUsages {
    ...ListInputInterfaceUsage
  }
}
    ${ListOutputInterfaceUsageFragmentDoc}
${ListInputInterfaceUsageFragmentDoc}`;
export const ListStructureFragmentDoc = gql`
    fragment ListStructure on Structure {
  id: identifier
  identifier
  key
  label
  description
  package {
    key
  }
  service {
    id
    name
  }
}
    `;
export const ListInterfaceFragmentDoc = gql`
    fragment ListInterface on Interface {
  id: identifier
  identifier
  key
  package {
    key
  }
}
    `;
export const StructurePackageFragmentDoc = gql`
    fragment StructurePackage on StructurePackage {
  id: key
  key
  service {
    id
    name
  }
  structures {
    ...ListStructure
  }
  interfaces {
    ...ListInterface
  }
}
    ${ListStructureFragmentDoc}
${ListInterfaceFragmentDoc}`;
export const ListStructurePackageFragmentDoc = gql`
    fragment ListStructurePackage on StructurePackage {
  id: key
  key
  service {
    id
    name
  }
  structures {
    id: identifier
  }
  interfaces {
    id: identifier
  }
}
    `;
export const LiveTaskFragmentDoc = gql`
    fragment LiveTask on Task {
  id
  notBefore
  remindBeforeSeconds
  latestEventKind
  latestProgress
  latestMessage
  latestReturns
  args
  reference
  isDone
  events(ordering: {createdAt: DESC}, pagination: {limit: 25}) {
    ...TaskEvent
  }
  action {
    hash
    id
    name
    stateful
    args {
      key
      kind
      identifier
    }
  }
  agent {
    id
  }
  dependencyMethod
  dependency
  dependencies
  implementation {
    id
    interface
    higherOrderFor {
      id
      action {
        id
        key
      }
    }
  }
  createdAt
  finishedAt
}
    ${TaskEventFragmentDoc}`;
export const PastTaskFragmentDoc = gql`
    fragment PastTask on Task {
  id
  createdAt
  implementation {
    id
  }
  events(ordering: {createdAt: DESC}) {
    id
    kind
    progress
    message
    returns
    createdAt
  }
}
    `;
export const MinimalTaskFragmentDoc = gql`
    fragment MinimalTask on Task {
  id
  reference
  latestEventKind
  isDone
  createdAt
  action {
    id
    name
  }
  implementation {
    id
    interface
    agent {
      name
    }
  }
}
    `;
export const NoChildrenDetailTaskFragmentDoc = gql`
    fragment NoChildrenDetailTask on Task {
  ...PostmanTask
  parent {
    id
  }
  finishedAt
  implementation {
    agent {
      client {
        clientId
        device {
          deviceId
        }
      }
      name
    }
  }
}
    ${PostmanTaskFragmentDoc}`;
export const ChildTaskFragmentDoc = gql`
    fragment ChildTask on Task {
  id
  reference
  latestEventKind
  latestProgress
  latestMessage
  latestReturns
  args
  isDone
  createdAt
  finishedAt
  parentStep
  callKey
  events(ordering: {createdAt: DESC}) {
    ...TaskEvent
  }
  action {
    hash
    id
    name
    stateful
    args {
      key
      kind
      identifier
    }
  }
  agent {
    id
  }
  dependencyMethod
  dependency
  dependencies
  implementation {
    id
    interface
    higherOrderFor {
      id
      action {
        id
        key
      }
    }
  }
}
    ${TaskEventFragmentDoc}`;
export const FrozenBindingFragmentDoc = gql`
    fragment FrozenBinding on ResolvedAgentDependency {
  key
  mappedAgents {
    agentId
    agent {
      id
      name
      placements(pagination: {limit: 1}, ordering: {createdAt: DESC}) {
        ...AgentPlacement
      }
    }
  }
}
    ${AgentPlacementFragmentDoc}`;
export const DetailTaskFragmentDoc = gql`
    fragment DetailTask on Task {
  deadmanSeconds
  deadmanArmed
  ...PostmanTask
  schedule {
    id
    name
  }
  trigger {
    id
    name
  }
  signal {
    id
    identifier
    object
    kind
  }
  children {
    ...ChildTask
  }
  parent {
    id
  }
  root {
    id
  }
  caller {
    id
    user {
      sub
    }
    client {
      clientId
    }
  }
  space {
    id
    name
  }
  resolution {
    id
    name
  }
  heldLocks {
    id
    key
  }
  capture
  notBefore
  finishedAt
  implementation {
    execution
    effects
    agent {
      id
      client {
        clientId
        device {
          deviceId
        }
      }
      name
      placements(pagination: {limit: 1}, ordering: {createdAt: DESC}) {
        ...AgentPlacement
      }
    }
    dependencies {
      id
      key
      appFilter
      versionFilter
      autoResolvable
      actionDependencies {
        key
      }
    }
  }
  resolvedDependencies {
    key
    values
    mappedAgents {
      agent {
        id
        name
        placements(pagination: {limit: 1}, ordering: {createdAt: DESC}) {
          ...AgentPlacement
        }
      }
      mappedImplementations {
        key
        implementation {
          id
        }
        resolvedDependencies {
          ...FrozenBinding
          mappedAgents {
            mappedImplementations {
              key
              resolvedDependencies {
                ...FrozenBinding
                mappedAgents {
                  mappedImplementations {
                    key
                    resolvedDependencies {
                      ...FrozenBinding
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
    ${PostmanTaskFragmentDoc}
${ChildTaskFragmentDoc}
${AgentPlacementFragmentDoc}
${FrozenBindingFragmentDoc}`;
export const TaskChangeFragmentDoc = gql`
    fragment TaskChange on TaskChange {
  id
  reference
  isDone
  latestEventKind
  latestInstructKind
  action
  implementation
  agent
  root
  parent
  createdAt
  updatedAt
  finishedAt
}
    `;
export const TaskEventChangeFragmentDoc = gql`
    fragment TaskEventChange on TaskEventChange {
  id
  task
  taskSeq
  kind
  message
  progress
  returns
  value
  createdAt
}
    `;
export const TaskChangeEventFragmentDoc = gql`
    fragment TaskChangeEvent on TaskChangeEvent {
  create {
    ...TaskChange
  }
  event {
    ...TaskEventChange
  }
}
    ${TaskChangeFragmentDoc}
${TaskEventChangeFragmentDoc}`;
export const ChildTaskEventFragmentDoc = gql`
    fragment ChildTaskEvent on ChildTaskEvent {
  create {
    ...TaskChange
  }
  update {
    ...TaskChange
  }
}
    ${TaskChangeFragmentDoc}`;
export const HoverTaskFragmentDoc = gql`
    fragment HoverTask on Task {
  id
  reference
  latestEventKind
  isDone
  createdAt
  finishedAt
  action {
    id
    name
  }
  implementation {
    id
    interface
    agent {
      id
      name
    }
  }
  events(pagination: {limit: 5}) {
    id
    kind
    progress
    message
    createdAt
  }
}
    `;
export const InboxTaskFragmentDoc = gql`
    fragment InboxTask on Task {
  id
  createdAt
  notBefore
  remindedAt
  finishedAt
  isDone
  latestEventKind
  latestMessage
  latestProgress
  args
  action {
    id
    key
    name
    logo {
      ...BlokLogo
    }
    returns {
      key
      kind
      label
      identifier
    }
  }
  implementation {
    id
    interface
  }
  agent {
    id
  }
  caller {
    id
    user {
      id
      sub
    }
  }
}
    ${BlokLogoFragmentDoc}`;
export const TestResultFragmentDoc = gql`
    fragment TestResult on TestResult {
  id
  implementation {
    id
    interface
    agent {
      name
    }
  }
  tester {
    id
    interface
    agent {
      name
    }
  }
  case {
    id
  }
  passed
}
    `;
export const ListTestResultFragmentDoc = gql`
    fragment ListTestResult on TestResult {
  ...TestResult
}
    ${TestResultFragmentDoc}`;
export const TestCaseFragmentDoc = gql`
    fragment TestCase on TestCase {
  id
  name
  description
  results {
    ...ListTestResult
  }
  tester {
    hash
  }
}
    ${ListTestResultFragmentDoc}`;
export const ListTestCaseFragmentDoc = gql`
    fragment ListTestCase on TestCase {
  ...TestCase
}
    ${TestCaseFragmentDoc}`;
export const ToolboxFragmentDoc = gql`
    fragment Toolbox on Toolbox {
  id
  name
  description
}
    `;
export const ListToolboxFragmentDoc = gql`
    fragment ListToolbox on Toolbox {
  id
  name
  description
}
    `;
export const CatalogPropFragmentDoc = gql`
    fragment CatalogProp on CatalogProp {
  key
  port {
    kind
    tree
  }
  required
  description
  since
}
    `;
export const CatalogComponentFragmentDoc = gql`
    fragment CatalogComponent on CatalogComponent {
  name
  description
  acceptsChildren
  context
  childrenContext
  downstreamOf
  notDownstreamOf
  props {
    ...CatalogProp
  }
}
    ${CatalogPropFragmentDoc}`;
export const CatalogArgumentFragmentDoc = gql`
    fragment CatalogArgument on CatalogArgument {
  key
  port {
    kind
    tree
  }
  required
  description
}
    `;
export const CatalogOperationFragmentDoc = gql`
    fragment CatalogOperation on CatalogOperation {
  name
  description
  returns {
    kind
    tree
  }
  arguments {
    ...CatalogArgument
  }
}
    ${CatalogArgumentFragmentDoc}`;
export const ModuleFragmentDoc = gql`
    fragment Module on Module {
  id
  name
  description
  isRegistered
  catalogs
  components {
    ...CatalogComponent
  }
  operations {
    ...CatalogOperation
  }
}
    ${CatalogComponentFragmentDoc}
${CatalogOperationFragmentDoc}`;
export const ListModuleFragmentDoc = gql`
    fragment ListModule on Module {
  id
  name
  isRegistered
}
    `;
export const ActionAllowanceFragmentDoc = gql`
    fragment ActionAllowance on ActionAllowance {
  id
  key
  askerKey
  createdAt
  app {
    id
    identifier
  }
  action {
    id
    name
  }
  asker {
    id
    name
  }
}
    `;
export const ImplementationStatsDocument = gql`
    query ImplementationStats($id: ID!) {
  taskStats(filters: {implementation: $id}) {
    count
  }
}
    `;

/**
 * __useImplementationStatsQuery__
 *
 * To run a query within a React component, call `useImplementationStatsQuery` and pass it any options that fit your needs.
 * When your component renders, `useImplementationStatsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useImplementationStatsQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useImplementationStatsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ImplementationStatsQuery, ImplementationStatsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ImplementationStatsQuery, ImplementationStatsQueryVariables>(ImplementationStatsDocument, options);
      }
export function useImplementationStatsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ImplementationStatsQuery, ImplementationStatsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ImplementationStatsQuery, ImplementationStatsQueryVariables>(ImplementationStatsDocument, options);
        }
export type ImplementationStatsQueryHookResult = ReturnType<typeof useImplementationStatsQuery>;
export type ImplementationStatsLazyQueryHookResult = ReturnType<typeof useImplementationStatsLazyQuery>;
export type ImplementationStatsQueryResult = Apollo.QueryResult<ImplementationStatsQuery, ImplementationStatsQueryVariables>;
export const CleanupActionsDocument = gql`
    mutation CleanupActions($actionIds: [ID!]) {
  cleanupActions(actionIds: $actionIds)
}
    `;
export type CleanupActionsMutationFn = Apollo.MutationFunction<CleanupActionsMutation, CleanupActionsMutationVariables>;

/**
 * __useCleanupActionsMutation__
 *
 * To run a mutation, you first call `useCleanupActionsMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCleanupActionsMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [cleanupActionsMutation, { data, loading, error }] = useCleanupActionsMutation({
 *   variables: {
 *      actionIds: // value for 'actionIds'
 *   },
 * });
 */
export function useCleanupActionsMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CleanupActionsMutation, CleanupActionsMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CleanupActionsMutation, CleanupActionsMutationVariables>(CleanupActionsDocument, options);
      }
export type CleanupActionsMutationHookResult = ReturnType<typeof useCleanupActionsMutation>;
export type CleanupActionsMutationResult = Apollo.MutationResult<CleanupActionsMutation>;
export type CleanupActionsMutationOptions = Apollo.BaseMutationOptions<CleanupActionsMutation, CleanupActionsMutationVariables>;
export const PinAgentDocument = gql`
    mutation PinAgent($input: PinInput!) {
  pinAgent(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type PinAgentMutationFn = Apollo.MutationFunction<PinAgentMutation, PinAgentMutationVariables>;

/**
 * __usePinAgentMutation__
 *
 * To run a mutation, you first call `usePinAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePinAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pinAgentMutation, { data, loading, error }] = usePinAgentMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function usePinAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PinAgentMutation, PinAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PinAgentMutation, PinAgentMutationVariables>(PinAgentDocument, options);
      }
export type PinAgentMutationHookResult = ReturnType<typeof usePinAgentMutation>;
export type PinAgentMutationResult = Apollo.MutationResult<PinAgentMutation>;
export type PinAgentMutationOptions = Apollo.BaseMutationOptions<PinAgentMutation, PinAgentMutationVariables>;
export const DeleteAgentDocument = gql`
    mutation DeleteAgent($id: ID!) {
  deleteAgent(input: {id: $id})
}
    `;
export type DeleteAgentMutationFn = Apollo.MutationFunction<DeleteAgentMutation, DeleteAgentMutationVariables>;

/**
 * __useDeleteAgentMutation__
 *
 * To run a mutation, you first call `useDeleteAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteAgentMutation, { data, loading, error }] = useDeleteAgentMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteAgentMutation, DeleteAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteAgentMutation, DeleteAgentMutationVariables>(DeleteAgentDocument, options);
      }
export type DeleteAgentMutationHookResult = ReturnType<typeof useDeleteAgentMutation>;
export type DeleteAgentMutationResult = Apollo.MutationResult<DeleteAgentMutation>;
export type DeleteAgentMutationOptions = Apollo.BaseMutationOptions<DeleteAgentMutation, DeleteAgentMutationVariables>;
export const EnsureAgentDocument = gql`
    mutation EnsureAgent($input: AgentInput!) {
  ensureAgent(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type EnsureAgentMutationFn = Apollo.MutationFunction<EnsureAgentMutation, EnsureAgentMutationVariables>;

/**
 * __useEnsureAgentMutation__
 *
 * To run a mutation, you first call `useEnsureAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useEnsureAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [ensureAgentMutation, { data, loading, error }] = useEnsureAgentMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useEnsureAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<EnsureAgentMutation, EnsureAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<EnsureAgentMutation, EnsureAgentMutationVariables>(EnsureAgentDocument, options);
      }
export type EnsureAgentMutationHookResult = ReturnType<typeof useEnsureAgentMutation>;
export type EnsureAgentMutationResult = Apollo.MutationResult<EnsureAgentMutation>;
export type EnsureAgentMutationOptions = Apollo.BaseMutationOptions<EnsureAgentMutation, EnsureAgentMutationVariables>;
export const ImplementAgentDocument = gql`
    mutation ImplementAgent($input: ImplementAgentInput!) {
  implementAgent(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type ImplementAgentMutationFn = Apollo.MutationFunction<ImplementAgentMutation, ImplementAgentMutationVariables>;

/**
 * __useImplementAgentMutation__
 *
 * To run a mutation, you first call `useImplementAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useImplementAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [implementAgentMutation, { data, loading, error }] = useImplementAgentMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useImplementAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ImplementAgentMutation, ImplementAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ImplementAgentMutation, ImplementAgentMutationVariables>(ImplementAgentDocument, options);
      }
export type ImplementAgentMutationHookResult = ReturnType<typeof useImplementAgentMutation>;
export type ImplementAgentMutationResult = Apollo.MutationResult<ImplementAgentMutation>;
export type ImplementAgentMutationOptions = Apollo.BaseMutationOptions<ImplementAgentMutation, ImplementAgentMutationVariables>;
export const UpdateAgentDocument = gql`
    mutation UpdateAgent($input: UpdateAgentInput!) {
  updateAgent(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type UpdateAgentMutationFn = Apollo.MutationFunction<UpdateAgentMutation, UpdateAgentMutationVariables>;

/**
 * __useUpdateAgentMutation__
 *
 * To run a mutation, you first call `useUpdateAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateAgentMutation, { data, loading, error }] = useUpdateAgentMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateAgentMutation, UpdateAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateAgentMutation, UpdateAgentMutationVariables>(UpdateAgentDocument, options);
      }
export type UpdateAgentMutationHookResult = ReturnType<typeof useUpdateAgentMutation>;
export type UpdateAgentMutationResult = Apollo.MutationResult<UpdateAgentMutation>;
export type UpdateAgentMutationOptions = Apollo.BaseMutationOptions<UpdateAgentMutation, UpdateAgentMutationVariables>;
export const BounceDocument = gql`
    mutation Bounce($input: BounceInput!) {
  bounce(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type BounceMutationFn = Apollo.MutationFunction<BounceMutation, BounceMutationVariables>;

/**
 * __useBounceMutation__
 *
 * To run a mutation, you first call `useBounceMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useBounceMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [bounceMutation, { data, loading, error }] = useBounceMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useBounceMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<BounceMutation, BounceMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<BounceMutation, BounceMutationVariables>(BounceDocument, options);
      }
export type BounceMutationHookResult = ReturnType<typeof useBounceMutation>;
export type BounceMutationResult = Apollo.MutationResult<BounceMutation>;
export type BounceMutationOptions = Apollo.BaseMutationOptions<BounceMutation, BounceMutationVariables>;
export const KickDocument = gql`
    mutation Kick($input: KickInput!) {
  kick(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type KickMutationFn = Apollo.MutationFunction<KickMutation, KickMutationVariables>;

/**
 * __useKickMutation__
 *
 * To run a mutation, you first call `useKickMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useKickMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [kickMutation, { data, loading, error }] = useKickMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useKickMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<KickMutation, KickMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<KickMutation, KickMutationVariables>(KickDocument, options);
      }
export type KickMutationHookResult = ReturnType<typeof useKickMutation>;
export type KickMutationResult = Apollo.MutationResult<KickMutation>;
export type KickMutationOptions = Apollo.BaseMutationOptions<KickMutation, KickMutationVariables>;
export const BlockDocument = gql`
    mutation Block($input: BlockInput!) {
  block(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type BlockMutationFn = Apollo.MutationFunction<BlockMutation, BlockMutationVariables>;

/**
 * __useBlockMutation__
 *
 * To run a mutation, you first call `useBlockMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useBlockMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [blockMutation, { data, loading, error }] = useBlockMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useBlockMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<BlockMutation, BlockMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<BlockMutation, BlockMutationVariables>(BlockDocument, options);
      }
export type BlockMutationHookResult = ReturnType<typeof useBlockMutation>;
export type BlockMutationResult = Apollo.MutationResult<BlockMutation>;
export type BlockMutationOptions = Apollo.BaseMutationOptions<BlockMutation, BlockMutationVariables>;
export const UnblockDocument = gql`
    mutation Unblock($input: UnblockInput!) {
  unblock(input: $input) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;
export type UnblockMutationFn = Apollo.MutationFunction<UnblockMutation, UnblockMutationVariables>;

/**
 * __useUnblockMutation__
 *
 * To run a mutation, you first call `useUnblockMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUnblockMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [unblockMutation, { data, loading, error }] = useUnblockMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUnblockMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UnblockMutation, UnblockMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UnblockMutation, UnblockMutationVariables>(UnblockDocument, options);
      }
export type UnblockMutationHookResult = ReturnType<typeof useUnblockMutation>;
export type UnblockMutationResult = Apollo.MutationResult<UnblockMutation>;
export type UnblockMutationOptions = Apollo.BaseMutationOptions<UnblockMutation, UnblockMutationVariables>;
export const CancelAgentTasksDocument = gql`
    mutation CancelAgentTasks($input: AgentTasksInput!) {
  cancelAgentTasks(input: $input) {
    id
  }
}
    `;
export type CancelAgentTasksMutationFn = Apollo.MutationFunction<CancelAgentTasksMutation, CancelAgentTasksMutationVariables>;

/**
 * __useCancelAgentTasksMutation__
 *
 * To run a mutation, you first call `useCancelAgentTasksMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCancelAgentTasksMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [cancelAgentTasksMutation, { data, loading, error }] = useCancelAgentTasksMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCancelAgentTasksMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CancelAgentTasksMutation, CancelAgentTasksMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CancelAgentTasksMutation, CancelAgentTasksMutationVariables>(CancelAgentTasksDocument, options);
      }
export type CancelAgentTasksMutationHookResult = ReturnType<typeof useCancelAgentTasksMutation>;
export type CancelAgentTasksMutationResult = Apollo.MutationResult<CancelAgentTasksMutation>;
export type CancelAgentTasksMutationOptions = Apollo.BaseMutationOptions<CancelAgentTasksMutation, CancelAgentTasksMutationVariables>;
export const InterruptAgentTasksDocument = gql`
    mutation InterruptAgentTasks($input: AgentTasksInput!) {
  interruptAgentTasks(input: $input) {
    id
  }
}
    `;
export type InterruptAgentTasksMutationFn = Apollo.MutationFunction<InterruptAgentTasksMutation, InterruptAgentTasksMutationVariables>;

/**
 * __useInterruptAgentTasksMutation__
 *
 * To run a mutation, you first call `useInterruptAgentTasksMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useInterruptAgentTasksMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [interruptAgentTasksMutation, { data, loading, error }] = useInterruptAgentTasksMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useInterruptAgentTasksMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<InterruptAgentTasksMutation, InterruptAgentTasksMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<InterruptAgentTasksMutation, InterruptAgentTasksMutationVariables>(InterruptAgentTasksDocument, options);
      }
export type InterruptAgentTasksMutationHookResult = ReturnType<typeof useInterruptAgentTasksMutation>;
export type InterruptAgentTasksMutationResult = Apollo.MutationResult<InterruptAgentTasksMutation>;
export type InterruptAgentTasksMutationOptions = Apollo.BaseMutationOptions<InterruptAgentTasksMutation, InterruptAgentTasksMutationVariables>;
export const AllowActionDocument = gql`
    mutation AllowAction($input: AllowActionInput!) {
  allowAction(input: $input) {
    ...ActionAllowance
  }
}
    ${ActionAllowanceFragmentDoc}`;
export type AllowActionMutationFn = Apollo.MutationFunction<AllowActionMutation, AllowActionMutationVariables>;

/**
 * __useAllowActionMutation__
 *
 * To run a mutation, you first call `useAllowActionMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useAllowActionMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [allowActionMutation, { data, loading, error }] = useAllowActionMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useAllowActionMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<AllowActionMutation, AllowActionMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<AllowActionMutation, AllowActionMutationVariables>(AllowActionDocument, options);
      }
export type AllowActionMutationHookResult = ReturnType<typeof useAllowActionMutation>;
export type AllowActionMutationResult = Apollo.MutationResult<AllowActionMutation>;
export type AllowActionMutationOptions = Apollo.BaseMutationOptions<AllowActionMutation, AllowActionMutationVariables>;
export const RevokeAllowanceDocument = gql`
    mutation RevokeAllowance($input: RevokeAllowanceInput!) {
  revokeAllowance(input: $input)
}
    `;
export type RevokeAllowanceMutationFn = Apollo.MutationFunction<RevokeAllowanceMutation, RevokeAllowanceMutationVariables>;

/**
 * __useRevokeAllowanceMutation__
 *
 * To run a mutation, you first call `useRevokeAllowanceMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRevokeAllowanceMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [revokeAllowanceMutation, { data, loading, error }] = useRevokeAllowanceMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRevokeAllowanceMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RevokeAllowanceMutation, RevokeAllowanceMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RevokeAllowanceMutation, RevokeAllowanceMutationVariables>(RevokeAllowanceDocument, options);
      }
export type RevokeAllowanceMutationHookResult = ReturnType<typeof useRevokeAllowanceMutation>;
export type RevokeAllowanceMutationResult = Apollo.MutationResult<RevokeAllowanceMutation>;
export type RevokeAllowanceMutationOptions = Apollo.BaseMutationOptions<RevokeAllowanceMutation, RevokeAllowanceMutationVariables>;
export const RequestAssetUploadDocument = gql`
    mutation RequestAssetUpload($input: RequestAssetUploadInput!) {
  requestAssetUpload(input: $input) {
    ...AssetUploadGrant
  }
}
    ${AssetUploadGrantFragmentDoc}`;
export type RequestAssetUploadMutationFn = Apollo.MutationFunction<RequestAssetUploadMutation, RequestAssetUploadMutationVariables>;

/**
 * __useRequestAssetUploadMutation__
 *
 * To run a mutation, you first call `useRequestAssetUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRequestAssetUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [requestAssetUploadMutation, { data, loading, error }] = useRequestAssetUploadMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRequestAssetUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RequestAssetUploadMutation, RequestAssetUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RequestAssetUploadMutation, RequestAssetUploadMutationVariables>(RequestAssetUploadDocument, options);
      }
export type RequestAssetUploadMutationHookResult = ReturnType<typeof useRequestAssetUploadMutation>;
export type RequestAssetUploadMutationResult = Apollo.MutationResult<RequestAssetUploadMutation>;
export type RequestAssetUploadMutationOptions = Apollo.BaseMutationOptions<RequestAssetUploadMutation, RequestAssetUploadMutationVariables>;
export const CreateAssetDocument = gql`
    mutation CreateAsset($input: CreateAssetInput!) {
  createAsset(input: $input) {
    ...StoredAsset
  }
}
    ${StoredAssetFragmentDoc}`;
export type CreateAssetMutationFn = Apollo.MutationFunction<CreateAssetMutation, CreateAssetMutationVariables>;

/**
 * __useCreateAssetMutation__
 *
 * To run a mutation, you first call `useCreateAssetMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateAssetMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createAssetMutation, { data, loading, error }] = useCreateAssetMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateAssetMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateAssetMutation, CreateAssetMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateAssetMutation, CreateAssetMutationVariables>(CreateAssetDocument, options);
      }
export type CreateAssetMutationHookResult = ReturnType<typeof useCreateAssetMutation>;
export type CreateAssetMutationResult = Apollo.MutationResult<CreateAssetMutation>;
export type CreateAssetMutationOptions = Apollo.BaseMutationOptions<CreateAssetMutation, CreateAssetMutationVariables>;
export const AssignDocument = gql`
    mutation assign($input: AssignInput!) {
  assign(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type AssignMutationFn = Apollo.MutationFunction<AssignMutation, AssignMutationVariables>;

/**
 * __useAssignMutation__
 *
 * To run a mutation, you first call `useAssignMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useAssignMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [assignMutation, { data, loading, error }] = useAssignMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useAssignMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<AssignMutation, AssignMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<AssignMutation, AssignMutationVariables>(AssignDocument, options);
      }
export type AssignMutationHookResult = ReturnType<typeof useAssignMutation>;
export type AssignMutationResult = Apollo.MutationResult<AssignMutation>;
export type AssignMutationOptions = Apollo.BaseMutationOptions<AssignMutation, AssignMutationVariables>;
export const CancelDocument = gql`
    mutation cancel($input: CancelInput!) {
  cancel(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type CancelMutationFn = Apollo.MutationFunction<CancelMutation, CancelMutationVariables>;

/**
 * __useCancelMutation__
 *
 * To run a mutation, you first call `useCancelMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCancelMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [cancelMutation, { data, loading, error }] = useCancelMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCancelMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CancelMutation, CancelMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CancelMutation, CancelMutationVariables>(CancelDocument, options);
      }
export type CancelMutationHookResult = ReturnType<typeof useCancelMutation>;
export type CancelMutationResult = Apollo.MutationResult<CancelMutation>;
export type CancelMutationOptions = Apollo.BaseMutationOptions<CancelMutation, CancelMutationVariables>;
export const InterruptDocument = gql`
    mutation interrupt($input: InterruptInput!) {
  interrupt(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type InterruptMutationFn = Apollo.MutationFunction<InterruptMutation, InterruptMutationVariables>;

/**
 * __useInterruptMutation__
 *
 * To run a mutation, you first call `useInterruptMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useInterruptMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [interruptMutation, { data, loading, error }] = useInterruptMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useInterruptMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<InterruptMutation, InterruptMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<InterruptMutation, InterruptMutationVariables>(InterruptDocument, options);
      }
export type InterruptMutationHookResult = ReturnType<typeof useInterruptMutation>;
export type InterruptMutationResult = Apollo.MutationResult<InterruptMutation>;
export type InterruptMutationOptions = Apollo.BaseMutationOptions<InterruptMutation, InterruptMutationVariables>;
export const PauseDocument = gql`
    mutation pause($input: PauseInput!) {
  pause(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type PauseMutationFn = Apollo.MutationFunction<PauseMutation, PauseMutationVariables>;

/**
 * __usePauseMutation__
 *
 * To run a mutation, you first call `usePauseMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePauseMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pauseMutation, { data, loading, error }] = usePauseMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function usePauseMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PauseMutation, PauseMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PauseMutation, PauseMutationVariables>(PauseDocument, options);
      }
export type PauseMutationHookResult = ReturnType<typeof usePauseMutation>;
export type PauseMutationResult = Apollo.MutationResult<PauseMutation>;
export type PauseMutationOptions = Apollo.BaseMutationOptions<PauseMutation, PauseMutationVariables>;
export const ResumeDocument = gql`
    mutation resume($input: ResumeInput!) {
  resume(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type ResumeMutationFn = Apollo.MutationFunction<ResumeMutation, ResumeMutationVariables>;

/**
 * __useResumeMutation__
 *
 * To run a mutation, you first call `useResumeMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useResumeMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [resumeMutation, { data, loading, error }] = useResumeMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useResumeMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ResumeMutation, ResumeMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ResumeMutation, ResumeMutationVariables>(ResumeDocument, options);
      }
export type ResumeMutationHookResult = ReturnType<typeof useResumeMutation>;
export type ResumeMutationResult = Apollo.MutationResult<ResumeMutation>;
export type ResumeMutationOptions = Apollo.BaseMutationOptions<ResumeMutation, ResumeMutationVariables>;
export const DecideDocument = gql`
    mutation decide($input: DecideInput!) {
  decide(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type DecideMutationFn = Apollo.MutationFunction<DecideMutation, DecideMutationVariables>;

/**
 * __useDecideMutation__
 *
 * To run a mutation, you first call `useDecideMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDecideMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [decideMutation, { data, loading, error }] = useDecideMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDecideMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DecideMutation, DecideMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DecideMutation, DecideMutationVariables>(DecideDocument, options);
      }
export type DecideMutationHookResult = ReturnType<typeof useDecideMutation>;
export type DecideMutationResult = Apollo.MutationResult<DecideMutation>;
export type DecideMutationOptions = Apollo.BaseMutationOptions<DecideMutation, DecideMutationVariables>;
export const CreateScheduleDocument = gql`
    mutation CreateSchedule($input: CreateScheduleInput!) {
  createSchedule(input: $input) {
    ...DetailSchedule
  }
}
    ${DetailScheduleFragmentDoc}`;
export type CreateScheduleMutationFn = Apollo.MutationFunction<CreateScheduleMutation, CreateScheduleMutationVariables>;

/**
 * __useCreateScheduleMutation__
 *
 * To run a mutation, you first call `useCreateScheduleMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateScheduleMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createScheduleMutation, { data, loading, error }] = useCreateScheduleMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateScheduleMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateScheduleMutation, CreateScheduleMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateScheduleMutation, CreateScheduleMutationVariables>(CreateScheduleDocument, options);
      }
export type CreateScheduleMutationHookResult = ReturnType<typeof useCreateScheduleMutation>;
export type CreateScheduleMutationResult = Apollo.MutationResult<CreateScheduleMutation>;
export type CreateScheduleMutationOptions = Apollo.BaseMutationOptions<CreateScheduleMutation, CreateScheduleMutationVariables>;
export const UpdateScheduleDocument = gql`
    mutation UpdateSchedule($input: UpdateScheduleInput!) {
  updateSchedule(input: $input) {
    ...DetailSchedule
  }
}
    ${DetailScheduleFragmentDoc}`;
export type UpdateScheduleMutationFn = Apollo.MutationFunction<UpdateScheduleMutation, UpdateScheduleMutationVariables>;

/**
 * __useUpdateScheduleMutation__
 *
 * To run a mutation, you first call `useUpdateScheduleMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateScheduleMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateScheduleMutation, { data, loading, error }] = useUpdateScheduleMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateScheduleMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateScheduleMutation, UpdateScheduleMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateScheduleMutation, UpdateScheduleMutationVariables>(UpdateScheduleDocument, options);
      }
export type UpdateScheduleMutationHookResult = ReturnType<typeof useUpdateScheduleMutation>;
export type UpdateScheduleMutationResult = Apollo.MutationResult<UpdateScheduleMutation>;
export type UpdateScheduleMutationOptions = Apollo.BaseMutationOptions<UpdateScheduleMutation, UpdateScheduleMutationVariables>;
export const DeleteScheduleDocument = gql`
    mutation DeleteSchedule($id: ID!) {
  deleteSchedule(input: {id: $id})
}
    `;
export type DeleteScheduleMutationFn = Apollo.MutationFunction<DeleteScheduleMutation, DeleteScheduleMutationVariables>;

/**
 * __useDeleteScheduleMutation__
 *
 * To run a mutation, you first call `useDeleteScheduleMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteScheduleMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteScheduleMutation, { data, loading, error }] = useDeleteScheduleMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteScheduleMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteScheduleMutation, DeleteScheduleMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteScheduleMutation, DeleteScheduleMutationVariables>(DeleteScheduleDocument, options);
      }
export type DeleteScheduleMutationHookResult = ReturnType<typeof useDeleteScheduleMutation>;
export type DeleteScheduleMutationResult = Apollo.MutationResult<DeleteScheduleMutation>;
export type DeleteScheduleMutationOptions = Apollo.BaseMutationOptions<DeleteScheduleMutation, DeleteScheduleMutationVariables>;
export const TriggerScheduleDocument = gql`
    mutation TriggerSchedule($id: ID!) {
  triggerSchedule(input: {id: $id}) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export type TriggerScheduleMutationFn = Apollo.MutationFunction<TriggerScheduleMutation, TriggerScheduleMutationVariables>;

/**
 * __useTriggerScheduleMutation__
 *
 * To run a mutation, you first call `useTriggerScheduleMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useTriggerScheduleMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [triggerScheduleMutation, { data, loading, error }] = useTriggerScheduleMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTriggerScheduleMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<TriggerScheduleMutation, TriggerScheduleMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<TriggerScheduleMutation, TriggerScheduleMutationVariables>(TriggerScheduleDocument, options);
      }
export type TriggerScheduleMutationHookResult = ReturnType<typeof useTriggerScheduleMutation>;
export type TriggerScheduleMutationResult = Apollo.MutationResult<TriggerScheduleMutation>;
export type TriggerScheduleMutationOptions = Apollo.BaseMutationOptions<TriggerScheduleMutation, TriggerScheduleMutationVariables>;
export const CreateTriggerDocument = gql`
    mutation CreateTrigger($input: CreateTriggerInput!) {
  createTrigger(input: $input) {
    ...DetailTrigger
  }
}
    ${DetailTriggerFragmentDoc}`;
export type CreateTriggerMutationFn = Apollo.MutationFunction<CreateTriggerMutation, CreateTriggerMutationVariables>;

/**
 * __useCreateTriggerMutation__
 *
 * To run a mutation, you first call `useCreateTriggerMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateTriggerMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createTriggerMutation, { data, loading, error }] = useCreateTriggerMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateTriggerMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateTriggerMutation, CreateTriggerMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateTriggerMutation, CreateTriggerMutationVariables>(CreateTriggerDocument, options);
      }
export type CreateTriggerMutationHookResult = ReturnType<typeof useCreateTriggerMutation>;
export type CreateTriggerMutationResult = Apollo.MutationResult<CreateTriggerMutation>;
export type CreateTriggerMutationOptions = Apollo.BaseMutationOptions<CreateTriggerMutation, CreateTriggerMutationVariables>;
export const UpdateTriggerDocument = gql`
    mutation UpdateTrigger($input: UpdateTriggerInput!) {
  updateTrigger(input: $input) {
    ...DetailTrigger
  }
}
    ${DetailTriggerFragmentDoc}`;
export type UpdateTriggerMutationFn = Apollo.MutationFunction<UpdateTriggerMutation, UpdateTriggerMutationVariables>;

/**
 * __useUpdateTriggerMutation__
 *
 * To run a mutation, you first call `useUpdateTriggerMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateTriggerMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateTriggerMutation, { data, loading, error }] = useUpdateTriggerMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateTriggerMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateTriggerMutation, UpdateTriggerMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateTriggerMutation, UpdateTriggerMutationVariables>(UpdateTriggerDocument, options);
      }
export type UpdateTriggerMutationHookResult = ReturnType<typeof useUpdateTriggerMutation>;
export type UpdateTriggerMutationResult = Apollo.MutationResult<UpdateTriggerMutation>;
export type UpdateTriggerMutationOptions = Apollo.BaseMutationOptions<UpdateTriggerMutation, UpdateTriggerMutationVariables>;
export const DeleteTriggerDocument = gql`
    mutation DeleteTrigger($id: ID!) {
  deleteTrigger(input: {id: $id})
}
    `;
export type DeleteTriggerMutationFn = Apollo.MutationFunction<DeleteTriggerMutation, DeleteTriggerMutationVariables>;

/**
 * __useDeleteTriggerMutation__
 *
 * To run a mutation, you first call `useDeleteTriggerMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteTriggerMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteTriggerMutation, { data, loading, error }] = useDeleteTriggerMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteTriggerMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteTriggerMutation, DeleteTriggerMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteTriggerMutation, DeleteTriggerMutationVariables>(DeleteTriggerDocument, options);
      }
export type DeleteTriggerMutationHookResult = ReturnType<typeof useDeleteTriggerMutation>;
export type DeleteTriggerMutationResult = Apollo.MutationResult<DeleteTriggerMutation>;
export type DeleteTriggerMutationOptions = Apollo.BaseMutationOptions<DeleteTriggerMutation, DeleteTriggerMutationVariables>;
export const FireTriggerDocument = gql`
    mutation FireTrigger($input: FireTriggerInput!) {
  fireTrigger(input: $input) {
    ...ListFiring
  }
}
    ${ListFiringFragmentDoc}`;
export type FireTriggerMutationFn = Apollo.MutationFunction<FireTriggerMutation, FireTriggerMutationVariables>;

/**
 * __useFireTriggerMutation__
 *
 * To run a mutation, you first call `useFireTriggerMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useFireTriggerMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [fireTriggerMutation, { data, loading, error }] = useFireTriggerMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useFireTriggerMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<FireTriggerMutation, FireTriggerMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<FireTriggerMutation, FireTriggerMutationVariables>(FireTriggerDocument, options);
      }
export type FireTriggerMutationHookResult = ReturnType<typeof useFireTriggerMutation>;
export type FireTriggerMutationResult = Apollo.MutationResult<FireTriggerMutation>;
export type FireTriggerMutationOptions = Apollo.BaseMutationOptions<FireTriggerMutation, FireTriggerMutationVariables>;
export const ImportWiregramDocument = gql`
    mutation ImportWiregram($input: WiregramInput!) {
  importWiregram(input: $input) {
    ...DetailWiregram
  }
}
    ${DetailWiregramFragmentDoc}`;
export type ImportWiregramMutationFn = Apollo.MutationFunction<ImportWiregramMutation, ImportWiregramMutationVariables>;

/**
 * __useImportWiregramMutation__
 *
 * To run a mutation, you first call `useImportWiregramMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useImportWiregramMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [importWiregramMutation, { data, loading, error }] = useImportWiregramMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useImportWiregramMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ImportWiregramMutation, ImportWiregramMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ImportWiregramMutation, ImportWiregramMutationVariables>(ImportWiregramDocument, options);
      }
export type ImportWiregramMutationHookResult = ReturnType<typeof useImportWiregramMutation>;
export type ImportWiregramMutationResult = Apollo.MutationResult<ImportWiregramMutation>;
export type ImportWiregramMutationOptions = Apollo.BaseMutationOptions<ImportWiregramMutation, ImportWiregramMutationVariables>;
export const ExportWiregramDocument = gql`
    mutation ExportWiregram($input: ExportWiregramInput!) {
  exportWiregram(input: $input)
}
    `;
export type ExportWiregramMutationFn = Apollo.MutationFunction<ExportWiregramMutation, ExportWiregramMutationVariables>;

/**
 * __useExportWiregramMutation__
 *
 * To run a mutation, you first call `useExportWiregramMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useExportWiregramMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [exportWiregramMutation, { data, loading, error }] = useExportWiregramMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useExportWiregramMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ExportWiregramMutation, ExportWiregramMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ExportWiregramMutation, ExportWiregramMutationVariables>(ExportWiregramDocument, options);
      }
export type ExportWiregramMutationHookResult = ReturnType<typeof useExportWiregramMutation>;
export type ExportWiregramMutationResult = Apollo.MutationResult<ExportWiregramMutation>;
export type ExportWiregramMutationOptions = Apollo.BaseMutationOptions<ExportWiregramMutation, ExportWiregramMutationVariables>;
export const DeleteWiregramDocument = gql`
    mutation DeleteWiregram($id: ID!) {
  deleteWiregram(input: {id: $id})
}
    `;
export type DeleteWiregramMutationFn = Apollo.MutationFunction<DeleteWiregramMutation, DeleteWiregramMutationVariables>;

/**
 * __useDeleteWiregramMutation__
 *
 * To run a mutation, you first call `useDeleteWiregramMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteWiregramMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteWiregramMutation, { data, loading, error }] = useDeleteWiregramMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteWiregramMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteWiregramMutation, DeleteWiregramMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteWiregramMutation, DeleteWiregramMutationVariables>(DeleteWiregramDocument, options);
      }
export type DeleteWiregramMutationHookResult = ReturnType<typeof useDeleteWiregramMutation>;
export type DeleteWiregramMutationResult = Apollo.MutationResult<DeleteWiregramMutation>;
export type DeleteWiregramMutationOptions = Apollo.BaseMutationOptions<DeleteWiregramMutation, DeleteWiregramMutationVariables>;
export const CreateBlokDocument = gql`
    mutation CreateBlok($input: CreateBlokInput!) {
  createBlok(input: $input) {
    ...Blok
  }
}
    ${BlokFragmentDoc}`;
export type CreateBlokMutationFn = Apollo.MutationFunction<CreateBlokMutation, CreateBlokMutationVariables>;

/**
 * __useCreateBlokMutation__
 *
 * To run a mutation, you first call `useCreateBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createBlokMutation, { data, loading, error }] = useCreateBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateBlokMutation, CreateBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateBlokMutation, CreateBlokMutationVariables>(CreateBlokDocument, options);
      }
export type CreateBlokMutationHookResult = ReturnType<typeof useCreateBlokMutation>;
export type CreateBlokMutationResult = Apollo.MutationResult<CreateBlokMutation>;
export type CreateBlokMutationOptions = Apollo.BaseMutationOptions<CreateBlokMutation, CreateBlokMutationVariables>;
export const MaterializeBlokDocument = gql`
    mutation MaterializeBlok($input: MaterializeBlokInput!) {
  materializeBlok(input: $input) {
    ...MaterializedBlok
  }
}
    ${MaterializedBlokFragmentDoc}`;
export type MaterializeBlokMutationFn = Apollo.MutationFunction<MaterializeBlokMutation, MaterializeBlokMutationVariables>;

/**
 * __useMaterializeBlokMutation__
 *
 * To run a mutation, you first call `useMaterializeBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useMaterializeBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [materializeBlokMutation, { data, loading, error }] = useMaterializeBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useMaterializeBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<MaterializeBlokMutation, MaterializeBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<MaterializeBlokMutation, MaterializeBlokMutationVariables>(MaterializeBlokDocument, options);
      }
export type MaterializeBlokMutationHookResult = ReturnType<typeof useMaterializeBlokMutation>;
export type MaterializeBlokMutationResult = Apollo.MutationResult<MaterializeBlokMutation>;
export type MaterializeBlokMutationOptions = Apollo.BaseMutationOptions<MaterializeBlokMutation, MaterializeBlokMutationVariables>;
export const UpdateBlokDocument = gql`
    mutation UpdateBlok($input: UpdateBlokInput!) {
  updateBlok(input: $input) {
    ...Blok
  }
}
    ${BlokFragmentDoc}`;
export type UpdateBlokMutationFn = Apollo.MutationFunction<UpdateBlokMutation, UpdateBlokMutationVariables>;

/**
 * __useUpdateBlokMutation__
 *
 * To run a mutation, you first call `useUpdateBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateBlokMutation, { data, loading, error }] = useUpdateBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateBlokMutation, UpdateBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateBlokMutation, UpdateBlokMutationVariables>(UpdateBlokDocument, options);
      }
export type UpdateBlokMutationHookResult = ReturnType<typeof useUpdateBlokMutation>;
export type UpdateBlokMutationResult = Apollo.MutationResult<UpdateBlokMutation>;
export type UpdateBlokMutationOptions = Apollo.BaseMutationOptions<UpdateBlokMutation, UpdateBlokMutationVariables>;
export const CreateEditorBlokDocument = gql`
    mutation CreateEditorBlok($input: CreateBlokInput!) {
  createBlok(input: $input) {
    ...BlokEditor
  }
}
    ${BlokEditorFragmentDoc}`;
export type CreateEditorBlokMutationFn = Apollo.MutationFunction<CreateEditorBlokMutation, CreateEditorBlokMutationVariables>;

/**
 * __useCreateEditorBlokMutation__
 *
 * To run a mutation, you first call `useCreateEditorBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateEditorBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createEditorBlokMutation, { data, loading, error }] = useCreateEditorBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateEditorBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateEditorBlokMutation, CreateEditorBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateEditorBlokMutation, CreateEditorBlokMutationVariables>(CreateEditorBlokDocument, options);
      }
export type CreateEditorBlokMutationHookResult = ReturnType<typeof useCreateEditorBlokMutation>;
export type CreateEditorBlokMutationResult = Apollo.MutationResult<CreateEditorBlokMutation>;
export type CreateEditorBlokMutationOptions = Apollo.BaseMutationOptions<CreateEditorBlokMutation, CreateEditorBlokMutationVariables>;
export const UpdateEditorBlokDocument = gql`
    mutation UpdateEditorBlok($input: UpdateBlokInput!) {
  updateBlok(input: $input) {
    ...BlokEditor
  }
}
    ${BlokEditorFragmentDoc}`;
export type UpdateEditorBlokMutationFn = Apollo.MutationFunction<UpdateEditorBlokMutation, UpdateEditorBlokMutationVariables>;

/**
 * __useUpdateEditorBlokMutation__
 *
 * To run a mutation, you first call `useUpdateEditorBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateEditorBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateEditorBlokMutation, { data, loading, error }] = useUpdateEditorBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateEditorBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateEditorBlokMutation, UpdateEditorBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateEditorBlokMutation, UpdateEditorBlokMutationVariables>(UpdateEditorBlokDocument, options);
      }
export type UpdateEditorBlokMutationHookResult = ReturnType<typeof useUpdateEditorBlokMutation>;
export type UpdateEditorBlokMutationResult = Apollo.MutationResult<UpdateEditorBlokMutation>;
export type UpdateEditorBlokMutationOptions = Apollo.BaseMutationOptions<UpdateEditorBlokMutation, UpdateEditorBlokMutationVariables>;
export const EditBlokDocument = gql`
    mutation EditBlok($input: EditBlokInput!) {
  editBlok(input: $input) {
    applied
    forked
    blok {
      ...BlokEditor
    }
    revision {
      ...BlokRevisionListItem
    }
    diagnostics {
      ...BlokDiagnostic
    }
  }
}
    ${BlokEditorFragmentDoc}
${BlokRevisionListItemFragmentDoc}
${BlokDiagnosticFragmentDoc}`;
export type EditBlokMutationFn = Apollo.MutationFunction<EditBlokMutation, EditBlokMutationVariables>;

/**
 * __useEditBlokMutation__
 *
 * To run a mutation, you first call `useEditBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useEditBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [editBlokMutation, { data, loading, error }] = useEditBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useEditBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<EditBlokMutation, EditBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<EditBlokMutation, EditBlokMutationVariables>(EditBlokDocument, options);
      }
export type EditBlokMutationHookResult = ReturnType<typeof useEditBlokMutation>;
export type EditBlokMutationResult = Apollo.MutationResult<EditBlokMutation>;
export type EditBlokMutationOptions = Apollo.BaseMutationOptions<EditBlokMutation, EditBlokMutationVariables>;
export const CheckBlokDocument = gql`
    mutation CheckBlok($input: EditBlokInput!) {
  editBlok(input: $input) {
    applied
    diagnostics {
      ...BlokDiagnostic
    }
    resolvedLocals {
      ...ResolvedBlokLocal
    }
  }
}
    ${BlokDiagnosticFragmentDoc}
${ResolvedBlokLocalFragmentDoc}`;
export type CheckBlokMutationFn = Apollo.MutationFunction<CheckBlokMutation, CheckBlokMutationVariables>;

/**
 * __useCheckBlokMutation__
 *
 * To run a mutation, you first call `useCheckBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCheckBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [checkBlokMutation, { data, loading, error }] = useCheckBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCheckBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CheckBlokMutation, CheckBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CheckBlokMutation, CheckBlokMutationVariables>(CheckBlokDocument, options);
      }
export type CheckBlokMutationHookResult = ReturnType<typeof useCheckBlokMutation>;
export type CheckBlokMutationResult = Apollo.MutationResult<CheckBlokMutation>;
export type CheckBlokMutationOptions = Apollo.BaseMutationOptions<CheckBlokMutation, CheckBlokMutationVariables>;
export const RevertBlokDocument = gql`
    mutation RevertBlok($input: RevertBlokInput!) {
  revertBlok(input: $input) {
    ...BlokRevisionListItem
  }
}
    ${BlokRevisionListItemFragmentDoc}`;
export type RevertBlokMutationFn = Apollo.MutationFunction<RevertBlokMutation, RevertBlokMutationVariables>;

/**
 * __useRevertBlokMutation__
 *
 * To run a mutation, you first call `useRevertBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRevertBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [revertBlokMutation, { data, loading, error }] = useRevertBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRevertBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RevertBlokMutation, RevertBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RevertBlokMutation, RevertBlokMutationVariables>(RevertBlokDocument, options);
      }
export type RevertBlokMutationHookResult = ReturnType<typeof useRevertBlokMutation>;
export type RevertBlokMutationResult = Apollo.MutationResult<RevertBlokMutation>;
export type RevertBlokMutationOptions = Apollo.BaseMutationOptions<RevertBlokMutation, RevertBlokMutationVariables>;
export const PinMaterializedBlokRevisionDocument = gql`
    mutation PinMaterializedBlokRevision($input: PinMaterializedBlokRevisionInput!) {
  pinMaterializedBlokRevision(input: $input) {
    ...MaterializedBlok
  }
}
    ${MaterializedBlokFragmentDoc}`;
export type PinMaterializedBlokRevisionMutationFn = Apollo.MutationFunction<PinMaterializedBlokRevisionMutation, PinMaterializedBlokRevisionMutationVariables>;

/**
 * __usePinMaterializedBlokRevisionMutation__
 *
 * To run a mutation, you first call `usePinMaterializedBlokRevisionMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePinMaterializedBlokRevisionMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pinMaterializedBlokRevisionMutation, { data, loading, error }] = usePinMaterializedBlokRevisionMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function usePinMaterializedBlokRevisionMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PinMaterializedBlokRevisionMutation, PinMaterializedBlokRevisionMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PinMaterializedBlokRevisionMutation, PinMaterializedBlokRevisionMutationVariables>(PinMaterializedBlokRevisionDocument, options);
      }
export type PinMaterializedBlokRevisionMutationHookResult = ReturnType<typeof usePinMaterializedBlokRevisionMutation>;
export type PinMaterializedBlokRevisionMutationResult = Apollo.MutationResult<PinMaterializedBlokRevisionMutation>;
export type PinMaterializedBlokRevisionMutationOptions = Apollo.BaseMutationOptions<PinMaterializedBlokRevisionMutation, PinMaterializedBlokRevisionMutationVariables>;
export const PinMaterializedBlokDocument = gql`
    mutation PinMaterializedBlok($input: PinInput!) {
  pinMaterializedBlok(input: $input) {
    id
    pinned
  }
}
    `;
export type PinMaterializedBlokMutationFn = Apollo.MutationFunction<PinMaterializedBlokMutation, PinMaterializedBlokMutationVariables>;

/**
 * __usePinMaterializedBlokMutation__
 *
 * To run a mutation, you first call `usePinMaterializedBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePinMaterializedBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pinMaterializedBlokMutation, { data, loading, error }] = usePinMaterializedBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function usePinMaterializedBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PinMaterializedBlokMutation, PinMaterializedBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PinMaterializedBlokMutation, PinMaterializedBlokMutationVariables>(PinMaterializedBlokDocument, options);
      }
export type PinMaterializedBlokMutationHookResult = ReturnType<typeof usePinMaterializedBlokMutation>;
export type PinMaterializedBlokMutationResult = Apollo.MutationResult<PinMaterializedBlokMutation>;
export type PinMaterializedBlokMutationOptions = Apollo.BaseMutationOptions<PinMaterializedBlokMutation, PinMaterializedBlokMutationVariables>;
export const PinBlokDocument = gql`
    mutation PinBlok($input: PinInput!) {
  pinBlok(input: $input) {
    id
    pinned
  }
}
    `;
export type PinBlokMutationFn = Apollo.MutationFunction<PinBlokMutation, PinBlokMutationVariables>;

/**
 * __usePinBlokMutation__
 *
 * To run a mutation, you first call `usePinBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePinBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pinBlokMutation, { data, loading, error }] = usePinBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function usePinBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PinBlokMutation, PinBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PinBlokMutation, PinBlokMutationVariables>(PinBlokDocument, options);
      }
export type PinBlokMutationHookResult = ReturnType<typeof usePinBlokMutation>;
export type PinBlokMutationResult = Apollo.MutationResult<PinBlokMutation>;
export type PinBlokMutationOptions = Apollo.BaseMutationOptions<PinBlokMutation, PinBlokMutationVariables>;
export const ForkBlokDocument = gql`
    mutation ForkBlok($input: ForkBlokInput!) {
  forkBlok(input: $input) {
    ...Blok
  }
}
    ${BlokFragmentDoc}`;
export type ForkBlokMutationFn = Apollo.MutationFunction<ForkBlokMutation, ForkBlokMutationVariables>;

/**
 * __useForkBlokMutation__
 *
 * To run a mutation, you first call `useForkBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useForkBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [forkBlokMutation, { data, loading, error }] = useForkBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useForkBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ForkBlokMutation, ForkBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ForkBlokMutation, ForkBlokMutationVariables>(ForkBlokDocument, options);
      }
export type ForkBlokMutationHookResult = ReturnType<typeof useForkBlokMutation>;
export type ForkBlokMutationResult = Apollo.MutationResult<ForkBlokMutation>;
export type ForkBlokMutationOptions = Apollo.BaseMutationOptions<ForkBlokMutation, ForkBlokMutationVariables>;
export const DeleteBlokDocument = gql`
    mutation DeleteBlok($input: DeleteBlokInput!) {
  deleteBlok(input: $input)
}
    `;
export type DeleteBlokMutationFn = Apollo.MutationFunction<DeleteBlokMutation, DeleteBlokMutationVariables>;

/**
 * __useDeleteBlokMutation__
 *
 * To run a mutation, you first call `useDeleteBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteBlokMutation, { data, loading, error }] = useDeleteBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDeleteBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteBlokMutation, DeleteBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteBlokMutation, DeleteBlokMutationVariables>(DeleteBlokDocument, options);
      }
export type DeleteBlokMutationHookResult = ReturnType<typeof useDeleteBlokMutation>;
export type DeleteBlokMutationResult = Apollo.MutationResult<DeleteBlokMutation>;
export type DeleteBlokMutationOptions = Apollo.BaseMutationOptions<DeleteBlokMutation, DeleteBlokMutationVariables>;
export const UpdateMaterializedBlokDocument = gql`
    mutation UpdateMaterializedBlok($input: UpdateMaterializedBlokInput!) {
  updateMaterializedBlok(input: $input) {
    ...MaterializedBlok
  }
}
    ${MaterializedBlokFragmentDoc}`;
export type UpdateMaterializedBlokMutationFn = Apollo.MutationFunction<UpdateMaterializedBlokMutation, UpdateMaterializedBlokMutationVariables>;

/**
 * __useUpdateMaterializedBlokMutation__
 *
 * To run a mutation, you first call `useUpdateMaterializedBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateMaterializedBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateMaterializedBlokMutation, { data, loading, error }] = useUpdateMaterializedBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateMaterializedBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateMaterializedBlokMutation, UpdateMaterializedBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateMaterializedBlokMutation, UpdateMaterializedBlokMutationVariables>(UpdateMaterializedBlokDocument, options);
      }
export type UpdateMaterializedBlokMutationHookResult = ReturnType<typeof useUpdateMaterializedBlokMutation>;
export type UpdateMaterializedBlokMutationResult = Apollo.MutationResult<UpdateMaterializedBlokMutation>;
export type UpdateMaterializedBlokMutationOptions = Apollo.BaseMutationOptions<UpdateMaterializedBlokMutation, UpdateMaterializedBlokMutationVariables>;
export const DeleteMaterializedBlokDocument = gql`
    mutation DeleteMaterializedBlok($input: DeleteMaterializedBlokInput!) {
  deleteMaterializedBlok(input: $input)
}
    `;
export type DeleteMaterializedBlokMutationFn = Apollo.MutationFunction<DeleteMaterializedBlokMutation, DeleteMaterializedBlokMutationVariables>;

/**
 * __useDeleteMaterializedBlokMutation__
 *
 * To run a mutation, you first call `useDeleteMaterializedBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteMaterializedBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteMaterializedBlokMutation, { data, loading, error }] = useDeleteMaterializedBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDeleteMaterializedBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteMaterializedBlokMutation, DeleteMaterializedBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteMaterializedBlokMutation, DeleteMaterializedBlokMutationVariables>(DeleteMaterializedBlokDocument, options);
      }
export type DeleteMaterializedBlokMutationHookResult = ReturnType<typeof useDeleteMaterializedBlokMutation>;
export type DeleteMaterializedBlokMutationResult = Apollo.MutationResult<DeleteMaterializedBlokMutation>;
export type DeleteMaterializedBlokMutationOptions = Apollo.BaseMutationOptions<DeleteMaterializedBlokMutation, DeleteMaterializedBlokMutationVariables>;
export const RemixBlokDocument = gql`
    mutation RemixBlok($input: RemixBlokInput!) {
  remixBlok(input: $input) {
    id
    name
  }
}
    `;
export type RemixBlokMutationFn = Apollo.MutationFunction<RemixBlokMutation, RemixBlokMutationVariables>;

/**
 * __useRemixBlokMutation__
 *
 * To run a mutation, you first call `useRemixBlokMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRemixBlokMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [remixBlokMutation, { data, loading, error }] = useRemixBlokMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRemixBlokMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RemixBlokMutation, RemixBlokMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RemixBlokMutation, RemixBlokMutationVariables>(RemixBlokDocument, options);
      }
export type RemixBlokMutationHookResult = ReturnType<typeof useRemixBlokMutation>;
export type RemixBlokMutationResult = Apollo.MutationResult<RemixBlokMutation>;
export type RemixBlokMutationOptions = Apollo.BaseMutationOptions<RemixBlokMutation, RemixBlokMutationVariables>;
export const RequestMediaUploadDocument = gql`
    mutation RequestMediaUpload($input: RequestMediaUploadInput!) {
  requestMediaUpload(input: $input) {
    ...MediaUploadGrant
  }
}
    ${MediaUploadGrantFragmentDoc}`;
export type RequestMediaUploadMutationFn = Apollo.MutationFunction<RequestMediaUploadMutation, RequestMediaUploadMutationVariables>;

/**
 * __useRequestMediaUploadMutation__
 *
 * To run a mutation, you first call `useRequestMediaUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRequestMediaUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [requestMediaUploadMutation, { data, loading, error }] = useRequestMediaUploadMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRequestMediaUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RequestMediaUploadMutation, RequestMediaUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RequestMediaUploadMutation, RequestMediaUploadMutationVariables>(RequestMediaUploadDocument, options);
      }
export type RequestMediaUploadMutationHookResult = ReturnType<typeof useRequestMediaUploadMutation>;
export type RequestMediaUploadMutationResult = Apollo.MutationResult<RequestMediaUploadMutation>;
export type RequestMediaUploadMutationOptions = Apollo.BaseMutationOptions<RequestMediaUploadMutation, RequestMediaUploadMutationVariables>;
export const FinishMediaUploadDocument = gql`
    mutation FinishMediaUpload($input: FinishMediaUploadInput!) {
  finishMediaUpload(input: $input) {
    ...MediaStore
  }
}
    ${MediaStoreFragmentDoc}`;
export type FinishMediaUploadMutationFn = Apollo.MutationFunction<FinishMediaUploadMutation, FinishMediaUploadMutationVariables>;

/**
 * __useFinishMediaUploadMutation__
 *
 * To run a mutation, you first call `useFinishMediaUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useFinishMediaUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [finishMediaUploadMutation, { data, loading, error }] = useFinishMediaUploadMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useFinishMediaUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<FinishMediaUploadMutation, FinishMediaUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<FinishMediaUploadMutation, FinishMediaUploadMutationVariables>(FinishMediaUploadDocument, options);
      }
export type FinishMediaUploadMutationHookResult = ReturnType<typeof useFinishMediaUploadMutation>;
export type FinishMediaUploadMutationResult = Apollo.MutationResult<FinishMediaUploadMutation>;
export type FinishMediaUploadMutationOptions = Apollo.BaseMutationOptions<FinishMediaUploadMutation, FinishMediaUploadMutationVariables>;
export const RequestMediaAccessDocument = gql`
    mutation RequestMediaAccess($input: RequestMediaAccessInput!) {
  requestMediaAccess(input: $input) {
    ...MediaAccessGrant
  }
}
    ${MediaAccessGrantFragmentDoc}`;
export type RequestMediaAccessMutationFn = Apollo.MutationFunction<RequestMediaAccessMutation, RequestMediaAccessMutationVariables>;

/**
 * __useRequestMediaAccessMutation__
 *
 * To run a mutation, you first call `useRequestMediaAccessMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRequestMediaAccessMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [requestMediaAccessMutation, { data, loading, error }] = useRequestMediaAccessMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRequestMediaAccessMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RequestMediaAccessMutation, RequestMediaAccessMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RequestMediaAccessMutation, RequestMediaAccessMutationVariables>(RequestMediaAccessDocument, options);
      }
export type RequestMediaAccessMutationHookResult = ReturnType<typeof useRequestMediaAccessMutation>;
export type RequestMediaAccessMutationResult = Apollo.MutationResult<RequestMediaAccessMutation>;
export type RequestMediaAccessMutationOptions = Apollo.BaseMutationOptions<RequestMediaAccessMutation, RequestMediaAccessMutationVariables>;
export const EnsureHumanAgentDocument = gql`
    mutation EnsureHumanAgent {
  ensureHumanAgent {
    ...ListAgent
  }
}
    ${ListAgentFragmentDoc}`;
export type EnsureHumanAgentMutationFn = Apollo.MutationFunction<EnsureHumanAgentMutation, EnsureHumanAgentMutationVariables>;

/**
 * __useEnsureHumanAgentMutation__
 *
 * To run a mutation, you first call `useEnsureHumanAgentMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useEnsureHumanAgentMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [ensureHumanAgentMutation, { data, loading, error }] = useEnsureHumanAgentMutation({
 *   variables: {
 *   },
 * });
 */
export function useEnsureHumanAgentMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<EnsureHumanAgentMutation, EnsureHumanAgentMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<EnsureHumanAgentMutation, EnsureHumanAgentMutationVariables>(EnsureHumanAgentDocument, options);
      }
export type EnsureHumanAgentMutationHookResult = ReturnType<typeof useEnsureHumanAgentMutation>;
export type EnsureHumanAgentMutationResult = Apollo.MutationResult<EnsureHumanAgentMutation>;
export type EnsureHumanAgentMutationOptions = Apollo.BaseMutationOptions<EnsureHumanAgentMutation, EnsureHumanAgentMutationVariables>;
export const DoItMyselfDocument = gql`
    mutation DoItMyself($input: DoItMyselfInput!) {
  doItMyself(input: $input) {
    ...ListAgent
  }
}
    ${ListAgentFragmentDoc}`;
export type DoItMyselfMutationFn = Apollo.MutationFunction<DoItMyselfMutation, DoItMyselfMutationVariables>;

/**
 * __useDoItMyselfMutation__
 *
 * To run a mutation, you first call `useDoItMyselfMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDoItMyselfMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [doItMyselfMutation, { data, loading, error }] = useDoItMyselfMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDoItMyselfMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DoItMyselfMutation, DoItMyselfMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DoItMyselfMutation, DoItMyselfMutationVariables>(DoItMyselfDocument, options);
      }
export type DoItMyselfMutationHookResult = ReturnType<typeof useDoItMyselfMutation>;
export type DoItMyselfMutationResult = Apollo.MutationResult<DoItMyselfMutation>;
export type DoItMyselfMutationOptions = Apollo.BaseMutationOptions<DoItMyselfMutation, DoItMyselfMutationVariables>;
export const ForgetByHandDocument = gql`
    mutation ForgetByHand($input: ForgetByHandInput!) {
  forgetByHand(input: $input) {
    ...ListAgent
  }
}
    ${ListAgentFragmentDoc}`;
export type ForgetByHandMutationFn = Apollo.MutationFunction<ForgetByHandMutation, ForgetByHandMutationVariables>;

/**
 * __useForgetByHandMutation__
 *
 * To run a mutation, you first call `useForgetByHandMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useForgetByHandMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [forgetByHandMutation, { data, loading, error }] = useForgetByHandMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useForgetByHandMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ForgetByHandMutation, ForgetByHandMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ForgetByHandMutation, ForgetByHandMutationVariables>(ForgetByHandDocument, options);
      }
export type ForgetByHandMutationHookResult = ReturnType<typeof useForgetByHandMutation>;
export type ForgetByHandMutationResult = Apollo.MutationResult<ForgetByHandMutation>;
export type ForgetByHandMutationOptions = Apollo.BaseMutationOptions<ForgetByHandMutation, ForgetByHandMutationVariables>;
export const StartHumanTaskDocument = gql`
    mutation StartHumanTask($input: HumanTaskInput!) {
  startHumanTask(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type StartHumanTaskMutationFn = Apollo.MutationFunction<StartHumanTaskMutation, StartHumanTaskMutationVariables>;

/**
 * __useStartHumanTaskMutation__
 *
 * To run a mutation, you first call `useStartHumanTaskMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useStartHumanTaskMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [startHumanTaskMutation, { data, loading, error }] = useStartHumanTaskMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useStartHumanTaskMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<StartHumanTaskMutation, StartHumanTaskMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<StartHumanTaskMutation, StartHumanTaskMutationVariables>(StartHumanTaskDocument, options);
      }
export type StartHumanTaskMutationHookResult = ReturnType<typeof useStartHumanTaskMutation>;
export type StartHumanTaskMutationResult = Apollo.MutationResult<StartHumanTaskMutation>;
export type StartHumanTaskMutationOptions = Apollo.BaseMutationOptions<StartHumanTaskMutation, StartHumanTaskMutationVariables>;
export const CompleteHumanTaskDocument = gql`
    mutation CompleteHumanTask($input: CompleteHumanTaskInput!) {
  completeHumanTask(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type CompleteHumanTaskMutationFn = Apollo.MutationFunction<CompleteHumanTaskMutation, CompleteHumanTaskMutationVariables>;

/**
 * __useCompleteHumanTaskMutation__
 *
 * To run a mutation, you first call `useCompleteHumanTaskMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCompleteHumanTaskMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [completeHumanTaskMutation, { data, loading, error }] = useCompleteHumanTaskMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCompleteHumanTaskMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CompleteHumanTaskMutation, CompleteHumanTaskMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CompleteHumanTaskMutation, CompleteHumanTaskMutationVariables>(CompleteHumanTaskDocument, options);
      }
export type CompleteHumanTaskMutationHookResult = ReturnType<typeof useCompleteHumanTaskMutation>;
export type CompleteHumanTaskMutationResult = Apollo.MutationResult<CompleteHumanTaskMutation>;
export type CompleteHumanTaskMutationOptions = Apollo.BaseMutationOptions<CompleteHumanTaskMutation, CompleteHumanTaskMutationVariables>;
export const DeclineHumanTaskDocument = gql`
    mutation DeclineHumanTask($input: DeclineHumanTaskInput!) {
  declineHumanTask(input: $input) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;
export type DeclineHumanTaskMutationFn = Apollo.MutationFunction<DeclineHumanTaskMutation, DeclineHumanTaskMutationVariables>;

/**
 * __useDeclineHumanTaskMutation__
 *
 * To run a mutation, you first call `useDeclineHumanTaskMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeclineHumanTaskMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [declineHumanTaskMutation, { data, loading, error }] = useDeclineHumanTaskMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDeclineHumanTaskMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeclineHumanTaskMutation, DeclineHumanTaskMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeclineHumanTaskMutation, DeclineHumanTaskMutationVariables>(DeclineHumanTaskDocument, options);
      }
export type DeclineHumanTaskMutationHookResult = ReturnType<typeof useDeclineHumanTaskMutation>;
export type DeclineHumanTaskMutationResult = Apollo.MutationResult<DeclineHumanTaskMutation>;
export type DeclineHumanTaskMutationOptions = Apollo.BaseMutationOptions<DeclineHumanTaskMutation, DeclineHumanTaskMutationVariables>;
export const HumanTaskTokenDocument = gql`
    mutation HumanTaskToken($input: HumanTaskInput!) {
  humanTaskToken(input: $input)
}
    `;
export type HumanTaskTokenMutationFn = Apollo.MutationFunction<HumanTaskTokenMutation, HumanTaskTokenMutationVariables>;

/**
 * __useHumanTaskTokenMutation__
 *
 * To run a mutation, you first call `useHumanTaskTokenMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useHumanTaskTokenMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [humanTaskTokenMutation, { data, loading, error }] = useHumanTaskTokenMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useHumanTaskTokenMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<HumanTaskTokenMutation, HumanTaskTokenMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<HumanTaskTokenMutation, HumanTaskTokenMutationVariables>(HumanTaskTokenDocument, options);
      }
export type HumanTaskTokenMutationHookResult = ReturnType<typeof useHumanTaskTokenMutation>;
export type HumanTaskTokenMutationResult = Apollo.MutationResult<HumanTaskTokenMutation>;
export type HumanTaskTokenMutationOptions = Apollo.BaseMutationOptions<HumanTaskTokenMutation, HumanTaskTokenMutationVariables>;
export const StartProbeDocument = gql`
    mutation StartProbe($input: ProbeInput!) {
  probe(input: $input) {
    ...Probe
  }
}
    ${ProbeFragmentDoc}`;
export type StartProbeMutationFn = Apollo.MutationFunction<StartProbeMutation, StartProbeMutationVariables>;

/**
 * __useStartProbeMutation__
 *
 * To run a mutation, you first call `useStartProbeMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useStartProbeMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [startProbeMutation, { data, loading, error }] = useStartProbeMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useStartProbeMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<StartProbeMutation, StartProbeMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<StartProbeMutation, StartProbeMutationVariables>(StartProbeDocument, options);
      }
export type StartProbeMutationHookResult = ReturnType<typeof useStartProbeMutation>;
export type StartProbeMutationResult = Apollo.MutationResult<StartProbeMutation>;
export type StartProbeMutationOptions = Apollo.BaseMutationOptions<StartProbeMutation, StartProbeMutationVariables>;
export const CancelProbeDocument = gql`
    mutation CancelProbe($input: CancelProbeInput!) {
  cancelProbe(input: $input) {
    ...Probe
  }
}
    ${ProbeFragmentDoc}`;
export type CancelProbeMutationFn = Apollo.MutationFunction<CancelProbeMutation, CancelProbeMutationVariables>;

/**
 * __useCancelProbeMutation__
 *
 * To run a mutation, you first call `useCancelProbeMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCancelProbeMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [cancelProbeMutation, { data, loading, error }] = useCancelProbeMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCancelProbeMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CancelProbeMutation, CancelProbeMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CancelProbeMutation, CancelProbeMutationVariables>(CancelProbeDocument, options);
      }
export type CancelProbeMutationHookResult = ReturnType<typeof useCancelProbeMutation>;
export type CancelProbeMutationResult = Apollo.MutationResult<CancelProbeMutation>;
export type CancelProbeMutationOptions = Apollo.BaseMutationOptions<CancelProbeMutation, CancelProbeMutationVariables>;
export const PauseProbeDocument = gql`
    mutation PauseProbe($input: PauseProbeInput!) {
  pauseProbe(input: $input) {
    ...Probe
  }
}
    ${ProbeFragmentDoc}`;
export type PauseProbeMutationFn = Apollo.MutationFunction<PauseProbeMutation, PauseProbeMutationVariables>;

/**
 * __usePauseProbeMutation__
 *
 * To run a mutation, you first call `usePauseProbeMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePauseProbeMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pauseProbeMutation, { data, loading, error }] = usePauseProbeMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function usePauseProbeMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PauseProbeMutation, PauseProbeMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PauseProbeMutation, PauseProbeMutationVariables>(PauseProbeDocument, options);
      }
export type PauseProbeMutationHookResult = ReturnType<typeof usePauseProbeMutation>;
export type PauseProbeMutationResult = Apollo.MutationResult<PauseProbeMutation>;
export type PauseProbeMutationOptions = Apollo.BaseMutationOptions<PauseProbeMutation, PauseProbeMutationVariables>;
export const ResumeProbeDocument = gql`
    mutation ResumeProbe($input: ResumeProbeInput!) {
  resumeProbe(input: $input) {
    ...Probe
  }
}
    ${ProbeFragmentDoc}`;
export type ResumeProbeMutationFn = Apollo.MutationFunction<ResumeProbeMutation, ResumeProbeMutationVariables>;

/**
 * __useResumeProbeMutation__
 *
 * To run a mutation, you first call `useResumeProbeMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useResumeProbeMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [resumeProbeMutation, { data, loading, error }] = useResumeProbeMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useResumeProbeMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ResumeProbeMutation, ResumeProbeMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ResumeProbeMutation, ResumeProbeMutationVariables>(ResumeProbeDocument, options);
      }
export type ResumeProbeMutationHookResult = ReturnType<typeof useResumeProbeMutation>;
export type ResumeProbeMutationResult = Apollo.MutationResult<ResumeProbeMutation>;
export type ResumeProbeMutationOptions = Apollo.BaseMutationOptions<ResumeProbeMutation, ResumeProbeMutationVariables>;
export const AutoResolveDocument = gql`
    mutation AutoResolve($input: AutoResolveInput!) {
  autoResolve(input: $input) {
    ...Resolution
  }
}
    ${ResolutionFragmentDoc}`;
export type AutoResolveMutationFn = Apollo.MutationFunction<AutoResolveMutation, AutoResolveMutationVariables>;

/**
 * __useAutoResolveMutation__
 *
 * To run a mutation, you first call `useAutoResolveMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useAutoResolveMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [autoResolveMutation, { data, loading, error }] = useAutoResolveMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useAutoResolveMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<AutoResolveMutation, AutoResolveMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<AutoResolveMutation, AutoResolveMutationVariables>(AutoResolveDocument, options);
      }
export type AutoResolveMutationHookResult = ReturnType<typeof useAutoResolveMutation>;
export type AutoResolveMutationResult = Apollo.MutationResult<AutoResolveMutation>;
export type AutoResolveMutationOptions = Apollo.BaseMutationOptions<AutoResolveMutation, AutoResolveMutationVariables>;
export const ShareWorkflowDocument = gql`
    mutation ShareWorkflow($input: ShareWorkflowInput!) {
  shareWorkflow(input: $input) {
    collaboration
    dryRun
    added {
      identifier
      object
    }
    covered
    skipped {
      identifier
      object
      wholeIdentifier
      whole
    }
    unknown
  }
}
    `;
export type ShareWorkflowMutationFn = Apollo.MutationFunction<ShareWorkflowMutation, ShareWorkflowMutationVariables>;

/**
 * __useShareWorkflowMutation__
 *
 * To run a mutation, you first call `useShareWorkflowMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useShareWorkflowMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [shareWorkflowMutation, { data, loading, error }] = useShareWorkflowMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useShareWorkflowMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ShareWorkflowMutation, ShareWorkflowMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ShareWorkflowMutation, ShareWorkflowMutationVariables>(ShareWorkflowDocument, options);
      }
export type ShareWorkflowMutationHookResult = ReturnType<typeof useShareWorkflowMutation>;
export type ShareWorkflowMutationResult = Apollo.MutationResult<ShareWorkflowMutation>;
export type ShareWorkflowMutationOptions = Apollo.BaseMutationOptions<ShareWorkflowMutation, ShareWorkflowMutationVariables>;
export const CreateShortcutDocument = gql`
    mutation CreateShortcut($input: CreateShortcutInput!) {
  createShortcut(input: $input) {
    ...Shortcut
  }
}
    ${ShortcutFragmentDoc}`;
export type CreateShortcutMutationFn = Apollo.MutationFunction<CreateShortcutMutation, CreateShortcutMutationVariables>;

/**
 * __useCreateShortcutMutation__
 *
 * To run a mutation, you first call `useCreateShortcutMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateShortcutMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createShortcutMutation, { data, loading, error }] = useCreateShortcutMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateShortcutMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateShortcutMutation, CreateShortcutMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateShortcutMutation, CreateShortcutMutationVariables>(CreateShortcutDocument, options);
      }
export type CreateShortcutMutationHookResult = ReturnType<typeof useCreateShortcutMutation>;
export type CreateShortcutMutationResult = Apollo.MutationResult<CreateShortcutMutation>;
export type CreateShortcutMutationOptions = Apollo.BaseMutationOptions<CreateShortcutMutation, CreateShortcutMutationVariables>;
export const DeleteShortcutDocument = gql`
    mutation DeleteShortcut($id: ID!) {
  deleteShortcut(input: {id: $id})
}
    `;
export type DeleteShortcutMutationFn = Apollo.MutationFunction<DeleteShortcutMutation, DeleteShortcutMutationVariables>;

/**
 * __useDeleteShortcutMutation__
 *
 * To run a mutation, you first call `useDeleteShortcutMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteShortcutMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteShortcutMutation, { data, loading, error }] = useDeleteShortcutMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteShortcutMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteShortcutMutation, DeleteShortcutMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteShortcutMutation, DeleteShortcutMutationVariables>(DeleteShortcutDocument, options);
      }
export type DeleteShortcutMutationHookResult = ReturnType<typeof useDeleteShortcutMutation>;
export type DeleteShortcutMutationResult = Apollo.MutationResult<DeleteShortcutMutation>;
export type DeleteShortcutMutationOptions = Apollo.BaseMutationOptions<DeleteShortcutMutation, DeleteShortcutMutationVariables>;
export const BindShortcutDocument = gql`
    mutation BindShortcut($input: BindShortcutInput!) {
  bindShortcut(input: $input) {
    ...Shortcut
  }
}
    ${ShortcutFragmentDoc}`;
export type BindShortcutMutationFn = Apollo.MutationFunction<BindShortcutMutation, BindShortcutMutationVariables>;

/**
 * __useBindShortcutMutation__
 *
 * To run a mutation, you first call `useBindShortcutMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useBindShortcutMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [bindShortcutMutation, { data, loading, error }] = useBindShortcutMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useBindShortcutMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<BindShortcutMutation, BindShortcutMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<BindShortcutMutation, BindShortcutMutationVariables>(BindShortcutDocument, options);
      }
export type BindShortcutMutationHookResult = ReturnType<typeof useBindShortcutMutation>;
export type BindShortcutMutationResult = Apollo.MutationResult<BindShortcutMutation>;
export type BindShortcutMutationOptions = Apollo.BaseMutationOptions<BindShortcutMutation, BindShortcutMutationVariables>;
export const UnbindShortcutDocument = gql`
    mutation UnbindShortcut($id: ID!) {
  unbindShortcut(input: {id: $id})
}
    `;
export type UnbindShortcutMutationFn = Apollo.MutationFunction<UnbindShortcutMutation, UnbindShortcutMutationVariables>;

/**
 * __useUnbindShortcutMutation__
 *
 * To run a mutation, you first call `useUnbindShortcutMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUnbindShortcutMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [unbindShortcutMutation, { data, loading, error }] = useUnbindShortcutMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useUnbindShortcutMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UnbindShortcutMutation, UnbindShortcutMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UnbindShortcutMutation, UnbindShortcutMutationVariables>(UnbindShortcutDocument, options);
      }
export type UnbindShortcutMutationHookResult = ReturnType<typeof useUnbindShortcutMutation>;
export type UnbindShortcutMutationResult = Apollo.MutationResult<UnbindShortcutMutation>;
export type UnbindShortcutMutationOptions = Apollo.BaseMutationOptions<UnbindShortcutMutation, UnbindShortcutMutationVariables>;
export const SavePlacementDocument = gql`
    mutation SavePlacement($input: SavePlacementInput!) {
  savePlacement(input: $input) {
    ...SpacePlacement
  }
}
    ${SpacePlacementFragmentDoc}`;
export type SavePlacementMutationFn = Apollo.MutationFunction<SavePlacementMutation, SavePlacementMutationVariables>;

/**
 * __useSavePlacementMutation__
 *
 * To run a mutation, you first call `useSavePlacementMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSavePlacementMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [savePlacementMutation, { data, loading, error }] = useSavePlacementMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useSavePlacementMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SavePlacementMutation, SavePlacementMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SavePlacementMutation, SavePlacementMutationVariables>(SavePlacementDocument, options);
      }
export type SavePlacementMutationHookResult = ReturnType<typeof useSavePlacementMutation>;
export type SavePlacementMutationResult = Apollo.MutationResult<SavePlacementMutation>;
export type SavePlacementMutationOptions = Apollo.BaseMutationOptions<SavePlacementMutation, SavePlacementMutationVariables>;
export const ResetPlacementDocument = gql`
    mutation ResetPlacement($input: ResetPlacementInput!) {
  resetPlacement(input: $input)
}
    `;
export type ResetPlacementMutationFn = Apollo.MutationFunction<ResetPlacementMutation, ResetPlacementMutationVariables>;

/**
 * __useResetPlacementMutation__
 *
 * To run a mutation, you first call `useResetPlacementMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useResetPlacementMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [resetPlacementMutation, { data, loading, error }] = useResetPlacementMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useResetPlacementMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ResetPlacementMutation, ResetPlacementMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ResetPlacementMutation, ResetPlacementMutationVariables>(ResetPlacementDocument, options);
      }
export type ResetPlacementMutationHookResult = ReturnType<typeof useResetPlacementMutation>;
export type ResetPlacementMutationResult = Apollo.MutationResult<ResetPlacementMutation>;
export type ResetPlacementMutationOptions = Apollo.BaseMutationOptions<ResetPlacementMutation, ResetPlacementMutationVariables>;
export const DeleteImplementationDocument = gql`
    mutation DeleteImplementation($id: ID!) {
  deleteImplementation(input: {implementation: $id})
}
    `;
export type DeleteImplementationMutationFn = Apollo.MutationFunction<DeleteImplementationMutation, DeleteImplementationMutationVariables>;

/**
 * __useDeleteImplementationMutation__
 *
 * To run a mutation, you first call `useDeleteImplementationMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteImplementationMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteImplementationMutation, { data, loading, error }] = useDeleteImplementationMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteImplementationMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteImplementationMutation, DeleteImplementationMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteImplementationMutation, DeleteImplementationMutationVariables>(DeleteImplementationDocument, options);
      }
export type DeleteImplementationMutationHookResult = ReturnType<typeof useDeleteImplementationMutation>;
export type DeleteImplementationMutationResult = Apollo.MutationResult<DeleteImplementationMutation>;
export type DeleteImplementationMutationOptions = Apollo.BaseMutationOptions<DeleteImplementationMutation, DeleteImplementationMutationVariables>;
export const CreateHigherOrderImplementationDocument = gql`
    mutation CreateHigherOrderImplementation($input: CreateHigherOrderImplementationInput!) {
  createHigherOrderImplementation(input: $input) {
    ...ListImplementation
  }
}
    ${ListImplementationFragmentDoc}`;
export type CreateHigherOrderImplementationMutationFn = Apollo.MutationFunction<CreateHigherOrderImplementationMutation, CreateHigherOrderImplementationMutationVariables>;

/**
 * __useCreateHigherOrderImplementationMutation__
 *
 * To run a mutation, you first call `useCreateHigherOrderImplementationMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateHigherOrderImplementationMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createHigherOrderImplementationMutation, { data, loading, error }] = useCreateHigherOrderImplementationMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateHigherOrderImplementationMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateHigherOrderImplementationMutation, CreateHigherOrderImplementationMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateHigherOrderImplementationMutation, CreateHigherOrderImplementationMutationVariables>(CreateHigherOrderImplementationDocument, options);
      }
export type CreateHigherOrderImplementationMutationHookResult = ReturnType<typeof useCreateHigherOrderImplementationMutation>;
export type CreateHigherOrderImplementationMutationResult = Apollo.MutationResult<CreateHigherOrderImplementationMutation>;
export type CreateHigherOrderImplementationMutationOptions = Apollo.BaseMutationOptions<CreateHigherOrderImplementationMutation, CreateHigherOrderImplementationMutationVariables>;
export const RegisterModuleDocument = gql`
    mutation RegisterModule($input: RegisterModuleInput!) {
  registerModule(input: $input) {
    ...Module
  }
}
    ${ModuleFragmentDoc}`;
export type RegisterModuleMutationFn = Apollo.MutationFunction<RegisterModuleMutation, RegisterModuleMutationVariables>;

/**
 * __useRegisterModuleMutation__
 *
 * To run a mutation, you first call `useRegisterModuleMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRegisterModuleMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [registerModuleMutation, { data, loading, error }] = useRegisterModuleMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRegisterModuleMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RegisterModuleMutation, RegisterModuleMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RegisterModuleMutation, RegisterModuleMutationVariables>(RegisterModuleDocument, options);
      }
export type RegisterModuleMutationHookResult = ReturnType<typeof useRegisterModuleMutation>;
export type RegisterModuleMutationResult = Apollo.MutationResult<RegisterModuleMutation>;
export type RegisterModuleMutationOptions = Apollo.BaseMutationOptions<RegisterModuleMutation, RegisterModuleMutationVariables>;
export const ConstantActionDocument = gql`
    query ConstantAction($id: ID!) {
  action(id: $id) {
    ...GraphNodeAction
  }
}
    ${GraphNodeActionFragmentDoc}`;

/**
 * __useConstantActionQuery__
 *
 * To run a query within a React component, call `useConstantActionQuery` and pass it any options that fit your needs.
 * When your component renders, `useConstantActionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useConstantActionQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useConstantActionQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ConstantActionQuery, ConstantActionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ConstantActionQuery, ConstantActionQueryVariables>(ConstantActionDocument, options);
      }
export function useConstantActionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ConstantActionQuery, ConstantActionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ConstantActionQuery, ConstantActionQueryVariables>(ConstantActionDocument, options);
        }
export type ConstantActionQueryHookResult = ReturnType<typeof useConstantActionQuery>;
export type ConstantActionLazyQueryHookResult = ReturnType<typeof useConstantActionLazyQuery>;
export type ConstantActionQueryResult = Apollo.QueryResult<ConstantActionQuery, ConstantActionQueryVariables>;
export const ActionIdByHashDocument = gql`
    query ActionIdByHash($hash: ActionHash!) {
  action(hash: $hash) {
    id
    stateful
    implementations {
      id
      agent {
        id
        kind
        active
      }
    }
  }
}
    `;

/**
 * __useActionIdByHashQuery__
 *
 * To run a query within a React component, call `useActionIdByHashQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionIdByHashQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionIdByHashQuery({
 *   variables: {
 *      hash: // value for 'hash'
 *   },
 * });
 */
export function useActionIdByHashQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionIdByHashQuery, ActionIdByHashQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionIdByHashQuery, ActionIdByHashQueryVariables>(ActionIdByHashDocument, options);
      }
export function useActionIdByHashLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionIdByHashQuery, ActionIdByHashQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionIdByHashQuery, ActionIdByHashQueryVariables>(ActionIdByHashDocument, options);
        }
export type ActionIdByHashQueryHookResult = ReturnType<typeof useActionIdByHashQuery>;
export type ActionIdByHashLazyQueryHookResult = ReturnType<typeof useActionIdByHashLazyQuery>;
export type ActionIdByHashQueryResult = Apollo.QueryResult<ActionIdByHashQuery, ActionIdByHashQueryVariables>;
export const ActionStatefulByHashDocument = gql`
    query ActionStatefulByHash($hash: ActionHash!) {
  action(hash: $hash) {
    id
    name
    hash
    stateful
  }
}
    `;

/**
 * __useActionStatefulByHashQuery__
 *
 * To run a query within a React component, call `useActionStatefulByHashQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionStatefulByHashQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionStatefulByHashQuery({
 *   variables: {
 *      hash: // value for 'hash'
 *   },
 * });
 */
export function useActionStatefulByHashQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionStatefulByHashQuery, ActionStatefulByHashQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionStatefulByHashQuery, ActionStatefulByHashQueryVariables>(ActionStatefulByHashDocument, options);
      }
export function useActionStatefulByHashLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionStatefulByHashQuery, ActionStatefulByHashQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionStatefulByHashQuery, ActionStatefulByHashQueryVariables>(ActionStatefulByHashDocument, options);
        }
export type ActionStatefulByHashQueryHookResult = ReturnType<typeof useActionStatefulByHashQuery>;
export type ActionStatefulByHashLazyQueryHookResult = ReturnType<typeof useActionStatefulByHashLazyQuery>;
export type ActionStatefulByHashQueryResult = Apollo.QueryResult<ActionStatefulByHashQuery, ActionStatefulByHashQueryVariables>;
export const AllActionsDocument = gql`
    query AllActions($pagination: OffsetPaginationInput, $filters: ActionFilter, $ordering: [ActionOrder!]) {
  actions(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListAction
  }
}
    ${ListActionFragmentDoc}`;

/**
 * __useAllActionsQuery__
 *
 * To run a query within a React component, call `useAllActionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAllActionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAllActionsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useAllActionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AllActionsQuery, AllActionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AllActionsQuery, AllActionsQueryVariables>(AllActionsDocument, options);
      }
export function useAllActionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AllActionsQuery, AllActionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AllActionsQuery, AllActionsQueryVariables>(AllActionsDocument, options);
        }
export type AllActionsQueryHookResult = ReturnType<typeof useAllActionsQuery>;
export type AllActionsLazyQueryHookResult = ReturnType<typeof useAllActionsLazyQuery>;
export type AllActionsQueryResult = Apollo.QueryResult<AllActionsQuery, AllActionsQueryVariables>;
export const ReplyerActionsDocument = gql`
    query ReplyerActions($filters: ActionFilter, $pagination: OffsetPaginationInput) {
  actions(filters: $filters, pagination: $pagination) {
    ...ListAction
    latestTask {
      id
      args
    }
    implementations {
      ...ReplyerImplementation
    }
  }
}
    ${ListActionFragmentDoc}
${ReplyerImplementationFragmentDoc}`;

/**
 * __useReplyerActionsQuery__
 *
 * To run a query within a React component, call `useReplyerActionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useReplyerActionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useReplyerActionsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useReplyerActionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ReplyerActionsQuery, ReplyerActionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ReplyerActionsQuery, ReplyerActionsQueryVariables>(ReplyerActionsDocument, options);
      }
export function useReplyerActionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ReplyerActionsQuery, ReplyerActionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ReplyerActionsQuery, ReplyerActionsQueryVariables>(ReplyerActionsDocument, options);
        }
export type ReplyerActionsQueryHookResult = ReturnType<typeof useReplyerActionsQuery>;
export type ReplyerActionsLazyQueryHookResult = ReturnType<typeof useReplyerActionsLazyQuery>;
export type ReplyerActionsQueryResult = Apollo.QueryResult<ReplyerActionsQuery, ReplyerActionsQueryVariables>;
export const BrowseActionsDocument = gql`
    query BrowseActions($pagination: OffsetPaginationInput, $filters: ActionFilter, $ordering: [ActionOrder!]) {
  actions(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...BrowseAction
  }
}
    ${BrowseActionFragmentDoc}`;

/**
 * __useBrowseActionsQuery__
 *
 * To run a query within a React component, call `useBrowseActionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useBrowseActionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBrowseActionsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useBrowseActionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<BrowseActionsQuery, BrowseActionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BrowseActionsQuery, BrowseActionsQueryVariables>(BrowseActionsDocument, options);
      }
export function useBrowseActionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BrowseActionsQuery, BrowseActionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BrowseActionsQuery, BrowseActionsQueryVariables>(BrowseActionsDocument, options);
        }
export type BrowseActionsQueryHookResult = ReturnType<typeof useBrowseActionsQuery>;
export type BrowseActionsLazyQueryHookResult = ReturnType<typeof useBrowseActionsLazyQuery>;
export type BrowseActionsQueryResult = Apollo.QueryResult<BrowseActionsQuery, BrowseActionsQueryVariables>;
export const ActionOverviewDocument = gql`
    query ActionOverview($id: ID!) {
  action(id: $id) {
    ...ActionOverview
  }
}
    ${ActionOverviewFragmentDoc}`;

/**
 * __useActionOverviewQuery__
 *
 * To run a query within a React component, call `useActionOverviewQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionOverviewQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionOverviewQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useActionOverviewQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionOverviewQuery, ActionOverviewQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionOverviewQuery, ActionOverviewQueryVariables>(ActionOverviewDocument, options);
      }
export function useActionOverviewLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionOverviewQuery, ActionOverviewQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionOverviewQuery, ActionOverviewQueryVariables>(ActionOverviewDocument, options);
        }
export type ActionOverviewQueryHookResult = ReturnType<typeof useActionOverviewQuery>;
export type ActionOverviewLazyQueryHookResult = ReturnType<typeof useActionOverviewLazyQuery>;
export type ActionOverviewQueryResult = Apollo.QueryResult<ActionOverviewQuery, ActionOverviewQueryVariables>;
export const ActionHashDocument = gql`
    query ActionHash($id: ID!) {
  action(id: $id) {
    id
    hash
  }
}
    `;

/**
 * __useActionHashQuery__
 *
 * To run a query within a React component, call `useActionHashQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionHashQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionHashQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useActionHashQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionHashQuery, ActionHashQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionHashQuery, ActionHashQueryVariables>(ActionHashDocument, options);
      }
export function useActionHashLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionHashQuery, ActionHashQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionHashQuery, ActionHashQueryVariables>(ActionHashDocument, options);
        }
export type ActionHashQueryHookResult = ReturnType<typeof useActionHashQuery>;
export type ActionHashLazyQueryHookResult = ReturnType<typeof useActionHashLazyQuery>;
export type ActionHashQueryResult = Apollo.QueryResult<ActionHashQuery, ActionHashQueryVariables>;
export const AllPrimaryActionsDocument = gql`
    query AllPrimaryActions($pagination: OffsetPaginationInput, $filters: ActionFilter, $ordering: [ActionOrder!]) {
  actions(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...PrimaryAction
  }
}
    ${PrimaryActionFragmentDoc}`;

/**
 * __useAllPrimaryActionsQuery__
 *
 * To run a query within a React component, call `useAllPrimaryActionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAllPrimaryActionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAllPrimaryActionsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useAllPrimaryActionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AllPrimaryActionsQuery, AllPrimaryActionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AllPrimaryActionsQuery, AllPrimaryActionsQueryVariables>(AllPrimaryActionsDocument, options);
      }
export function useAllPrimaryActionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AllPrimaryActionsQuery, AllPrimaryActionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AllPrimaryActionsQuery, AllPrimaryActionsQueryVariables>(AllPrimaryActionsDocument, options);
        }
export type AllPrimaryActionsQueryHookResult = ReturnType<typeof useAllPrimaryActionsQuery>;
export type AllPrimaryActionsLazyQueryHookResult = ReturnType<typeof useAllPrimaryActionsLazyQuery>;
export type AllPrimaryActionsQueryResult = Apollo.QueryResult<AllPrimaryActionsQuery, AllPrimaryActionsQueryVariables>;
export const DetailActionDocument = gql`
    query DetailAction($id: ID!) {
  action(id: $id) {
    ...DetailAction
  }
}
    ${DetailActionFragmentDoc}`;

/**
 * __useDetailActionQuery__
 *
 * To run a query within a React component, call `useDetailActionQuery` and pass it any options that fit your needs.
 * When your component renders, `useDetailActionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDetailActionQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDetailActionQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DetailActionQuery, DetailActionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DetailActionQuery, DetailActionQueryVariables>(DetailActionDocument, options);
      }
export function useDetailActionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DetailActionQuery, DetailActionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DetailActionQuery, DetailActionQueryVariables>(DetailActionDocument, options);
        }
export type DetailActionQueryHookResult = ReturnType<typeof useDetailActionQuery>;
export type DetailActionLazyQueryHookResult = ReturnType<typeof useDetailActionLazyQuery>;
export type DetailActionQueryResult = Apollo.QueryResult<DetailActionQuery, DetailActionQueryVariables>;
export const HoverActionDocument = gql`
    query HoverAction($id: ID!) {
  action(id: $id) {
    ...HoverAction
  }
}
    ${HoverActionFragmentDoc}`;

/**
 * __useHoverActionQuery__
 *
 * To run a query within a React component, call `useHoverActionQuery` and pass it any options that fit your needs.
 * When your component renders, `useHoverActionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useHoverActionQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useHoverActionQuery(baseOptions: ApolloReactHooks.QueryHookOptions<HoverActionQuery, HoverActionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<HoverActionQuery, HoverActionQueryVariables>(HoverActionDocument, options);
      }
export function useHoverActionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<HoverActionQuery, HoverActionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<HoverActionQuery, HoverActionQueryVariables>(HoverActionDocument, options);
        }
export type HoverActionQueryHookResult = ReturnType<typeof useHoverActionQuery>;
export type HoverActionLazyQueryHookResult = ReturnType<typeof useHoverActionLazyQuery>;
export type HoverActionQueryResult = Apollo.QueryResult<HoverActionQuery, HoverActionQueryVariables>;
export const SimilarActionsDocument = gql`
    query SimilarActions($id: ID!, $limit: Int!) {
  similarActions(action: $id, limit: $limit) {
    ...ListAction
  }
}
    ${ListActionFragmentDoc}`;

/**
 * __useSimilarActionsQuery__
 *
 * To run a query within a React component, call `useSimilarActionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useSimilarActionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSimilarActionsQuery({
 *   variables: {
 *      id: // value for 'id'
 *      limit: // value for 'limit'
 *   },
 * });
 */
export function useSimilarActionsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<SimilarActionsQuery, SimilarActionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SimilarActionsQuery, SimilarActionsQueryVariables>(SimilarActionsDocument, options);
      }
export function useSimilarActionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SimilarActionsQuery, SimilarActionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SimilarActionsQuery, SimilarActionsQueryVariables>(SimilarActionsDocument, options);
        }
export type SimilarActionsQueryHookResult = ReturnType<typeof useSimilarActionsQuery>;
export type SimilarActionsLazyQueryHookResult = ReturnType<typeof useSimilarActionsLazyQuery>;
export type SimilarActionsQueryResult = Apollo.QueryResult<SimilarActionsQuery, SimilarActionsQueryVariables>;
export const ActionSignatureByHashDocument = gql`
    query ActionSignatureByHash($hash: ActionHash!) {
  action(hash: $hash) {
    id
    name
    description
    hash
    kind
    key
    version
    app {
      identifier
    }
    ...Ports
  }
}
    ${PortsFragmentDoc}`;

/**
 * __useActionSignatureByHashQuery__
 *
 * To run a query within a React component, call `useActionSignatureByHashQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionSignatureByHashQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionSignatureByHashQuery({
 *   variables: {
 *      hash: // value for 'hash'
 *   },
 * });
 */
export function useActionSignatureByHashQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionSignatureByHashQuery, ActionSignatureByHashQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionSignatureByHashQuery, ActionSignatureByHashQueryVariables>(ActionSignatureByHashDocument, options);
      }
export function useActionSignatureByHashLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionSignatureByHashQuery, ActionSignatureByHashQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionSignatureByHashQuery, ActionSignatureByHashQueryVariables>(ActionSignatureByHashDocument, options);
        }
export type ActionSignatureByHashQueryHookResult = ReturnType<typeof useActionSignatureByHashQuery>;
export type ActionSignatureByHashLazyQueryHookResult = ReturnType<typeof useActionSignatureByHashLazyQuery>;
export type ActionSignatureByHashQueryResult = Apollo.QueryResult<ActionSignatureByHashQuery, ActionSignatureByHashQueryVariables>;
export const RunTaskDocument = gql`
    query RunTask($id: ID!) {
  task(id: $id) {
    ...RunTask
  }
}
    ${RunTaskFragmentDoc}`;

/**
 * __useRunTaskQuery__
 *
 * To run a query within a React component, call `useRunTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useRunTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useRunTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useRunTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<RunTaskQuery, RunTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<RunTaskQuery, RunTaskQueryVariables>(RunTaskDocument, options);
      }
export function useRunTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<RunTaskQuery, RunTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<RunTaskQuery, RunTaskQueryVariables>(RunTaskDocument, options);
        }
export type RunTaskQueryHookResult = ReturnType<typeof useRunTaskQuery>;
export type RunTaskLazyQueryHookResult = ReturnType<typeof useRunTaskLazyQuery>;
export type RunTaskQueryResult = Apollo.QueryResult<RunTaskQuery, RunTaskQueryVariables>;
export const ActionBloksDocument = gql`
    query ActionBloks($id: ID!) {
  action(id: $id) {
    id
    bloks {
      ...ActionBlok
    }
    assignBloks {
      ...ActionBlok
    }
  }
}
    ${ActionBlokFragmentDoc}`;

/**
 * __useActionBloksQuery__
 *
 * To run a query within a React component, call `useActionBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionBloksQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useActionBloksQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionBloksQuery, ActionBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionBloksQuery, ActionBloksQueryVariables>(ActionBloksDocument, options);
      }
export function useActionBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionBloksQuery, ActionBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionBloksQuery, ActionBloksQueryVariables>(ActionBloksDocument, options);
        }
export type ActionBloksQueryHookResult = ReturnType<typeof useActionBloksQuery>;
export type ActionBloksLazyQueryHookResult = ReturnType<typeof useActionBloksLazyQuery>;
export type ActionBloksQueryResult = Apollo.QueryResult<ActionBloksQuery, ActionBloksQueryVariables>;
export const AgentsDocument = gql`
    query Agents($pagination: OffsetPaginationInput, $filters: AgentFilter, $ordering: [AgentOrder!]) {
  agents(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListAgent
  }
}
    ${ListAgentFragmentDoc}`;

/**
 * __useAgentsQuery__
 *
 * To run a query within a React component, call `useAgentsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useAgentsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AgentsQuery, AgentsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentsQuery, AgentsQueryVariables>(AgentsDocument, options);
      }
export function useAgentsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentsQuery, AgentsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentsQuery, AgentsQueryVariables>(AgentsDocument, options);
        }
export type AgentsQueryHookResult = ReturnType<typeof useAgentsQuery>;
export type AgentsLazyQueryHookResult = ReturnType<typeof useAgentsLazyQuery>;
export type AgentsQueryResult = Apollo.QueryResult<AgentsQuery, AgentsQueryVariables>;
export const AgentCountsDocument = gql`
    query AgentCounts($filters: AgentFilter, $online: AgentFilter) {
  total: agentStats(filters: $filters) {
    count
  }
  online: agentStats(filters: $online) {
    count
  }
}
    `;

/**
 * __useAgentCountsQuery__
 *
 * To run a query within a React component, call `useAgentCountsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentCountsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentCountsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      online: // value for 'online'
 *   },
 * });
 */
export function useAgentCountsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AgentCountsQuery, AgentCountsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentCountsQuery, AgentCountsQueryVariables>(AgentCountsDocument, options);
      }
export function useAgentCountsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentCountsQuery, AgentCountsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentCountsQuery, AgentCountsQueryVariables>(AgentCountsDocument, options);
        }
export type AgentCountsQueryHookResult = ReturnType<typeof useAgentCountsQuery>;
export type AgentCountsLazyQueryHookResult = ReturnType<typeof useAgentCountsLazyQuery>;
export type AgentCountsQueryResult = Apollo.QueryResult<AgentCountsQuery, AgentCountsQueryVariables>;
export const AgentDocument = gql`
    query Agent($id: ID!) {
  agent(id: $id) {
    ...Agent
  }
}
    ${AgentFragmentDoc}`;

/**
 * __useAgentQuery__
 *
 * To run a query within a React component, call `useAgentQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useAgentQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentQuery, AgentQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentQuery, AgentQueryVariables>(AgentDocument, options);
      }
export function useAgentLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentQuery, AgentQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentQuery, AgentQueryVariables>(AgentDocument, options);
        }
export type AgentQueryHookResult = ReturnType<typeof useAgentQuery>;
export type AgentLazyQueryHookResult = ReturnType<typeof useAgentLazyQuery>;
export type AgentQueryResult = Apollo.QueryResult<AgentQuery, AgentQueryVariables>;
export const AgentsForProtocolDocument = gql`
    query AgentsForProtocol($ids: [ID!]!) {
  agents(filters: {ids: $ids}, pagination: {limit: 100}) {
    ...ProtocolAgent
  }
}
    ${ProtocolAgentFragmentDoc}`;

/**
 * __useAgentsForProtocolQuery__
 *
 * To run a query within a React component, call `useAgentsForProtocolQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentsForProtocolQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentsForProtocolQuery({
 *   variables: {
 *      ids: // value for 'ids'
 *   },
 * });
 */
export function useAgentsForProtocolQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentsForProtocolQuery, AgentsForProtocolQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentsForProtocolQuery, AgentsForProtocolQueryVariables>(AgentsForProtocolDocument, options);
      }
export function useAgentsForProtocolLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentsForProtocolQuery, AgentsForProtocolQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentsForProtocolQuery, AgentsForProtocolQueryVariables>(AgentsForProtocolDocument, options);
        }
export type AgentsForProtocolQueryHookResult = ReturnType<typeof useAgentsForProtocolQuery>;
export type AgentsForProtocolLazyQueryHookResult = ReturnType<typeof useAgentsForProtocolLazyQuery>;
export type AgentsForProtocolQueryResult = Apollo.QueryResult<AgentsForProtocolQuery, AgentsForProtocolQueryVariables>;
export const AgentForProtocolDocument = gql`
    query AgentForProtocol($id: ID!) {
  agent(id: $id) {
    ...ProtocolAgent
  }
}
    ${ProtocolAgentFragmentDoc}`;

/**
 * __useAgentForProtocolQuery__
 *
 * To run a query within a React component, call `useAgentForProtocolQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentForProtocolQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentForProtocolQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useAgentForProtocolQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentForProtocolQuery, AgentForProtocolQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentForProtocolQuery, AgentForProtocolQueryVariables>(AgentForProtocolDocument, options);
      }
export function useAgentForProtocolLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentForProtocolQuery, AgentForProtocolQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentForProtocolQuery, AgentForProtocolQueryVariables>(AgentForProtocolDocument, options);
        }
export type AgentForProtocolQueryHookResult = ReturnType<typeof useAgentForProtocolQuery>;
export type AgentForProtocolLazyQueryHookResult = ReturnType<typeof useAgentForProtocolLazyQuery>;
export type AgentForProtocolQueryResult = Apollo.QueryResult<AgentForProtocolQuery, AgentForProtocolQueryVariables>;
export const AgentOptionsDocument = gql`
    query AgentOptions($search: String, $values: [ID!], $dependency: ID, $requires: [RequiresInput!]) {
  options: agents(
    filters: {search: $search, ids: $values, dependency: $dependency, requires: $requires}
    pagination: {limit: 10}
  ) {
    value: id
    label: name
  }
}
    `;

/**
 * __useAgentOptionsQuery__
 *
 * To run a query within a React component, call `useAgentOptionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentOptionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentOptionsQuery({
 *   variables: {
 *      search: // value for 'search'
 *      values: // value for 'values'
 *      dependency: // value for 'dependency'
 *      requires: // value for 'requires'
 *   },
 * });
 */
export function useAgentOptionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AgentOptionsQuery, AgentOptionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentOptionsQuery, AgentOptionsQueryVariables>(AgentOptionsDocument, options);
      }
export function useAgentOptionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentOptionsQuery, AgentOptionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentOptionsQuery, AgentOptionsQueryVariables>(AgentOptionsDocument, options);
        }
export type AgentOptionsQueryHookResult = ReturnType<typeof useAgentOptionsQuery>;
export type AgentOptionsLazyQueryHookResult = ReturnType<typeof useAgentOptionsLazyQuery>;
export type AgentOptionsQueryResult = Apollo.QueryResult<AgentOptionsQuery, AgentOptionsQueryVariables>;
export const AgentForDependencyDocument = gql`
    query AgentForDependency($search: String, $values: [ID!], $dependency: ID, $blokDependency: ID) {
  agents: agents(
    filters: {search: $search, ids: $values, dependency: $dependency, blokDependency: $blokDependency}
    pagination: {limit: 10}
  ) {
    ...ListAgent
  }
}
    ${ListAgentFragmentDoc}`;

/**
 * __useAgentForDependencyQuery__
 *
 * To run a query within a React component, call `useAgentForDependencyQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentForDependencyQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentForDependencyQuery({
 *   variables: {
 *      search: // value for 'search'
 *      values: // value for 'values'
 *      dependency: // value for 'dependency'
 *      blokDependency: // value for 'blokDependency'
 *   },
 * });
 */
export function useAgentForDependencyQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AgentForDependencyQuery, AgentForDependencyQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentForDependencyQuery, AgentForDependencyQueryVariables>(AgentForDependencyDocument, options);
      }
export function useAgentForDependencyLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentForDependencyQuery, AgentForDependencyQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentForDependencyQuery, AgentForDependencyQueryVariables>(AgentForDependencyDocument, options);
        }
export type AgentForDependencyQueryHookResult = ReturnType<typeof useAgentForDependencyQuery>;
export type AgentForDependencyLazyQueryHookResult = ReturnType<typeof useAgentForDependencyLazyQuery>;
export type AgentForDependencyQueryResult = Apollo.QueryResult<AgentForDependencyQuery, AgentForDependencyQueryVariables>;
export const HoverAgentDocument = gql`
    query HoverAgent($id: ID!) {
  agent(id: $id) {
    ...HoverAgent
  }
}
    ${HoverAgentFragmentDoc}`;

/**
 * __useHoverAgentQuery__
 *
 * To run a query within a React component, call `useHoverAgentQuery` and pass it any options that fit your needs.
 * When your component renders, `useHoverAgentQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useHoverAgentQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useHoverAgentQuery(baseOptions: ApolloReactHooks.QueryHookOptions<HoverAgentQuery, HoverAgentQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<HoverAgentQuery, HoverAgentQueryVariables>(HoverAgentDocument, options);
      }
export function useHoverAgentLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<HoverAgentQuery, HoverAgentQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<HoverAgentQuery, HoverAgentQueryVariables>(HoverAgentDocument, options);
        }
export type HoverAgentQueryHookResult = ReturnType<typeof useHoverAgentQuery>;
export type HoverAgentLazyQueryHookResult = ReturnType<typeof useHoverAgentLazyQuery>;
export type HoverAgentQueryResult = Apollo.QueryResult<HoverAgentQuery, HoverAgentQueryVariables>;
export const ProfileFeedAgentsDocument = gql`
    query ProfileFeedAgents($filters: AgentFilter, $pagination: OffsetPaginationInput) {
  agents(
    filters: $filters
    pagination: $pagination
    ordering: [{installedAt: DESC}]
  ) {
    ...ListAgent
    installedAt
  }
}
    ${ListAgentFragmentDoc}`;

/**
 * __useProfileFeedAgentsQuery__
 *
 * To run a query within a React component, call `useProfileFeedAgentsQuery` and pass it any options that fit your needs.
 * When your component renders, `useProfileFeedAgentsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useProfileFeedAgentsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useProfileFeedAgentsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ProfileFeedAgentsQuery, ProfileFeedAgentsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ProfileFeedAgentsQuery, ProfileFeedAgentsQueryVariables>(ProfileFeedAgentsDocument, options);
      }
export function useProfileFeedAgentsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ProfileFeedAgentsQuery, ProfileFeedAgentsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ProfileFeedAgentsQuery, ProfileFeedAgentsQueryVariables>(ProfileFeedAgentsDocument, options);
        }
export type ProfileFeedAgentsQueryHookResult = ReturnType<typeof useProfileFeedAgentsQuery>;
export type ProfileFeedAgentsLazyQueryHookResult = ReturnType<typeof useProfileFeedAgentsLazyQuery>;
export type ProfileFeedAgentsQueryResult = Apollo.QueryResult<ProfileFeedAgentsQuery, ProfileFeedAgentsQueryVariables>;
export const AgentOpenTasksDocument = gql`
    query AgentOpenTasks($agent: ID!) {
  taskStats(filters: {agent: $agent, isDone: false}) {
    count
  }
}
    `;

/**
 * __useAgentOpenTasksQuery__
 *
 * To run a query within a React component, call `useAgentOpenTasksQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentOpenTasksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentOpenTasksQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *   },
 * });
 */
export function useAgentOpenTasksQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentOpenTasksQuery, AgentOpenTasksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentOpenTasksQuery, AgentOpenTasksQueryVariables>(AgentOpenTasksDocument, options);
      }
export function useAgentOpenTasksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentOpenTasksQuery, AgentOpenTasksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentOpenTasksQuery, AgentOpenTasksQueryVariables>(AgentOpenTasksDocument, options);
        }
export type AgentOpenTasksQueryHookResult = ReturnType<typeof useAgentOpenTasksQuery>;
export type AgentOpenTasksLazyQueryHookResult = ReturnType<typeof useAgentOpenTasksLazyQuery>;
export type AgentOpenTasksQueryResult = Apollo.QueryResult<AgentOpenTasksQuery, AgentOpenTasksQueryVariables>;
export const MyAllowancesDocument = gql`
    query MyAllowances($action: ID) {
  myAllowances(action: $action) {
    ...ActionAllowance
  }
}
    ${ActionAllowanceFragmentDoc}`;

/**
 * __useMyAllowancesQuery__
 *
 * To run a query within a React component, call `useMyAllowancesQuery` and pass it any options that fit your needs.
 * When your component renders, `useMyAllowancesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMyAllowancesQuery({
 *   variables: {
 *      action: // value for 'action'
 *   },
 * });
 */
export function useMyAllowancesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MyAllowancesQuery, MyAllowancesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MyAllowancesQuery, MyAllowancesQueryVariables>(MyAllowancesDocument, options);
      }
export function useMyAllowancesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MyAllowancesQuery, MyAllowancesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MyAllowancesQuery, MyAllowancesQueryVariables>(MyAllowancesDocument, options);
        }
export type MyAllowancesQueryHookResult = ReturnType<typeof useMyAllowancesQuery>;
export type MyAllowancesLazyQueryHookResult = ReturnType<typeof useMyAllowancesLazyQuery>;
export type MyAllowancesQueryResult = Apollo.QueryResult<MyAllowancesQuery, MyAllowancesQueryVariables>;
export const AgentAssetsDocument = gql`
    query AgentAssets($id: ID!) {
  agent(id: $id) {
    id
    assets {
      ...AgentAsset
    }
  }
}
    ${AgentAssetFragmentDoc}`;

/**
 * __useAgentAssetsQuery__
 *
 * To run a query within a React component, call `useAgentAssetsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentAssetsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentAssetsQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useAgentAssetsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentAssetsQuery, AgentAssetsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentAssetsQuery, AgentAssetsQueryVariables>(AgentAssetsDocument, options);
      }
export function useAgentAssetsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentAssetsQuery, AgentAssetsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentAssetsQuery, AgentAssetsQueryVariables>(AgentAssetsDocument, options);
        }
export type AgentAssetsQueryHookResult = ReturnType<typeof useAgentAssetsQuery>;
export type AgentAssetsLazyQueryHookResult = ReturnType<typeof useAgentAssetsLazyQuery>;
export type AgentAssetsQueryResult = Apollo.QueryResult<AgentAssetsQuery, AgentAssetsQueryVariables>;
export const AssetPolicyDocument = gql`
    query AssetPolicy {
  assetPolicy {
    model {
      ...ModelPolicy
    }
    image {
      maxSize
      maxSide
      formats
    }
  }
}
    ${ModelPolicyFragmentDoc}`;

/**
 * __useAssetPolicyQuery__
 *
 * To run a query within a React component, call `useAssetPolicyQuery` and pass it any options that fit your needs.
 * When your component renders, `useAssetPolicyQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAssetPolicyQuery({
 *   variables: {
 *   },
 * });
 */
export function useAssetPolicyQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<AssetPolicyQuery, AssetPolicyQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AssetPolicyQuery, AssetPolicyQueryVariables>(AssetPolicyDocument, options);
      }
export function useAssetPolicyLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AssetPolicyQuery, AssetPolicyQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AssetPolicyQuery, AssetPolicyQueryVariables>(AssetPolicyDocument, options);
        }
export type AssetPolicyQueryHookResult = ReturnType<typeof useAssetPolicyQuery>;
export type AssetPolicyLazyQueryHookResult = ReturnType<typeof useAssetPolicyLazyQuery>;
export type AssetPolicyQueryResult = Apollo.QueryResult<AssetPolicyQuery, AssetPolicyQueryVariables>;
export const BloksForModelsDocument = gql`
    query BloksForModels($refs: [String!]!) {
  bloksForModels(refs: $refs) {
    ...ModelBlok
    forModel
  }
}
    ${ModelBlokFragmentDoc}`;

/**
 * __useBloksForModelsQuery__
 *
 * To run a query within a React component, call `useBloksForModelsQuery` and pass it any options that fit your needs.
 * When your component renders, `useBloksForModelsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBloksForModelsQuery({
 *   variables: {
 *      refs: // value for 'refs'
 *   },
 * });
 */
export function useBloksForModelsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<BloksForModelsQuery, BloksForModelsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BloksForModelsQuery, BloksForModelsQueryVariables>(BloksForModelsDocument, options);
      }
export function useBloksForModelsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BloksForModelsQuery, BloksForModelsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BloksForModelsQuery, BloksForModelsQueryVariables>(BloksForModelsDocument, options);
        }
export type BloksForModelsQueryHookResult = ReturnType<typeof useBloksForModelsQuery>;
export type BloksForModelsLazyQueryHookResult = ReturnType<typeof useBloksForModelsLazyQuery>;
export type BloksForModelsQueryResult = Apollo.QueryResult<BloksForModelsQuery, BloksForModelsQueryVariables>;
export const AssetAccessDocument = gql`
    query AssetAccess($ref: String!) {
  asset(ref: $ref) {
    id
    file {
      ... on KulisseStore {
        id
        accessGrant {
          ...KulisseAccessGrant
        }
      }
      ... on MediaStore {
        id
        accessGrant {
          ...MediaAccessGrant
        }
      }
    }
  }
}
    ${KulisseAccessGrantFragmentDoc}
${MediaAccessGrantFragmentDoc}`;

/**
 * __useAssetAccessQuery__
 *
 * To run a query within a React component, call `useAssetAccessQuery` and pass it any options that fit your needs.
 * When your component renders, `useAssetAccessQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAssetAccessQuery({
 *   variables: {
 *      ref: // value for 'ref'
 *   },
 * });
 */
export function useAssetAccessQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AssetAccessQuery, AssetAccessQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AssetAccessQuery, AssetAccessQueryVariables>(AssetAccessDocument, options);
      }
export function useAssetAccessLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AssetAccessQuery, AssetAccessQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AssetAccessQuery, AssetAccessQueryVariables>(AssetAccessDocument, options);
        }
export type AssetAccessQueryHookResult = ReturnType<typeof useAssetAccessQuery>;
export type AssetAccessLazyQueryHookResult = ReturnType<typeof useAssetAccessLazyQuery>;
export type AssetAccessQueryResult = Apollo.QueryResult<AssetAccessQuery, AssetAccessQueryVariables>;
export const ListSchedulesDocument = gql`
    query ListSchedules($filters: ScheduleFilter, $ordering: [ScheduleOrder!] = [], $pagination: OffsetPaginationInput) {
  schedules(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListSchedule
  }
}
    ${ListScheduleFragmentDoc}`;

/**
 * __useListSchedulesQuery__
 *
 * To run a query within a React component, call `useListSchedulesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListSchedulesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListSchedulesQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListSchedulesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListSchedulesQuery, ListSchedulesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListSchedulesQuery, ListSchedulesQueryVariables>(ListSchedulesDocument, options);
      }
export function useListSchedulesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListSchedulesQuery, ListSchedulesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListSchedulesQuery, ListSchedulesQueryVariables>(ListSchedulesDocument, options);
        }
export type ListSchedulesQueryHookResult = ReturnType<typeof useListSchedulesQuery>;
export type ListSchedulesLazyQueryHookResult = ReturnType<typeof useListSchedulesLazyQuery>;
export type ListSchedulesQueryResult = Apollo.QueryResult<ListSchedulesQuery, ListSchedulesQueryVariables>;
export const ScheduleDocument = gql`
    query Schedule($id: ID!) {
  schedule(id: $id) {
    ...DetailSchedule
  }
}
    ${DetailScheduleFragmentDoc}`;

/**
 * __useScheduleQuery__
 *
 * To run a query within a React component, call `useScheduleQuery` and pass it any options that fit your needs.
 * When your component renders, `useScheduleQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useScheduleQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useScheduleQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ScheduleQuery, ScheduleQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ScheduleQuery, ScheduleQueryVariables>(ScheduleDocument, options);
      }
export function useScheduleLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ScheduleQuery, ScheduleQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ScheduleQuery, ScheduleQueryVariables>(ScheduleDocument, options);
        }
export type ScheduleQueryHookResult = ReturnType<typeof useScheduleQuery>;
export type ScheduleLazyQueryHookResult = ReturnType<typeof useScheduleLazyQuery>;
export type ScheduleQueryResult = Apollo.QueryResult<ScheduleQuery, ScheduleQueryVariables>;
export const ScheduleEnabledDocument = gql`
    query ScheduleEnabled($id: ID!) {
  schedule(id: $id) {
    id
    enabled
  }
}
    `;

/**
 * __useScheduleEnabledQuery__
 *
 * To run a query within a React component, call `useScheduleEnabledQuery` and pass it any options that fit your needs.
 * When your component renders, `useScheduleEnabledQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useScheduleEnabledQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useScheduleEnabledQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ScheduleEnabledQuery, ScheduleEnabledQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ScheduleEnabledQuery, ScheduleEnabledQueryVariables>(ScheduleEnabledDocument, options);
      }
export function useScheduleEnabledLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ScheduleEnabledQuery, ScheduleEnabledQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ScheduleEnabledQuery, ScheduleEnabledQueryVariables>(ScheduleEnabledDocument, options);
        }
export type ScheduleEnabledQueryHookResult = ReturnType<typeof useScheduleEnabledQuery>;
export type ScheduleEnabledLazyQueryHookResult = ReturnType<typeof useScheduleEnabledLazyQuery>;
export type ScheduleEnabledQueryResult = Apollo.QueryResult<ScheduleEnabledQuery, ScheduleEnabledQueryVariables>;
export const TriggerEnabledDocument = gql`
    query TriggerEnabled($id: ID!) {
  trigger(id: $id) {
    id
    enabled
  }
}
    `;

/**
 * __useTriggerEnabledQuery__
 *
 * To run a query within a React component, call `useTriggerEnabledQuery` and pass it any options that fit your needs.
 * When your component renders, `useTriggerEnabledQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTriggerEnabledQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTriggerEnabledQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TriggerEnabledQuery, TriggerEnabledQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TriggerEnabledQuery, TriggerEnabledQueryVariables>(TriggerEnabledDocument, options);
      }
export function useTriggerEnabledLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TriggerEnabledQuery, TriggerEnabledQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TriggerEnabledQuery, TriggerEnabledQueryVariables>(TriggerEnabledDocument, options);
        }
export type TriggerEnabledQueryHookResult = ReturnType<typeof useTriggerEnabledQuery>;
export type TriggerEnabledLazyQueryHookResult = ReturnType<typeof useTriggerEnabledLazyQuery>;
export type TriggerEnabledQueryResult = Apollo.QueryResult<TriggerEnabledQuery, TriggerEnabledQueryVariables>;
export const ListTriggersDocument = gql`
    query ListTriggers($filters: TriggerFilter, $ordering: [TriggerOrder!] = [], $pagination: OffsetPaginationInput) {
  triggers(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListTrigger
  }
}
    ${ListTriggerFragmentDoc}`;

/**
 * __useListTriggersQuery__
 *
 * To run a query within a React component, call `useListTriggersQuery` and pass it any options that fit your needs.
 * When your component renders, `useListTriggersQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListTriggersQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListTriggersQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListTriggersQuery, ListTriggersQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListTriggersQuery, ListTriggersQueryVariables>(ListTriggersDocument, options);
      }
export function useListTriggersLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListTriggersQuery, ListTriggersQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListTriggersQuery, ListTriggersQueryVariables>(ListTriggersDocument, options);
        }
export type ListTriggersQueryHookResult = ReturnType<typeof useListTriggersQuery>;
export type ListTriggersLazyQueryHookResult = ReturnType<typeof useListTriggersLazyQuery>;
export type ListTriggersQueryResult = Apollo.QueryResult<ListTriggersQuery, ListTriggersQueryVariables>;
export const TriggerDocument = gql`
    query Trigger($id: ID!) {
  trigger(id: $id) {
    ...DetailTrigger
  }
}
    ${DetailTriggerFragmentDoc}`;

/**
 * __useTriggerQuery__
 *
 * To run a query within a React component, call `useTriggerQuery` and pass it any options that fit your needs.
 * When your component renders, `useTriggerQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTriggerQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTriggerQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TriggerQuery, TriggerQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TriggerQuery, TriggerQueryVariables>(TriggerDocument, options);
      }
export function useTriggerLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TriggerQuery, TriggerQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TriggerQuery, TriggerQueryVariables>(TriggerDocument, options);
        }
export type TriggerQueryHookResult = ReturnType<typeof useTriggerQuery>;
export type TriggerLazyQueryHookResult = ReturnType<typeof useTriggerLazyQuery>;
export type TriggerQueryResult = Apollo.QueryResult<TriggerQuery, TriggerQueryVariables>;
export const ListSignalsDocument = gql`
    query ListSignals($filters: SignalFilter, $ordering: [SignalOrder!] = [], $pagination: OffsetPaginationInput) {
  signals(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListSignal
  }
}
    ${ListSignalFragmentDoc}`;

/**
 * __useListSignalsQuery__
 *
 * To run a query within a React component, call `useListSignalsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListSignalsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListSignalsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListSignalsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListSignalsQuery, ListSignalsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListSignalsQuery, ListSignalsQueryVariables>(ListSignalsDocument, options);
      }
export function useListSignalsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListSignalsQuery, ListSignalsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListSignalsQuery, ListSignalsQueryVariables>(ListSignalsDocument, options);
        }
export type ListSignalsQueryHookResult = ReturnType<typeof useListSignalsQuery>;
export type ListSignalsLazyQueryHookResult = ReturnType<typeof useListSignalsLazyQuery>;
export type ListSignalsQueryResult = Apollo.QueryResult<ListSignalsQuery, ListSignalsQueryVariables>;
export const SignalDocument = gql`
    query Signal($id: ID!) {
  signal(id: $id) {
    ...DetailSignal
  }
}
    ${DetailSignalFragmentDoc}`;

/**
 * __useSignalQuery__
 *
 * To run a query within a React component, call `useSignalQuery` and pass it any options that fit your needs.
 * When your component renders, `useSignalQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSignalQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useSignalQuery(baseOptions: ApolloReactHooks.QueryHookOptions<SignalQuery, SignalQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SignalQuery, SignalQueryVariables>(SignalDocument, options);
      }
export function useSignalLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SignalQuery, SignalQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SignalQuery, SignalQueryVariables>(SignalDocument, options);
        }
export type SignalQueryHookResult = ReturnType<typeof useSignalQuery>;
export type SignalLazyQueryHookResult = ReturnType<typeof useSignalLazyQuery>;
export type SignalQueryResult = Apollo.QueryResult<SignalQuery, SignalQueryVariables>;
export const ListFiringsDocument = gql`
    query ListFirings($filters: FiringFilter, $ordering: [FiringOrder!] = [], $pagination: OffsetPaginationInput) {
  firings(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListFiring
  }
}
    ${ListFiringFragmentDoc}`;

/**
 * __useListFiringsQuery__
 *
 * To run a query within a React component, call `useListFiringsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListFiringsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListFiringsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListFiringsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListFiringsQuery, ListFiringsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListFiringsQuery, ListFiringsQueryVariables>(ListFiringsDocument, options);
      }
export function useListFiringsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListFiringsQuery, ListFiringsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListFiringsQuery, ListFiringsQueryVariables>(ListFiringsDocument, options);
        }
export type ListFiringsQueryHookResult = ReturnType<typeof useListFiringsQuery>;
export type ListFiringsLazyQueryHookResult = ReturnType<typeof useListFiringsLazyQuery>;
export type ListFiringsQueryResult = Apollo.QueryResult<ListFiringsQuery, ListFiringsQueryVariables>;
export const ListWiregramsDocument = gql`
    query ListWiregrams($pagination: OffsetPaginationInput) {
  wiregrams(pagination: $pagination) {
    ...ListWiregram
  }
}
    ${ListWiregramFragmentDoc}`;

/**
 * __useListWiregramsQuery__
 *
 * To run a query within a React component, call `useListWiregramsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListWiregramsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListWiregramsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListWiregramsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListWiregramsQuery, ListWiregramsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListWiregramsQuery, ListWiregramsQueryVariables>(ListWiregramsDocument, options);
      }
export function useListWiregramsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListWiregramsQuery, ListWiregramsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListWiregramsQuery, ListWiregramsQueryVariables>(ListWiregramsDocument, options);
        }
export type ListWiregramsQueryHookResult = ReturnType<typeof useListWiregramsQuery>;
export type ListWiregramsLazyQueryHookResult = ReturnType<typeof useListWiregramsLazyQuery>;
export type ListWiregramsQueryResult = Apollo.QueryResult<ListWiregramsQuery, ListWiregramsQueryVariables>;
export const WiregramDocument = gql`
    query Wiregram($id: ID!) {
  wiregram(id: $id) {
    ...DetailWiregram
  }
}
    ${DetailWiregramFragmentDoc}`;

/**
 * __useWiregramQuery__
 *
 * To run a query within a React component, call `useWiregramQuery` and pass it any options that fit your needs.
 * When your component renders, `useWiregramQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWiregramQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useWiregramQuery(baseOptions: ApolloReactHooks.QueryHookOptions<WiregramQuery, WiregramQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<WiregramQuery, WiregramQueryVariables>(WiregramDocument, options);
      }
export function useWiregramLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<WiregramQuery, WiregramQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<WiregramQuery, WiregramQueryVariables>(WiregramDocument, options);
        }
export type WiregramQueryHookResult = ReturnType<typeof useWiregramQuery>;
export type WiregramLazyQueryHookResult = ReturnType<typeof useWiregramLazyQuery>;
export type WiregramQueryResult = Apollo.QueryResult<WiregramQuery, WiregramQueryVariables>;
export const FiringDocument = gql`
    query Firing($id: ID!) {
  firing(id: $id) {
    ...DetailFiring
  }
}
    ${DetailFiringFragmentDoc}`;

/**
 * __useFiringQuery__
 *
 * To run a query within a React component, call `useFiringQuery` and pass it any options that fit your needs.
 * When your component renders, `useFiringQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useFiringQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useFiringQuery(baseOptions: ApolloReactHooks.QueryHookOptions<FiringQuery, FiringQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<FiringQuery, FiringQueryVariables>(FiringDocument, options);
      }
export function useFiringLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<FiringQuery, FiringQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<FiringQuery, FiringQueryVariables>(FiringDocument, options);
        }
export type FiringQueryHookResult = ReturnType<typeof useFiringQuery>;
export type FiringLazyQueryHookResult = ReturnType<typeof useFiringLazyQuery>;
export type FiringQueryResult = Apollo.QueryResult<FiringQuery, FiringQueryVariables>;
export const ListServicesDocument = gql`
    query ListServices {
  services {
    ...ListService
  }
}
    ${ListServiceFragmentDoc}`;

/**
 * __useListServicesQuery__
 *
 * To run a query within a React component, call `useListServicesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListServicesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListServicesQuery({
 *   variables: {
 *   },
 * });
 */
export function useListServicesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListServicesQuery, ListServicesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListServicesQuery, ListServicesQueryVariables>(ListServicesDocument, options);
      }
export function useListServicesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListServicesQuery, ListServicesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListServicesQuery, ListServicesQueryVariables>(ListServicesDocument, options);
        }
export type ListServicesQueryHookResult = ReturnType<typeof useListServicesQuery>;
export type ListServicesLazyQueryHookResult = ReturnType<typeof useListServicesLazyQuery>;
export type ListServicesQueryResult = Apollo.QueryResult<ListServicesQuery, ListServicesQueryVariables>;
export const ServiceDocument = gql`
    query Service($id: ID!) {
  service(id: $id) {
    ...DetailService
  }
}
    ${DetailServiceFragmentDoc}`;

/**
 * __useServiceQuery__
 *
 * To run a query within a React component, call `useServiceQuery` and pass it any options that fit your needs.
 * When your component renders, `useServiceQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useServiceQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useServiceQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ServiceQuery, ServiceQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ServiceQuery, ServiceQueryVariables>(ServiceDocument, options);
      }
export function useServiceLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ServiceQuery, ServiceQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ServiceQuery, ServiceQueryVariables>(ServiceDocument, options);
        }
export type ServiceQueryHookResult = ReturnType<typeof useServiceQuery>;
export type ServiceLazyQueryHookResult = ReturnType<typeof useServiceLazyQuery>;
export type ServiceQueryResult = Apollo.QueryResult<ServiceQuery, ServiceQueryVariables>;
export const TriggerMatchingSignalsDocument = gql`
    query TriggerMatchingSignals($id: ID!) {
  trigger(id: $id) {
    id
    matchingSignals(limit: 20) {
      ...ListSignal
    }
  }
}
    ${ListSignalFragmentDoc}`;

/**
 * __useTriggerMatchingSignalsQuery__
 *
 * To run a query within a React component, call `useTriggerMatchingSignalsQuery` and pass it any options that fit your needs.
 * When your component renders, `useTriggerMatchingSignalsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTriggerMatchingSignalsQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTriggerMatchingSignalsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TriggerMatchingSignalsQuery, TriggerMatchingSignalsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TriggerMatchingSignalsQuery, TriggerMatchingSignalsQueryVariables>(TriggerMatchingSignalsDocument, options);
      }
export function useTriggerMatchingSignalsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TriggerMatchingSignalsQuery, TriggerMatchingSignalsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TriggerMatchingSignalsQuery, TriggerMatchingSignalsQueryVariables>(TriggerMatchingSignalsDocument, options);
        }
export type TriggerMatchingSignalsQueryHookResult = ReturnType<typeof useTriggerMatchingSignalsQuery>;
export type TriggerMatchingSignalsLazyQueryHookResult = ReturnType<typeof useTriggerMatchingSignalsLazyQuery>;
export type TriggerMatchingSignalsQueryResult = Apollo.QueryResult<TriggerMatchingSignalsQuery, TriggerMatchingSignalsQueryVariables>;
export const SignalDeclarationsDocument = gql`
    query SignalDeclarations($identifier: String) {
  signalDeclarations(identifier: $identifier) {
    ...SignalDeclaration
  }
}
    ${SignalDeclarationFragmentDoc}`;

/**
 * __useSignalDeclarationsQuery__
 *
 * To run a query within a React component, call `useSignalDeclarationsQuery` and pass it any options that fit your needs.
 * When your component renders, `useSignalDeclarationsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSignalDeclarationsQuery({
 *   variables: {
 *      identifier: // value for 'identifier'
 *   },
 * });
 */
export function useSignalDeclarationsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<SignalDeclarationsQuery, SignalDeclarationsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SignalDeclarationsQuery, SignalDeclarationsQueryVariables>(SignalDeclarationsDocument, options);
      }
export function useSignalDeclarationsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SignalDeclarationsQuery, SignalDeclarationsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SignalDeclarationsQuery, SignalDeclarationsQueryVariables>(SignalDeclarationsDocument, options);
        }
export type SignalDeclarationsQueryHookResult = ReturnType<typeof useSignalDeclarationsQuery>;
export type SignalDeclarationsLazyQueryHookResult = ReturnType<typeof useSignalDeclarationsLazyQuery>;
export type SignalDeclarationsQueryResult = Apollo.QueryResult<SignalDeclarationsQuery, SignalDeclarationsQueryVariables>;
export const ScheduleActionOptionsDocument = gql`
    query ScheduleActionOptions($search: String, $values: [ID!]) {
  options: actions(
    filters: {search: $search, ids: $values}
    pagination: {limit: 30}
  ) {
    value: id
    label: name
    description
  }
}
    `;

/**
 * __useScheduleActionOptionsQuery__
 *
 * To run a query within a React component, call `useScheduleActionOptionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useScheduleActionOptionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useScheduleActionOptionsQuery({
 *   variables: {
 *      search: // value for 'search'
 *      values: // value for 'values'
 *   },
 * });
 */
export function useScheduleActionOptionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ScheduleActionOptionsQuery, ScheduleActionOptionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ScheduleActionOptionsQuery, ScheduleActionOptionsQueryVariables>(ScheduleActionOptionsDocument, options);
      }
export function useScheduleActionOptionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ScheduleActionOptionsQuery, ScheduleActionOptionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ScheduleActionOptionsQuery, ScheduleActionOptionsQueryVariables>(ScheduleActionOptionsDocument, options);
        }
export type ScheduleActionOptionsQueryHookResult = ReturnType<typeof useScheduleActionOptionsQuery>;
export type ScheduleActionOptionsLazyQueryHookResult = ReturnType<typeof useScheduleActionOptionsLazyQuery>;
export type ScheduleActionOptionsQueryResult = Apollo.QueryResult<ScheduleActionOptionsQuery, ScheduleActionOptionsQueryVariables>;
export const TriggerActionOptionsDocument = gql`
    query TriggerActionOptions($identifier: String!, $search: String, $values: [ID!]) {
  options: actions(
    filters: {search: $search, ids: $values, demands: [{kind: ARGS, matches: [{kind: STRUCTURE, identifier: $identifier}]}]}
    pagination: {limit: 30}
  ) {
    value: id
    label: name
    description
  }
}
    `;

/**
 * __useTriggerActionOptionsQuery__
 *
 * To run a query within a React component, call `useTriggerActionOptionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useTriggerActionOptionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTriggerActionOptionsQuery({
 *   variables: {
 *      identifier: // value for 'identifier'
 *      search: // value for 'search'
 *      values: // value for 'values'
 *   },
 * });
 */
export function useTriggerActionOptionsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TriggerActionOptionsQuery, TriggerActionOptionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TriggerActionOptionsQuery, TriggerActionOptionsQueryVariables>(TriggerActionOptionsDocument, options);
      }
export function useTriggerActionOptionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TriggerActionOptionsQuery, TriggerActionOptionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TriggerActionOptionsQuery, TriggerActionOptionsQueryVariables>(TriggerActionOptionsDocument, options);
        }
export type TriggerActionOptionsQueryHookResult = ReturnType<typeof useTriggerActionOptionsQuery>;
export type TriggerActionOptionsLazyQueryHookResult = ReturnType<typeof useTriggerActionOptionsLazyQuery>;
export type TriggerActionOptionsQueryResult = Apollo.QueryResult<TriggerActionOptionsQuery, TriggerActionOptionsQueryVariables>;
export const AutomationPinOptionsDocument = gql`
    query AutomationPinOptions($action: ID!) {
  implementations(filters: {action: {ids: [$action]}}, pagination: {limit: 50}) {
    id
    interface
    agent {
      id
      name
      connected
    }
  }
}
    `;

/**
 * __useAutomationPinOptionsQuery__
 *
 * To run a query within a React component, call `useAutomationPinOptionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAutomationPinOptionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAutomationPinOptionsQuery({
 *   variables: {
 *      action: // value for 'action'
 *   },
 * });
 */
export function useAutomationPinOptionsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AutomationPinOptionsQuery, AutomationPinOptionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AutomationPinOptionsQuery, AutomationPinOptionsQueryVariables>(AutomationPinOptionsDocument, options);
      }
export function useAutomationPinOptionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AutomationPinOptionsQuery, AutomationPinOptionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AutomationPinOptionsQuery, AutomationPinOptionsQueryVariables>(AutomationPinOptionsDocument, options);
        }
export type AutomationPinOptionsQueryHookResult = ReturnType<typeof useAutomationPinOptionsQuery>;
export type AutomationPinOptionsLazyQueryHookResult = ReturnType<typeof useAutomationPinOptionsLazyQuery>;
export type AutomationPinOptionsQueryResult = Apollo.QueryResult<AutomationPinOptionsQuery, AutomationPinOptionsQueryVariables>;
export const MatchingSignalCountDocument = gql`
    query MatchingSignalCount($kind: SignalKind!, $identifier: String!, $conditions: AnyDefault) {
  matchingSignalCount(
    kind: $kind
    identifier: $identifier
    conditions: $conditions
  )
}
    `;

/**
 * __useMatchingSignalCountQuery__
 *
 * To run a query within a React component, call `useMatchingSignalCountQuery` and pass it any options that fit your needs.
 * When your component renders, `useMatchingSignalCountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMatchingSignalCountQuery({
 *   variables: {
 *      kind: // value for 'kind'
 *      identifier: // value for 'identifier'
 *      conditions: // value for 'conditions'
 *   },
 * });
 */
export function useMatchingSignalCountQuery(baseOptions: ApolloReactHooks.QueryHookOptions<MatchingSignalCountQuery, MatchingSignalCountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MatchingSignalCountQuery, MatchingSignalCountQueryVariables>(MatchingSignalCountDocument, options);
      }
export function useMatchingSignalCountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MatchingSignalCountQuery, MatchingSignalCountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MatchingSignalCountQuery, MatchingSignalCountQueryVariables>(MatchingSignalCountDocument, options);
        }
export type MatchingSignalCountQueryHookResult = ReturnType<typeof useMatchingSignalCountQuery>;
export type MatchingSignalCountLazyQueryHookResult = ReturnType<typeof useMatchingSignalCountLazyQuery>;
export type MatchingSignalCountQueryResult = Apollo.QueryResult<MatchingSignalCountQuery, MatchingSignalCountQueryVariables>;
export const GetBlokDocument = gql`
    query GetBlok($id: ID!) {
  blok(id: $id) {
    ...Blok
  }
}
    ${BlokFragmentDoc}`;

/**
 * __useGetBlokQuery__
 *
 * To run a query within a React component, call `useGetBlokQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetBlokQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetBlokQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetBlokQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetBlokQuery, GetBlokQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetBlokQuery, GetBlokQueryVariables>(GetBlokDocument, options);
      }
export function useGetBlokLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetBlokQuery, GetBlokQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetBlokQuery, GetBlokQueryVariables>(GetBlokDocument, options);
        }
export type GetBlokQueryHookResult = ReturnType<typeof useGetBlokQuery>;
export type GetBlokLazyQueryHookResult = ReturnType<typeof useGetBlokLazyQuery>;
export type GetBlokQueryResult = Apollo.QueryResult<GetBlokQuery, GetBlokQueryVariables>;
export const ListBloksDocument = gql`
    query ListBloks($filters: BlokFilter, $pagination: OffsetPaginationInput) {
  bloks(filters: $filters, pagination: $pagination) {
    ...ListBlok
  }
}
    ${ListBlokFragmentDoc}`;

/**
 * __useListBloksQuery__
 *
 * To run a query within a React component, call `useListBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useListBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListBloksQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListBloksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListBloksQuery, ListBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListBloksQuery, ListBloksQueryVariables>(ListBloksDocument, options);
      }
export function useListBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListBloksQuery, ListBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListBloksQuery, ListBloksQueryVariables>(ListBloksDocument, options);
        }
export type ListBloksQueryHookResult = ReturnType<typeof useListBloksQuery>;
export type ListBloksLazyQueryHookResult = ReturnType<typeof useListBloksLazyQuery>;
export type ListBloksQueryResult = Apollo.QueryResult<ListBloksQuery, ListBloksQueryVariables>;
export const BlokNamesStartingWithDocument = gql`
    query BlokNamesStartingWith($prefix: String!) {
  bloks(
    filters: {provided: false, nameStartsWith: $prefix}
    pagination: {limit: 100}
  ) {
    id
    name
  }
}
    `;

/**
 * __useBlokNamesStartingWithQuery__
 *
 * To run a query within a React component, call `useBlokNamesStartingWithQuery` and pass it any options that fit your needs.
 * When your component renders, `useBlokNamesStartingWithQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBlokNamesStartingWithQuery({
 *   variables: {
 *      prefix: // value for 'prefix'
 *   },
 * });
 */
export function useBlokNamesStartingWithQuery(baseOptions: ApolloReactHooks.QueryHookOptions<BlokNamesStartingWithQuery, BlokNamesStartingWithQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BlokNamesStartingWithQuery, BlokNamesStartingWithQueryVariables>(BlokNamesStartingWithDocument, options);
      }
export function useBlokNamesStartingWithLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BlokNamesStartingWithQuery, BlokNamesStartingWithQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BlokNamesStartingWithQuery, BlokNamesStartingWithQueryVariables>(BlokNamesStartingWithDocument, options);
        }
export type BlokNamesStartingWithQueryHookResult = ReturnType<typeof useBlokNamesStartingWithQuery>;
export type BlokNamesStartingWithLazyQueryHookResult = ReturnType<typeof useBlokNamesStartingWithLazyQuery>;
export type BlokNamesStartingWithQueryResult = Apollo.QueryResult<BlokNamesStartingWithQuery, BlokNamesStartingWithQueryVariables>;
export const LogoBlokDocument = gql`
    query LogoBlok($id: ID!) {
  blok(id: $id) {
    id
    hash
    componentTree
    vocab
    catalogs
    resolvedLocals {
      ...ResolvedBlokLocal
    }
    demo {
      deps
      args
      task
      queries
      subscriptions
    }
    queries {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      poll
      more
    }
    subscriptions {
      key
      service
      document
      variables {
        ...BlokArgument
      }
      keep
      history
    }
  }
}
    ${ResolvedBlokLocalFragmentDoc}
${BlokArgumentFragmentDoc}`;

/**
 * __useLogoBlokQuery__
 *
 * To run a query within a React component, call `useLogoBlokQuery` and pass it any options that fit your needs.
 * When your component renders, `useLogoBlokQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useLogoBlokQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useLogoBlokQuery(baseOptions: ApolloReactHooks.QueryHookOptions<LogoBlokQuery, LogoBlokQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<LogoBlokQuery, LogoBlokQueryVariables>(LogoBlokDocument, options);
      }
export function useLogoBlokLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<LogoBlokQuery, LogoBlokQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<LogoBlokQuery, LogoBlokQueryVariables>(LogoBlokDocument, options);
        }
export type LogoBlokQueryHookResult = ReturnType<typeof useLogoBlokQuery>;
export type LogoBlokLazyQueryHookResult = ReturnType<typeof useLogoBlokLazyQuery>;
export type LogoBlokQueryResult = Apollo.QueryResult<LogoBlokQuery, LogoBlokQueryVariables>;
export const BlokEditorDocument = gql`
    query BlokEditor($id: ID!) {
  blok(id: $id) {
    ...BlokEditor
  }
}
    ${BlokEditorFragmentDoc}`;

/**
 * __useBlokEditorQuery__
 *
 * To run a query within a React component, call `useBlokEditorQuery` and pass it any options that fit your needs.
 * When your component renders, `useBlokEditorQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBlokEditorQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useBlokEditorQuery(baseOptions: ApolloReactHooks.QueryHookOptions<BlokEditorQuery, BlokEditorQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BlokEditorQuery, BlokEditorQueryVariables>(BlokEditorDocument, options);
      }
export function useBlokEditorLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BlokEditorQuery, BlokEditorQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BlokEditorQuery, BlokEditorQueryVariables>(BlokEditorDocument, options);
        }
export type BlokEditorQueryHookResult = ReturnType<typeof useBlokEditorQuery>;
export type BlokEditorLazyQueryHookResult = ReturnType<typeof useBlokEditorLazyQuery>;
export type BlokEditorQueryResult = Apollo.QueryResult<BlokEditorQuery, BlokEditorQueryVariables>;
export const BlokRevisionsDocument = gql`
    query BlokRevisions($id: ID!, $limit: Int!, $offset: Int!) {
  blok(id: $id) {
    id
    provided
    head {
      id
      number
    }
    revisions(limit: $limit, offset: $offset) {
      ...BlokRevisionListItem
    }
  }
}
    ${BlokRevisionListItemFragmentDoc}`;

/**
 * __useBlokRevisionsQuery__
 *
 * To run a query within a React component, call `useBlokRevisionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useBlokRevisionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBlokRevisionsQuery({
 *   variables: {
 *      id: // value for 'id'
 *      limit: // value for 'limit'
 *      offset: // value for 'offset'
 *   },
 * });
 */
export function useBlokRevisionsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<BlokRevisionsQuery, BlokRevisionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BlokRevisionsQuery, BlokRevisionsQueryVariables>(BlokRevisionsDocument, options);
      }
export function useBlokRevisionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BlokRevisionsQuery, BlokRevisionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BlokRevisionsQuery, BlokRevisionsQueryVariables>(BlokRevisionsDocument, options);
        }
export type BlokRevisionsQueryHookResult = ReturnType<typeof useBlokRevisionsQuery>;
export type BlokRevisionsLazyQueryHookResult = ReturnType<typeof useBlokRevisionsLazyQuery>;
export type BlokRevisionsQueryResult = Apollo.QueryResult<BlokRevisionsQuery, BlokRevisionsQueryVariables>;
export const LabCalendarDocument = gql`
    query LabCalendar($start: DateTime!, $end: DateTime!, $agents: [ID!], $agentKinds: [AgentKind!], $identifier: String, $object: ID) {
  calendar(
    start: $start
    end: $end
    agents: $agents
    agentKinds: $agentKinds
    identifier: $identifier
    object: $object
  ) {
    ...CalendarTask
  }
}
    ${CalendarTaskFragmentDoc}`;

/**
 * __useLabCalendarQuery__
 *
 * To run a query within a React component, call `useLabCalendarQuery` and pass it any options that fit your needs.
 * When your component renders, `useLabCalendarQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useLabCalendarQuery({
 *   variables: {
 *      start: // value for 'start'
 *      end: // value for 'end'
 *      agents: // value for 'agents'
 *      agentKinds: // value for 'agentKinds'
 *      identifier: // value for 'identifier'
 *      object: // value for 'object'
 *   },
 * });
 */
export function useLabCalendarQuery(baseOptions: ApolloReactHooks.QueryHookOptions<LabCalendarQuery, LabCalendarQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<LabCalendarQuery, LabCalendarQueryVariables>(LabCalendarDocument, options);
      }
export function useLabCalendarLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<LabCalendarQuery, LabCalendarQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<LabCalendarQuery, LabCalendarQueryVariables>(LabCalendarDocument, options);
        }
export type LabCalendarQueryHookResult = ReturnType<typeof useLabCalendarQuery>;
export type LabCalendarLazyQueryHookResult = ReturnType<typeof useLabCalendarLazyQuery>;
export type LabCalendarQueryResult = Apollo.QueryResult<LabCalendarQuery, LabCalendarQueryVariables>;
export const PlannableAgentsDocument = gql`
    query PlannableAgents {
  people: agents(filters: {kind: HUMAN}, pagination: {limit: 100}) {
    ...PlannableAgent
  }
  apps: agents(ordering: [{lastSeen: DESC}], pagination: {limit: 100}) {
    ...PlannableAgent
  }
}
    ${PlannableAgentFragmentDoc}`;

/**
 * __usePlannableAgentsQuery__
 *
 * To run a query within a React component, call `usePlannableAgentsQuery` and pass it any options that fit your needs.
 * When your component renders, `usePlannableAgentsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = usePlannableAgentsQuery({
 *   variables: {
 *   },
 * });
 */
export function usePlannableAgentsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<PlannableAgentsQuery, PlannableAgentsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<PlannableAgentsQuery, PlannableAgentsQueryVariables>(PlannableAgentsDocument, options);
      }
export function usePlannableAgentsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<PlannableAgentsQuery, PlannableAgentsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<PlannableAgentsQuery, PlannableAgentsQueryVariables>(PlannableAgentsDocument, options);
        }
export type PlannableAgentsQueryHookResult = ReturnType<typeof usePlannableAgentsQuery>;
export type PlannableAgentsLazyQueryHookResult = ReturnType<typeof usePlannableAgentsLazyQuery>;
export type PlannableAgentsQueryResult = Apollo.QueryResult<PlannableAgentsQuery, PlannableAgentsQueryVariables>;
export const ResourceBookingsDocument = gql`
    query ResourceBookings($start: DateTime!, $end: DateTime!, $identifier: String, $object: ID) {
  bookings(start: $start, end: $end, identifier: $identifier, object: $object) {
    ...ResourceBooking
  }
}
    ${ResourceBookingFragmentDoc}`;

/**
 * __useResourceBookingsQuery__
 *
 * To run a query within a React component, call `useResourceBookingsQuery` and pass it any options that fit your needs.
 * When your component renders, `useResourceBookingsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useResourceBookingsQuery({
 *   variables: {
 *      start: // value for 'start'
 *      end: // value for 'end'
 *      identifier: // value for 'identifier'
 *      object: // value for 'object'
 *   },
 * });
 */
export function useResourceBookingsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ResourceBookingsQuery, ResourceBookingsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ResourceBookingsQuery, ResourceBookingsQueryVariables>(ResourceBookingsDocument, options);
      }
export function useResourceBookingsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ResourceBookingsQuery, ResourceBookingsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ResourceBookingsQuery, ResourceBookingsQueryVariables>(ResourceBookingsDocument, options);
        }
export type ResourceBookingsQueryHookResult = ReturnType<typeof useResourceBookingsQuery>;
export type ResourceBookingsLazyQueryHookResult = ReturnType<typeof useResourceBookingsLazyQuery>;
export type ResourceBookingsQueryResult = Apollo.QueryResult<ResourceBookingsQuery, ResourceBookingsQueryVariables>;
export const CalendarRunsDocument = gql`
    query CalendarRuns($start: DateTime!, $end: DateTime!, $user: ID, $limit: Int = 1000) {
  tasks(
    filters: {rootIsnull: true, humanInduced: true, createdAfter: $start, createdBefore: $end, user: $user}
    ordering: [{createdAt: ASC}]
    pagination: {limit: $limit}
  ) {
    ...CalendarRun
  }
}
    ${CalendarRunFragmentDoc}`;

/**
 * __useCalendarRunsQuery__
 *
 * To run a query within a React component, call `useCalendarRunsQuery` and pass it any options that fit your needs.
 * When your component renders, `useCalendarRunsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useCalendarRunsQuery({
 *   variables: {
 *      start: // value for 'start'
 *      end: // value for 'end'
 *      user: // value for 'user'
 *      limit: // value for 'limit'
 *   },
 * });
 */
export function useCalendarRunsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<CalendarRunsQuery, CalendarRunsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<CalendarRunsQuery, CalendarRunsQueryVariables>(CalendarRunsDocument, options);
      }
export function useCalendarRunsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<CalendarRunsQuery, CalendarRunsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<CalendarRunsQuery, CalendarRunsQueryVariables>(CalendarRunsDocument, options);
        }
export type CalendarRunsQueryHookResult = ReturnType<typeof useCalendarRunsQuery>;
export type CalendarRunsLazyQueryHookResult = ReturnType<typeof useCalendarRunsLazyQuery>;
export type CalendarRunsQueryResult = Apollo.QueryResult<CalendarRunsQuery, CalendarRunsQueryVariables>;
export const ClientsDocument = gql`
    query Clients($pagination: OffsetPaginationInput, $filters: ClientFilter, $ordering: [ClientOrder!]) {
  clients(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListClient
  }
}
    ${ListClientFragmentDoc}`;

/**
 * __useClientsQuery__
 *
 * To run a query within a React component, call `useClientsQuery` and pass it any options that fit your needs.
 * When your component renders, `useClientsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useClientsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useClientsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ClientsQuery, ClientsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ClientsQuery, ClientsQueryVariables>(ClientsDocument, options);
      }
export function useClientsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ClientsQuery, ClientsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ClientsQuery, ClientsQueryVariables>(ClientsDocument, options);
        }
export type ClientsQueryHookResult = ReturnType<typeof useClientsQuery>;
export type ClientsLazyQueryHookResult = ReturnType<typeof useClientsLazyQuery>;
export type ClientsQueryResult = Apollo.QueryResult<ClientsQuery, ClientsQueryVariables>;
export const BindingClientsDocument = gql`
    query BindingClients($search: String, $pagination: OffsetPaginationInput) {
  clients(filters: {search: $search}, pagination: $pagination) {
    id
    clientId
    release {
      id
      version
      app {
        id
        identifier
      }
    }
    device {
      id
      deviceId
    }
  }
}
    `;

/**
 * __useBindingClientsQuery__
 *
 * To run a query within a React component, call `useBindingClientsQuery` and pass it any options that fit your needs.
 * When your component renders, `useBindingClientsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBindingClientsQuery({
 *   variables: {
 *      search: // value for 'search'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useBindingClientsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<BindingClientsQuery, BindingClientsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BindingClientsQuery, BindingClientsQueryVariables>(BindingClientsDocument, options);
      }
export function useBindingClientsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BindingClientsQuery, BindingClientsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BindingClientsQuery, BindingClientsQueryVariables>(BindingClientsDocument, options);
        }
export type BindingClientsQueryHookResult = ReturnType<typeof useBindingClientsQuery>;
export type BindingClientsLazyQueryHookResult = ReturnType<typeof useBindingClientsLazyQuery>;
export type BindingClientsQueryResult = Apollo.QueryResult<BindingClientsQuery, BindingClientsQueryVariables>;
export const DependencyDocument = gql`
    query Dependency($id: ID!) {
  dependency(id: $id) {
    ...DetailDependency
  }
}
    ${DetailDependencyFragmentDoc}`;

/**
 * __useDependencyQuery__
 *
 * To run a query within a React component, call `useDependencyQuery` and pass it any options that fit your needs.
 * When your component renders, `useDependencyQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDependencyQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDependencyQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DependencyQuery, DependencyQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DependencyQuery, DependencyQueryVariables>(DependencyDocument, options);
      }
export function useDependencyLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DependencyQuery, DependencyQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DependencyQuery, DependencyQueryVariables>(DependencyDocument, options);
        }
export type DependencyQueryHookResult = ReturnType<typeof useDependencyQuery>;
export type DependencyLazyQueryHookResult = ReturnType<typeof useDependencyLazyQuery>;
export type DependencyQueryResult = Apollo.QueryResult<DependencyQuery, DependencyQueryVariables>;
export const DependencyTreeDocument = gql`
    query DependencyTree($input: DependencyTreeInput!) {
  dependencyTree(input: $input) {
    satisfied
    dependencies {
      ...DependencyTreeRoot
    }
  }
}
    ${DependencyTreeRootFragmentDoc}`;

/**
 * __useDependencyTreeQuery__
 *
 * To run a query within a React component, call `useDependencyTreeQuery` and pass it any options that fit your needs.
 * When your component renders, `useDependencyTreeQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDependencyTreeQuery({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDependencyTreeQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DependencyTreeQuery, DependencyTreeQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DependencyTreeQuery, DependencyTreeQueryVariables>(DependencyTreeDocument, options);
      }
export function useDependencyTreeLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DependencyTreeQuery, DependencyTreeQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DependencyTreeQuery, DependencyTreeQueryVariables>(DependencyTreeDocument, options);
        }
export type DependencyTreeQueryHookResult = ReturnType<typeof useDependencyTreeQuery>;
export type DependencyTreeLazyQueryHookResult = ReturnType<typeof useDependencyTreeLazyQuery>;
export type DependencyTreeQueryResult = Apollo.QueryResult<DependencyTreeQuery, DependencyTreeQueryVariables>;
export const SearchMemoryDrawerDocument = gql`
    query SearchMemoryDrawer($search: String, $implementation: ID, $values: [ID!], $identifier: String, $pagination: OffsetPaginationInput) {
  options: memoryDrawers(
    filters: {search: $search, implementation: $implementation, ids: $values, identifier: $identifier}
    pagination: $pagination
  ) {
    label: label
    value: id
  }
}
    `;

/**
 * __useSearchMemoryDrawerQuery__
 *
 * To run a query within a React component, call `useSearchMemoryDrawerQuery` and pass it any options that fit your needs.
 * When your component renders, `useSearchMemoryDrawerQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSearchMemoryDrawerQuery({
 *   variables: {
 *      search: // value for 'search'
 *      implementation: // value for 'implementation'
 *      values: // value for 'values'
 *      identifier: // value for 'identifier'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useSearchMemoryDrawerQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<SearchMemoryDrawerQuery, SearchMemoryDrawerQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SearchMemoryDrawerQuery, SearchMemoryDrawerQueryVariables>(SearchMemoryDrawerDocument, options);
      }
export function useSearchMemoryDrawerLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SearchMemoryDrawerQuery, SearchMemoryDrawerQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SearchMemoryDrawerQuery, SearchMemoryDrawerQueryVariables>(SearchMemoryDrawerDocument, options);
        }
export type SearchMemoryDrawerQueryHookResult = ReturnType<typeof useSearchMemoryDrawerQuery>;
export type SearchMemoryDrawerLazyQueryHookResult = ReturnType<typeof useSearchMemoryDrawerLazyQuery>;
export type SearchMemoryDrawerQueryResult = Apollo.QueryResult<SearchMemoryDrawerQuery, SearchMemoryDrawerQueryVariables>;
export const GetMemoryDrawerDocument = gql`
    query GetMemoryDrawer($id: ID!) {
  memoryDrawer(id: $id) {
    id
    label
    identifier
  }
}
    `;

/**
 * __useGetMemoryDrawerQuery__
 *
 * To run a query within a React component, call `useGetMemoryDrawerQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMemoryDrawerQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMemoryDrawerQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetMemoryDrawerQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMemoryDrawerQuery, GetMemoryDrawerQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMemoryDrawerQuery, GetMemoryDrawerQueryVariables>(GetMemoryDrawerDocument, options);
      }
export function useGetMemoryDrawerLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMemoryDrawerQuery, GetMemoryDrawerQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMemoryDrawerQuery, GetMemoryDrawerQueryVariables>(GetMemoryDrawerDocument, options);
        }
export type GetMemoryDrawerQueryHookResult = ReturnType<typeof useGetMemoryDrawerQuery>;
export type GetMemoryDrawerLazyQueryHookResult = ReturnType<typeof useGetMemoryDrawerLazyQuery>;
export type GetMemoryDrawerQueryResult = Apollo.QueryResult<GetMemoryDrawerQuery, GetMemoryDrawerQueryVariables>;
export const GlobalSearchDocument = gql`
    query GlobalSearch($search: String, $noActions: Boolean!, $noAgents: Boolean!, $pagination: OffsetPaginationInput) {
  actions: actions(filters: {search: $search}, pagination: $pagination) @skip(if: $noActions) {
    ...SearchAction
    logo {
      ...BlokLogo
    }
  }
  agents: agents(filters: {search: $search}, pagination: $pagination) @skip(if: $noAgents) {
    ...SearchAgent
  }
}
    ${SearchActionFragmentDoc}
${BlokLogoFragmentDoc}
${SearchAgentFragmentDoc}`;

/**
 * __useGlobalSearchQuery__
 *
 * To run a query within a React component, call `useGlobalSearchQuery` and pass it any options that fit your needs.
 * When your component renders, `useGlobalSearchQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGlobalSearchQuery({
 *   variables: {
 *      search: // value for 'search'
 *      noActions: // value for 'noActions'
 *      noAgents: // value for 'noAgents'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useGlobalSearchQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GlobalSearchQuery, GlobalSearchQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GlobalSearchQuery, GlobalSearchQueryVariables>(GlobalSearchDocument, options);
      }
export function useGlobalSearchLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GlobalSearchQuery, GlobalSearchQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GlobalSearchQuery, GlobalSearchQueryVariables>(GlobalSearchDocument, options);
        }
export type GlobalSearchQueryHookResult = ReturnType<typeof useGlobalSearchQuery>;
export type GlobalSearchLazyQueryHookResult = ReturnType<typeof useGlobalSearchLazyQuery>;
export type GlobalSearchQueryResult = Apollo.QueryResult<GlobalSearchQuery, GlobalSearchQueryVariables>;
export const HomePageStatsDocument = gql`
    query HomePageStats {
  actionStats {
    count
  }
  taskStats {
    count
  }
}
    `;

/**
 * __useHomePageStatsQuery__
 *
 * To run a query within a React component, call `useHomePageStatsQuery` and pass it any options that fit your needs.
 * When your component renders, `useHomePageStatsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useHomePageStatsQuery({
 *   variables: {
 *   },
 * });
 */
export function useHomePageStatsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<HomePageStatsQuery, HomePageStatsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<HomePageStatsQuery, HomePageStatsQueryVariables>(HomePageStatsDocument, options);
      }
export function useHomePageStatsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<HomePageStatsQuery, HomePageStatsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<HomePageStatsQuery, HomePageStatsQueryVariables>(HomePageStatsDocument, options);
        }
export type HomePageStatsQueryHookResult = ReturnType<typeof useHomePageStatsQuery>;
export type HomePageStatsLazyQueryHookResult = ReturnType<typeof useHomePageStatsLazyQuery>;
export type HomePageStatsQueryResult = Apollo.QueryResult<HomePageStatsQuery, HomePageStatsQueryVariables>;
export const ActionsPageStatsDocument = gql`
    query ActionsPageStats($filters: ActionFilter, $taskFilters: TaskFilter, $by: Granularity!) {
  actionStats(filters: $filters) {
    count
    series(by: $by, field: CREATED_AT, timestampField: CREATED_AT) {
      ts
      count
    }
  }
  taskStats(filters: $taskFilters) {
    count
    series(by: $by, field: CREATED_AT, timestampField: CREATED_AT) {
      ts
      count
    }
  }
}
    `;

/**
 * __useActionsPageStatsQuery__
 *
 * To run a query within a React component, call `useActionsPageStatsQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionsPageStatsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionsPageStatsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      taskFilters: // value for 'taskFilters'
 *      by: // value for 'by'
 *   },
 * });
 */
export function useActionsPageStatsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionsPageStatsQuery, ActionsPageStatsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionsPageStatsQuery, ActionsPageStatsQueryVariables>(ActionsPageStatsDocument, options);
      }
export function useActionsPageStatsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionsPageStatsQuery, ActionsPageStatsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionsPageStatsQuery, ActionsPageStatsQueryVariables>(ActionsPageStatsDocument, options);
        }
export type ActionsPageStatsQueryHookResult = ReturnType<typeof useActionsPageStatsQuery>;
export type ActionsPageStatsLazyQueryHookResult = ReturnType<typeof useActionsPageStatsLazyQuery>;
export type ActionsPageStatsQueryResult = Apollo.QueryResult<ActionsPageStatsQuery, ActionsPageStatsQueryVariables>;
export const ActionUsageStatsDocument = gql`
    query ActionUsageStats($id: ID!, $after: DateTime, $by: Granularity!) {
  total: taskStats(filters: {action: $id}) {
    count
  }
  recent: taskStats(filters: {action: $id, createdAfter: $after}) {
    count
    series(by: $by, field: CREATED_AT, timestampField: CREATED_AT) {
      ts
      count
    }
  }
  completed: taskStats(filters: {action: $id, state: [COMPLETED]}) {
    count
  }
  failed: taskStats(filters: {action: $id, state: [FAILED, CRITICAL]}) {
    count
  }
  running: taskStats(filters: {action: $id, isDone: false}) {
    count
  }
}
    `;

/**
 * __useActionUsageStatsQuery__
 *
 * To run a query within a React component, call `useActionUsageStatsQuery` and pass it any options that fit your needs.
 * When your component renders, `useActionUsageStatsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useActionUsageStatsQuery({
 *   variables: {
 *      id: // value for 'id'
 *      after: // value for 'after'
 *      by: // value for 'by'
 *   },
 * });
 */
export function useActionUsageStatsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ActionUsageStatsQuery, ActionUsageStatsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ActionUsageStatsQuery, ActionUsageStatsQueryVariables>(ActionUsageStatsDocument, options);
      }
export function useActionUsageStatsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ActionUsageStatsQuery, ActionUsageStatsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ActionUsageStatsQuery, ActionUsageStatsQueryVariables>(ActionUsageStatsDocument, options);
        }
export type ActionUsageStatsQueryHookResult = ReturnType<typeof useActionUsageStatsQuery>;
export type ActionUsageStatsLazyQueryHookResult = ReturnType<typeof useActionUsageStatsLazyQuery>;
export type ActionUsageStatsQueryResult = Apollo.QueryResult<ActionUsageStatsQuery, ActionUsageStatsQueryVariables>;
export const MyHumanAgentDocument = gql`
    query MyHumanAgent {
  myHumanAgent {
    ...ListAgent
    implementations {
      id
      interface
      action {
        id
        name
        description
      }
    }
  }
}
    ${ListAgentFragmentDoc}`;

/**
 * __useMyHumanAgentQuery__
 *
 * To run a query within a React component, call `useMyHumanAgentQuery` and pass it any options that fit your needs.
 * When your component renders, `useMyHumanAgentQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMyHumanAgentQuery({
 *   variables: {
 *   },
 * });
 */
export function useMyHumanAgentQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MyHumanAgentQuery, MyHumanAgentQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MyHumanAgentQuery, MyHumanAgentQueryVariables>(MyHumanAgentDocument, options);
      }
export function useMyHumanAgentLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MyHumanAgentQuery, MyHumanAgentQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MyHumanAgentQuery, MyHumanAgentQueryVariables>(MyHumanAgentDocument, options);
        }
export type MyHumanAgentQueryHookResult = ReturnType<typeof useMyHumanAgentQuery>;
export type MyHumanAgentLazyQueryHookResult = ReturnType<typeof useMyHumanAgentLazyQuery>;
export type MyHumanAgentQueryResult = Apollo.QueryResult<MyHumanAgentQuery, MyHumanAgentQueryVariables>;
export const InboxCountDocument = gql`
    query InboxCount {
  inboxCount
}
    `;

/**
 * __useInboxCountQuery__
 *
 * To run a query within a React component, call `useInboxCountQuery` and pass it any options that fit your needs.
 * When your component renders, `useInboxCountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useInboxCountQuery({
 *   variables: {
 *   },
 * });
 */
export function useInboxCountQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<InboxCountQuery, InboxCountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<InboxCountQuery, InboxCountQueryVariables>(InboxCountDocument, options);
      }
export function useInboxCountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<InboxCountQuery, InboxCountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<InboxCountQuery, InboxCountQueryVariables>(InboxCountDocument, options);
        }
export type InboxCountQueryHookResult = ReturnType<typeof useInboxCountQuery>;
export type InboxCountLazyQueryHookResult = ReturnType<typeof useInboxCountLazyQuery>;
export type InboxCountQueryResult = Apollo.QueryResult<InboxCountQuery, InboxCountQueryVariables>;
export const PeopleDocument = gql`
    query People {
  agents(filters: {kind: HUMAN}, pagination: {limit: 200}) {
    id
    name
    user {
      sub
    }
    implementations {
      id
      interface
      action {
        id
        name
        description
        args {
          key
          kind
          identifier
          nullable
          children {
            key
            kind
            identifier
          }
        }
      }
    }
  }
}
    `;

/**
 * __usePeopleQuery__
 *
 * To run a query within a React component, call `usePeopleQuery` and pass it any options that fit your needs.
 * When your component renders, `usePeopleQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = usePeopleQuery({
 *   variables: {
 *   },
 * });
 */
export function usePeopleQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<PeopleQuery, PeopleQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<PeopleQuery, PeopleQueryVariables>(PeopleDocument, options);
      }
export function usePeopleLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<PeopleQuery, PeopleQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<PeopleQuery, PeopleQueryVariables>(PeopleDocument, options);
        }
export type PeopleQueryHookResult = ReturnType<typeof usePeopleQuery>;
export type PeopleLazyQueryHookResult = ReturnType<typeof usePeopleLazyQuery>;
export type PeopleQueryResult = Apollo.QueryResult<PeopleQuery, PeopleQueryVariables>;
export const TasksOnDocument = gql`
    query TasksOn($actedOn: [String!]!) {
  tasks(
    filters: {actedOn: $actedOn, isDone: false, agentKind: [HUMAN]}
    ordering: [{createdAt: DESC}]
    pagination: {limit: 30}
  ) {
    ...ListTask
    agent {
      id
      name
      kind
      user {
        sub
      }
    }
  }
}
    ${ListTaskFragmentDoc}`;

/**
 * __useTasksOnQuery__
 *
 * To run a query within a React component, call `useTasksOnQuery` and pass it any options that fit your needs.
 * When your component renders, `useTasksOnQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTasksOnQuery({
 *   variables: {
 *      actedOn: // value for 'actedOn'
 *   },
 * });
 */
export function useTasksOnQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TasksOnQuery, TasksOnQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TasksOnQuery, TasksOnQueryVariables>(TasksOnDocument, options);
      }
export function useTasksOnLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TasksOnQuery, TasksOnQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TasksOnQuery, TasksOnQueryVariables>(TasksOnDocument, options);
        }
export type TasksOnQueryHookResult = ReturnType<typeof useTasksOnQuery>;
export type TasksOnLazyQueryHookResult = ReturnType<typeof useTasksOnLazyQuery>;
export type TasksOnQueryResult = Apollo.QueryResult<TasksOnQuery, TasksOnQueryVariables>;
export const InboxTasksDocument = gql`
    query InboxTasks {
  open: tasks(
    filters: {humanForMe: true}
    ordering: [{createdAt: DESC}]
    pagination: {limit: 200}
  ) {
    ...InboxTask
  }
  holds: tasks(
    filters: {heldForMe: true}
    ordering: [{createdAt: DESC}]
    pagination: {limit: 50}
  ) {
    ...InboxTask
  }
}
    ${InboxTaskFragmentDoc}`;

/**
 * __useInboxTasksQuery__
 *
 * To run a query within a React component, call `useInboxTasksQuery` and pass it any options that fit your needs.
 * When your component renders, `useInboxTasksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useInboxTasksQuery({
 *   variables: {
 *   },
 * });
 */
export function useInboxTasksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<InboxTasksQuery, InboxTasksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<InboxTasksQuery, InboxTasksQueryVariables>(InboxTasksDocument, options);
      }
export function useInboxTasksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<InboxTasksQuery, InboxTasksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<InboxTasksQuery, InboxTasksQueryVariables>(InboxTasksDocument, options);
        }
export type InboxTasksQueryHookResult = ReturnType<typeof useInboxTasksQuery>;
export type InboxTasksLazyQueryHookResult = ReturnType<typeof useInboxTasksLazyQuery>;
export type InboxTasksQueryResult = Apollo.QueryResult<InboxTasksQuery, InboxTasksQueryVariables>;
export const InboxDoneDocument = gql`
    query InboxDone($agent: ID!, $limit: Int = 20) {
  tasks(
    filters: {agent: $agent, isDone: true}
    ordering: [{finishedAt: DESC}]
    pagination: {limit: $limit}
  ) {
    ...InboxTask
  }
}
    ${InboxTaskFragmentDoc}`;

/**
 * __useInboxDoneQuery__
 *
 * To run a query within a React component, call `useInboxDoneQuery` and pass it any options that fit your needs.
 * When your component renders, `useInboxDoneQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useInboxDoneQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *      limit: // value for 'limit'
 *   },
 * });
 */
export function useInboxDoneQuery(baseOptions: ApolloReactHooks.QueryHookOptions<InboxDoneQuery, InboxDoneQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<InboxDoneQuery, InboxDoneQueryVariables>(InboxDoneDocument, options);
      }
export function useInboxDoneLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<InboxDoneQuery, InboxDoneQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<InboxDoneQuery, InboxDoneQueryVariables>(InboxDoneDocument, options);
        }
export type InboxDoneQueryHookResult = ReturnType<typeof useInboxDoneQuery>;
export type InboxDoneLazyQueryHookResult = ReturnType<typeof useInboxDoneLazyQuery>;
export type InboxDoneQueryResult = Apollo.QueryResult<InboxDoneQuery, InboxDoneQueryVariables>;
export const ImplementationDocument = gql`
    query Implementation($id: ID!) {
  implementation(id: $id) {
    ...DetailImplementation
  }
}
    ${DetailImplementationFragmentDoc}`;

/**
 * __useImplementationQuery__
 *
 * To run a query within a React component, call `useImplementationQuery` and pass it any options that fit your needs.
 * When your component renders, `useImplementationQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useImplementationQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useImplementationQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ImplementationQuery, ImplementationQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ImplementationQuery, ImplementationQueryVariables>(ImplementationDocument, options);
      }
export function useImplementationLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ImplementationQuery, ImplementationQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ImplementationQuery, ImplementationQueryVariables>(ImplementationDocument, options);
        }
export type ImplementationQueryHookResult = ReturnType<typeof useImplementationQuery>;
export type ImplementationLazyQueryHookResult = ReturnType<typeof useImplementationLazyQuery>;
export type ImplementationQueryResult = Apollo.QueryResult<ImplementationQuery, ImplementationQueryVariables>;
export const ImplementationsDocument = gql`
    query Implementations($filters: ImplementationFilter, $pagination: OffsetPaginationInput, $ordering: [ImplementationOrder!]) {
  implementations(filters: $filters, pagination: $pagination, ordering: $ordering) {
    ...DetailImplementation
  }
}
    ${DetailImplementationFragmentDoc}`;

/**
 * __useImplementationsQuery__
 *
 * To run a query within a React component, call `useImplementationsQuery` and pass it any options that fit your needs.
 * When your component renders, `useImplementationsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useImplementationsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useImplementationsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ImplementationsQuery, ImplementationsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ImplementationsQuery, ImplementationsQueryVariables>(ImplementationsDocument, options);
      }
export function useImplementationsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ImplementationsQuery, ImplementationsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ImplementationsQuery, ImplementationsQueryVariables>(ImplementationsDocument, options);
        }
export type ImplementationsQueryHookResult = ReturnType<typeof useImplementationsQuery>;
export type ImplementationsLazyQueryHookResult = ReturnType<typeof useImplementationsLazyQuery>;
export type ImplementationsQueryResult = Apollo.QueryResult<ImplementationsQuery, ImplementationsQueryVariables>;
export const RunOnImplementationsDocument = gql`
    query RunOnImplementations($filters: ImplementationFilter, $pagination: OffsetPaginationInput, $ordering: [ImplementationOrder!]) {
  implementations(filters: $filters, pagination: $pagination, ordering: $ordering) {
    ...RunOnImplementation
  }
}
    ${RunOnImplementationFragmentDoc}`;

/**
 * __useRunOnImplementationsQuery__
 *
 * To run a query within a React component, call `useRunOnImplementationsQuery` and pass it any options that fit your needs.
 * When your component renders, `useRunOnImplementationsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useRunOnImplementationsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useRunOnImplementationsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<RunOnImplementationsQuery, RunOnImplementationsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<RunOnImplementationsQuery, RunOnImplementationsQueryVariables>(RunOnImplementationsDocument, options);
      }
export function useRunOnImplementationsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<RunOnImplementationsQuery, RunOnImplementationsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<RunOnImplementationsQuery, RunOnImplementationsQueryVariables>(RunOnImplementationsDocument, options);
        }
export type RunOnImplementationsQueryHookResult = ReturnType<typeof useRunOnImplementationsQuery>;
export type RunOnImplementationsLazyQueryHookResult = ReturnType<typeof useRunOnImplementationsLazyQuery>;
export type RunOnImplementationsQueryResult = Apollo.QueryResult<RunOnImplementationsQuery, RunOnImplementationsQueryVariables>;
export const ListImplementationsDocument = gql`
    query ListImplementations($filters: ImplementationFilter, $pagination: OffsetPaginationInput, $ordering: [ImplementationOrder!]) {
  implementations(filters: $filters, pagination: $pagination, ordering: $ordering) {
    ...ListImplementation
  }
}
    ${ListImplementationFragmentDoc}`;

/**
 * __useListImplementationsQuery__
 *
 * To run a query within a React component, call `useListImplementationsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListImplementationsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListImplementationsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useListImplementationsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListImplementationsQuery, ListImplementationsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListImplementationsQuery, ListImplementationsQueryVariables>(ListImplementationsDocument, options);
      }
export function useListImplementationsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListImplementationsQuery, ListImplementationsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListImplementationsQuery, ListImplementationsQueryVariables>(ListImplementationsDocument, options);
        }
export type ListImplementationsQueryHookResult = ReturnType<typeof useListImplementationsQuery>;
export type ListImplementationsLazyQueryHookResult = ReturnType<typeof useListImplementationsLazyQuery>;
export type ListImplementationsQueryResult = Apollo.QueryResult<ListImplementationsQuery, ListImplementationsQueryVariables>;
export const ImplementationOptionsDocument = gql`
    query ImplementationOptions($search: String, $values: [ID!], $dependency: ID) {
  options: implementations(
    filters: {resolvableFor: $dependency, search: $search, ids: $values}
    pagination: {limit: 50}
  ) {
    value: id
    label: name
  }
}
    `;

/**
 * __useImplementationOptionsQuery__
 *
 * To run a query within a React component, call `useImplementationOptionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useImplementationOptionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useImplementationOptionsQuery({
 *   variables: {
 *      search: // value for 'search'
 *      values: // value for 'values'
 *      dependency: // value for 'dependency'
 *   },
 * });
 */
export function useImplementationOptionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ImplementationOptionsQuery, ImplementationOptionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ImplementationOptionsQuery, ImplementationOptionsQueryVariables>(ImplementationOptionsDocument, options);
      }
export function useImplementationOptionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ImplementationOptionsQuery, ImplementationOptionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ImplementationOptionsQuery, ImplementationOptionsQueryVariables>(ImplementationOptionsDocument, options);
        }
export type ImplementationOptionsQueryHookResult = ReturnType<typeof useImplementationOptionsQuery>;
export type ImplementationOptionsLazyQueryHookResult = ReturnType<typeof useImplementationOptionsLazyQuery>;
export type ImplementationOptionsQueryResult = Apollo.QueryResult<ImplementationOptionsQuery, ImplementationOptionsQueryVariables>;
export const ImplementationAtDocument = gql`
    query ImplementationAt($agent: ID!, $interface: String, $demand: ActionDemandInput) {
  implementationAt(agent: $agent, interface: $interface, demand: $demand) {
    ...DetailImplementation
  }
}
    ${DetailImplementationFragmentDoc}`;

/**
 * __useImplementationAtQuery__
 *
 * To run a query within a React component, call `useImplementationAtQuery` and pass it any options that fit your needs.
 * When your component renders, `useImplementationAtQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useImplementationAtQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *      interface: // value for 'interface'
 *      demand: // value for 'demand'
 *   },
 * });
 */
export function useImplementationAtQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ImplementationAtQuery, ImplementationAtQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ImplementationAtQuery, ImplementationAtQueryVariables>(ImplementationAtDocument, options);
      }
export function useImplementationAtLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ImplementationAtQuery, ImplementationAtQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ImplementationAtQuery, ImplementationAtQueryVariables>(ImplementationAtDocument, options);
        }
export type ImplementationAtQueryHookResult = ReturnType<typeof useImplementationAtQuery>;
export type ImplementationAtLazyQueryHookResult = ReturnType<typeof useImplementationAtLazyQuery>;
export type ImplementationAtQueryResult = Apollo.QueryResult<ImplementationAtQuery, ImplementationAtQueryVariables>;
export const HoverImplementationDocument = gql`
    query HoverImplementation($id: ID!) {
  implementation(id: $id) {
    ...HoverImplementation
  }
}
    ${HoverImplementationFragmentDoc}`;

/**
 * __useHoverImplementationQuery__
 *
 * To run a query within a React component, call `useHoverImplementationQuery` and pass it any options that fit your needs.
 * When your component renders, `useHoverImplementationQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useHoverImplementationQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useHoverImplementationQuery(baseOptions: ApolloReactHooks.QueryHookOptions<HoverImplementationQuery, HoverImplementationQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<HoverImplementationQuery, HoverImplementationQueryVariables>(HoverImplementationDocument, options);
      }
export function useHoverImplementationLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<HoverImplementationQuery, HoverImplementationQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<HoverImplementationQuery, HoverImplementationQueryVariables>(HoverImplementationDocument, options);
        }
export type HoverImplementationQueryHookResult = ReturnType<typeof useHoverImplementationQuery>;
export type HoverImplementationLazyQueryHookResult = ReturnType<typeof useHoverImplementationLazyQuery>;
export type HoverImplementationQueryResult = Apollo.QueryResult<HoverImplementationQuery, HoverImplementationQueryVariables>;
export const ApprovalInstallersDocument = gql`
    query ApprovalInstallers {
  implementations(
    filters: {action: {demands: [{kind: ARGS, matches: [{at: 0, kind: STRUCTURE, identifier: "@kabinet/approval"}]}]}}
    pagination: {limit: 100}
  ) {
    ...InstallerImplementation
  }
}
    ${InstallerImplementationFragmentDoc}`;

/**
 * __useApprovalInstallersQuery__
 *
 * To run a query within a React component, call `useApprovalInstallersQuery` and pass it any options that fit your needs.
 * When your component renders, `useApprovalInstallersQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useApprovalInstallersQuery({
 *   variables: {
 *   },
 * });
 */
export function useApprovalInstallersQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ApprovalInstallersQuery, ApprovalInstallersQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ApprovalInstallersQuery, ApprovalInstallersQueryVariables>(ApprovalInstallersDocument, options);
      }
export function useApprovalInstallersLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ApprovalInstallersQuery, ApprovalInstallersQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ApprovalInstallersQuery, ApprovalInstallersQueryVariables>(ApprovalInstallersDocument, options);
        }
export type ApprovalInstallersQueryHookResult = ReturnType<typeof useApprovalInstallersQuery>;
export type ApprovalInstallersLazyQueryHookResult = ReturnType<typeof useApprovalInstallersLazyQuery>;
export type ApprovalInstallersQueryResult = Apollo.QueryResult<ApprovalInstallersQuery, ApprovalInstallersQueryVariables>;
export const GetInterfaceDocument = gql`
    query GetInterface($id: ID!) {
  interface(identifier: $id) {
    ...Interface
  }
}
    ${InterfaceFragmentDoc}`;

/**
 * __useGetInterfaceQuery__
 *
 * To run a query within a React component, call `useGetInterfaceQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetInterfaceQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetInterfaceQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetInterfaceQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetInterfaceQuery, GetInterfaceQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetInterfaceQuery, GetInterfaceQueryVariables>(GetInterfaceDocument, options);
      }
export function useGetInterfaceLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetInterfaceQuery, GetInterfaceQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetInterfaceQuery, GetInterfaceQueryVariables>(GetInterfaceDocument, options);
        }
export type GetInterfaceQueryHookResult = ReturnType<typeof useGetInterfaceQuery>;
export type GetInterfaceLazyQueryHookResult = ReturnType<typeof useGetInterfaceLazyQuery>;
export type GetInterfaceQueryResult = Apollo.QueryResult<GetInterfaceQuery, GetInterfaceQueryVariables>;
export const ListInterfacesDocument = gql`
    query ListInterfaces($search: String, $pagination: OffsetPaginationInput) {
  interfaces(search: $search, pagination: $pagination) {
    ...ListInterface
  }
}
    ${ListInterfaceFragmentDoc}`;

/**
 * __useListInterfacesQuery__
 *
 * To run a query within a React component, call `useListInterfacesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListInterfacesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListInterfacesQuery({
 *   variables: {
 *      search: // value for 'search'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListInterfacesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListInterfacesQuery, ListInterfacesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListInterfacesQuery, ListInterfacesQueryVariables>(ListInterfacesDocument, options);
      }
export function useListInterfacesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListInterfacesQuery, ListInterfacesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListInterfacesQuery, ListInterfacesQueryVariables>(ListInterfacesDocument, options);
        }
export type ListInterfacesQueryHookResult = ReturnType<typeof useListInterfacesQuery>;
export type ListInterfacesLazyQueryHookResult = ReturnType<typeof useListInterfacesLazyQuery>;
export type ListInterfacesQueryResult = Apollo.QueryResult<ListInterfacesQuery, ListInterfacesQueryVariables>;
export const MaterializedBlokDocument = gql`
    query MaterializedBlok($id: ID!) {
  materializedBlok(id: $id) {
    ...MaterializedBlok
  }
}
    ${MaterializedBlokFragmentDoc}`;

/**
 * __useMaterializedBlokQuery__
 *
 * To run a query within a React component, call `useMaterializedBlokQuery` and pass it any options that fit your needs.
 * When your component renders, `useMaterializedBlokQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMaterializedBlokQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useMaterializedBlokQuery(baseOptions: ApolloReactHooks.QueryHookOptions<MaterializedBlokQuery, MaterializedBlokQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MaterializedBlokQuery, MaterializedBlokQueryVariables>(MaterializedBlokDocument, options);
      }
export function useMaterializedBlokLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MaterializedBlokQuery, MaterializedBlokQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MaterializedBlokQuery, MaterializedBlokQueryVariables>(MaterializedBlokDocument, options);
        }
export type MaterializedBlokQueryHookResult = ReturnType<typeof useMaterializedBlokQuery>;
export type MaterializedBlokLazyQueryHookResult = ReturnType<typeof useMaterializedBlokLazyQuery>;
export type MaterializedBlokQueryResult = Apollo.QueryResult<MaterializedBlokQuery, MaterializedBlokQueryVariables>;
export const ListMaterializedBloksDocument = gql`
    query ListMaterializedBloks($filters: MaterializedBlokFilter, $pagination: OffsetPaginationInput, $ordering: [MaterializedBlokOrder!]) {
  materializedBloks(
    filters: $filters
    pagination: $pagination
    ordering: $ordering
  ) {
    ...ListMaterializedBlok
  }
}
    ${ListMaterializedBlokFragmentDoc}`;

/**
 * __useListMaterializedBloksQuery__
 *
 * To run a query within a React component, call `useListMaterializedBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useListMaterializedBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListMaterializedBloksQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useListMaterializedBloksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListMaterializedBloksQuery, ListMaterializedBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListMaterializedBloksQuery, ListMaterializedBloksQueryVariables>(ListMaterializedBloksDocument, options);
      }
export function useListMaterializedBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListMaterializedBloksQuery, ListMaterializedBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListMaterializedBloksQuery, ListMaterializedBloksQueryVariables>(ListMaterializedBloksDocument, options);
        }
export type ListMaterializedBloksQueryHookResult = ReturnType<typeof useListMaterializedBloksQuery>;
export type ListMaterializedBloksLazyQueryHookResult = ReturnType<typeof useListMaterializedBloksLazyQuery>;
export type ListMaterializedBloksQueryResult = Apollo.QueryResult<ListMaterializedBloksQuery, ListMaterializedBloksQueryVariables>;
export const OpenableBloksDocument = gql`
    query OpenableBloks($filters: MaterializedBlokFilter, $pagination: OffsetPaginationInput) {
  materializedBloks(filters: $filters, pagination: $pagination) {
    ...OpenableBlok
  }
}
    ${OpenableBlokFragmentDoc}`;

/**
 * __useOpenableBloksQuery__
 *
 * To run a query within a React component, call `useOpenableBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useOpenableBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useOpenableBloksQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useOpenableBloksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<OpenableBloksQuery, OpenableBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<OpenableBloksQuery, OpenableBloksQueryVariables>(OpenableBloksDocument, options);
      }
export function useOpenableBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<OpenableBloksQuery, OpenableBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<OpenableBloksQuery, OpenableBloksQueryVariables>(OpenableBloksDocument, options);
        }
export type OpenableBloksQueryHookResult = ReturnType<typeof useOpenableBloksQuery>;
export type OpenableBloksLazyQueryHookResult = ReturnType<typeof useOpenableBloksLazyQuery>;
export type OpenableBloksQueryResult = Apollo.QueryResult<OpenableBloksQuery, OpenableBloksQueryVariables>;
export const AgentBloksDocument = gql`
    query AgentBloks($agent: ID!) {
  own: materializedBloks(filters: {declaredBy: $agent}, pagination: {limit: 200}) {
    ...AgentOwnBlok
  }
  custom: materializedBloks(
    filters: {agent: $agent, provided: false}
    pagination: {limit: 200}
  ) {
    ...ListMaterializedBlok
  }
}
    ${AgentOwnBlokFragmentDoc}
${ListMaterializedBlokFragmentDoc}`;

/**
 * __useAgentBloksQuery__
 *
 * To run a query within a React component, call `useAgentBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentBloksQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *   },
 * });
 */
export function useAgentBloksQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentBloksQuery, AgentBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentBloksQuery, AgentBloksQueryVariables>(AgentBloksDocument, options);
      }
export function useAgentBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentBloksQuery, AgentBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentBloksQuery, AgentBloksQueryVariables>(AgentBloksDocument, options);
        }
export type AgentBloksQueryHookResult = ReturnType<typeof useAgentBloksQuery>;
export type AgentBloksLazyQueryHookResult = ReturnType<typeof useAgentBloksLazyQuery>;
export type AgentBloksQueryResult = Apollo.QueryResult<AgentBloksQuery, AgentBloksQueryVariables>;
export const RemixCandidatesDocument = gql`
    query RemixCandidates($contexts: [ComponentContext!], $search: String) {
  materializedBloks(
    filters: {provided: true, contexts: $contexts, search: $search}
    pagination: {limit: 60}
  ) {
    ...RemixCandidate
  }
}
    ${RemixCandidateFragmentDoc}`;

/**
 * __useRemixCandidatesQuery__
 *
 * To run a query within a React component, call `useRemixCandidatesQuery` and pass it any options that fit your needs.
 * When your component renders, `useRemixCandidatesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useRemixCandidatesQuery({
 *   variables: {
 *      contexts: // value for 'contexts'
 *      search: // value for 'search'
 *   },
 * });
 */
export function useRemixCandidatesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<RemixCandidatesQuery, RemixCandidatesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<RemixCandidatesQuery, RemixCandidatesQueryVariables>(RemixCandidatesDocument, options);
      }
export function useRemixCandidatesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<RemixCandidatesQuery, RemixCandidatesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<RemixCandidatesQuery, RemixCandidatesQueryVariables>(RemixCandidatesDocument, options);
        }
export type RemixCandidatesQueryHookResult = ReturnType<typeof useRemixCandidatesQuery>;
export type RemixCandidatesLazyQueryHookResult = ReturnType<typeof useRemixCandidatesLazyQuery>;
export type RemixCandidatesQueryResult = Apollo.QueryResult<RemixCandidatesQuery, RemixCandidatesQueryVariables>;
export const RemixSelectionDocument = gql`
    query RemixSelection($ids: [ID!]) {
  materializedBloks(filters: {ids: $ids}, pagination: {limit: 60}) {
    ...RemixCandidate
  }
}
    ${RemixCandidateFragmentDoc}`;

/**
 * __useRemixSelectionQuery__
 *
 * To run a query within a React component, call `useRemixSelectionQuery` and pass it any options that fit your needs.
 * When your component renders, `useRemixSelectionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useRemixSelectionQuery({
 *   variables: {
 *      ids: // value for 'ids'
 *   },
 * });
 */
export function useRemixSelectionQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<RemixSelectionQuery, RemixSelectionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<RemixSelectionQuery, RemixSelectionQueryVariables>(RemixSelectionDocument, options);
      }
export function useRemixSelectionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<RemixSelectionQuery, RemixSelectionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<RemixSelectionQuery, RemixSelectionQueryVariables>(RemixSelectionDocument, options);
        }
export type RemixSelectionQueryHookResult = ReturnType<typeof useRemixSelectionQuery>;
export type RemixSelectionLazyQueryHookResult = ReturnType<typeof useRemixSelectionLazyQuery>;
export type RemixSelectionQueryResult = Apollo.QueryResult<RemixSelectionQuery, RemixSelectionQueryVariables>;
export const AgentActionBloksDocument = gql`
    query AgentActionBloks($agent: ID!) {
  agent(id: $agent) {
    id
    implementations {
      id
      action {
        id
        name
        logo {
          ...BlokLogo
          name
        }
        bloks {
          id
          context
          phase
          blok {
            id
            name
            description
            context
            hash
            hasLogo
          }
        }
      }
    }
  }
}
    ${BlokLogoFragmentDoc}`;

/**
 * __useAgentActionBloksQuery__
 *
 * To run a query within a React component, call `useAgentActionBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentActionBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentActionBloksQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *   },
 * });
 */
export function useAgentActionBloksQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentActionBloksQuery, AgentActionBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentActionBloksQuery, AgentActionBloksQueryVariables>(AgentActionBloksDocument, options);
      }
export function useAgentActionBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentActionBloksQuery, AgentActionBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentActionBloksQuery, AgentActionBloksQueryVariables>(AgentActionBloksDocument, options);
        }
export type AgentActionBloksQueryHookResult = ReturnType<typeof useAgentActionBloksQuery>;
export type AgentActionBloksLazyQueryHookResult = ReturnType<typeof useAgentActionBloksLazyQuery>;
export type AgentActionBloksQueryResult = Apollo.QueryResult<AgentActionBloksQuery, AgentActionBloksQueryVariables>;
export const BlokAgentsDocument = gql`
    query BlokAgents($search: String) {
  agents(
    filters: {search: $search}
    ordering: [{lastSeen: DESC}]
    pagination: {limit: 40}
  ) {
    id
    name
    connected
    ...AgentLogo
  }
}
    ${AgentLogoFragmentDoc}`;

/**
 * __useBlokAgentsQuery__
 *
 * To run a query within a React component, call `useBlokAgentsQuery` and pass it any options that fit your needs.
 * When your component renders, `useBlokAgentsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useBlokAgentsQuery({
 *   variables: {
 *      search: // value for 'search'
 *   },
 * });
 */
export function useBlokAgentsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<BlokAgentsQuery, BlokAgentsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<BlokAgentsQuery, BlokAgentsQueryVariables>(BlokAgentsDocument, options);
      }
export function useBlokAgentsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<BlokAgentsQuery, BlokAgentsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<BlokAgentsQuery, BlokAgentsQueryVariables>(BlokAgentsDocument, options);
        }
export type BlokAgentsQueryHookResult = ReturnType<typeof useBlokAgentsQuery>;
export type BlokAgentsLazyQueryHookResult = ReturnType<typeof useBlokAgentsLazyQuery>;
export type BlokAgentsQueryResult = Apollo.QueryResult<BlokAgentsQuery, BlokAgentsQueryVariables>;
export const AgentBringsDocument = gql`
    query AgentBrings($agent: ID!) {
  materializedBloks(
    filters: {declaredBy: $agent, contexts: [PANEL, SCENE]}
    pagination: {limit: 50}
  ) {
    ...RemixCandidate
  }
}
    ${RemixCandidateFragmentDoc}`;

/**
 * __useAgentBringsQuery__
 *
 * To run a query within a React component, call `useAgentBringsQuery` and pass it any options that fit your needs.
 * When your component renders, `useAgentBringsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAgentBringsQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *   },
 * });
 */
export function useAgentBringsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AgentBringsQuery, AgentBringsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AgentBringsQuery, AgentBringsQueryVariables>(AgentBringsDocument, options);
      }
export function useAgentBringsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AgentBringsQuery, AgentBringsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AgentBringsQuery, AgentBringsQueryVariables>(AgentBringsDocument, options);
        }
export type AgentBringsQueryHookResult = ReturnType<typeof useAgentBringsQuery>;
export type AgentBringsLazyQueryHookResult = ReturnType<typeof useAgentBringsLazyQuery>;
export type AgentBringsQueryResult = Apollo.QueryResult<AgentBringsQuery, AgentBringsQueryVariables>;
export const MemoryShelvesDocument = gql`
    query MemoryShelves($pagination: OffsetPaginationInput, $filters: MemoryShelveFilter, $ordering: [MemoryShelveOrder!]) {
  memoryShelves(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListMemoryShelve
  }
}
    ${ListMemoryShelveFragmentDoc}`;

/**
 * __useMemoryShelvesQuery__
 *
 * To run a query within a React component, call `useMemoryShelvesQuery` and pass it any options that fit your needs.
 * When your component renders, `useMemoryShelvesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMemoryShelvesQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useMemoryShelvesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MemoryShelvesQuery, MemoryShelvesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MemoryShelvesQuery, MemoryShelvesQueryVariables>(MemoryShelvesDocument, options);
      }
export function useMemoryShelvesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MemoryShelvesQuery, MemoryShelvesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MemoryShelvesQuery, MemoryShelvesQueryVariables>(MemoryShelvesDocument, options);
        }
export type MemoryShelvesQueryHookResult = ReturnType<typeof useMemoryShelvesQuery>;
export type MemoryShelvesLazyQueryHookResult = ReturnType<typeof useMemoryShelvesLazyQuery>;
export type MemoryShelvesQueryResult = Apollo.QueryResult<MemoryShelvesQuery, MemoryShelvesQueryVariables>;
export const MemoryShelveDocument = gql`
    query MemoryShelve($id: ID!) {
  memoryShelve(id: $id) {
    ...MemoryShelve
  }
}
    ${MemoryShelveFragmentDoc}`;

/**
 * __useMemoryShelveQuery__
 *
 * To run a query within a React component, call `useMemoryShelveQuery` and pass it any options that fit your needs.
 * When your component renders, `useMemoryShelveQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMemoryShelveQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useMemoryShelveQuery(baseOptions: ApolloReactHooks.QueryHookOptions<MemoryShelveQuery, MemoryShelveQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MemoryShelveQuery, MemoryShelveQueryVariables>(MemoryShelveDocument, options);
      }
export function useMemoryShelveLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MemoryShelveQuery, MemoryShelveQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MemoryShelveQuery, MemoryShelveQueryVariables>(MemoryShelveDocument, options);
        }
export type MemoryShelveQueryHookResult = ReturnType<typeof useMemoryShelveQuery>;
export type MemoryShelveLazyQueryHookResult = ReturnType<typeof useMemoryShelveLazyQuery>;
export type MemoryShelveQueryResult = Apollo.QueryResult<MemoryShelveQuery, MemoryShelveQueryVariables>;
export const PinnedDocument = gql`
    query Pinned {
  agents(filters: {pinned: true}) {
    ...ListAgent
  }
  materializedBloks(filters: {pinned: true}) {
    ...ListMaterializedBlok
  }
}
    ${ListAgentFragmentDoc}
${ListMaterializedBlokFragmentDoc}`;

/**
 * __usePinnedQuery__
 *
 * To run a query within a React component, call `usePinnedQuery` and pass it any options that fit your needs.
 * When your component renders, `usePinnedQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = usePinnedQuery({
 *   variables: {
 *   },
 * });
 */
export function usePinnedQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<PinnedQuery, PinnedQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<PinnedQuery, PinnedQueryVariables>(PinnedDocument, options);
      }
export function usePinnedLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<PinnedQuery, PinnedQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<PinnedQuery, PinnedQueryVariables>(PinnedDocument, options);
        }
export type PinnedQueryHookResult = ReturnType<typeof usePinnedQuery>;
export type PinnedLazyQueryHookResult = ReturnType<typeof usePinnedLazyQuery>;
export type PinnedQueryResult = Apollo.QueryResult<PinnedQuery, PinnedQueryVariables>;
export const ProtocolOptionsDocument = gql`
    query ProtocolOptions($search: String, $values: [ID!]) {
  options: protocols(
    filters: {search: $search, ids: $values}
    pagination: {limit: 10}
  ) {
    value: id
    label: name
  }
}
    `;

/**
 * __useProtocolOptionsQuery__
 *
 * To run a query within a React component, call `useProtocolOptionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useProtocolOptionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useProtocolOptionsQuery({
 *   variables: {
 *      search: // value for 'search'
 *      values: // value for 'values'
 *   },
 * });
 */
export function useProtocolOptionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ProtocolOptionsQuery, ProtocolOptionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ProtocolOptionsQuery, ProtocolOptionsQueryVariables>(ProtocolOptionsDocument, options);
      }
export function useProtocolOptionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ProtocolOptionsQuery, ProtocolOptionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ProtocolOptionsQuery, ProtocolOptionsQueryVariables>(ProtocolOptionsDocument, options);
        }
export type ProtocolOptionsQueryHookResult = ReturnType<typeof useProtocolOptionsQuery>;
export type ProtocolOptionsLazyQueryHookResult = ReturnType<typeof useProtocolOptionsLazyQuery>;
export type ProtocolOptionsQueryResult = Apollo.QueryResult<ProtocolOptionsQuery, ProtocolOptionsQueryVariables>;
export const GetResolutionDocument = gql`
    query GetResolution($id: ID!) {
  resolution(id: $id) {
    ...Resolution
  }
}
    ${ResolutionFragmentDoc}`;

/**
 * __useGetResolutionQuery__
 *
 * To run a query within a React component, call `useGetResolutionQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetResolutionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetResolutionQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetResolutionQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetResolutionQuery, GetResolutionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetResolutionQuery, GetResolutionQueryVariables>(GetResolutionDocument, options);
      }
export function useGetResolutionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetResolutionQuery, GetResolutionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetResolutionQuery, GetResolutionQueryVariables>(GetResolutionDocument, options);
        }
export type GetResolutionQueryHookResult = ReturnType<typeof useGetResolutionQuery>;
export type GetResolutionLazyQueryHookResult = ReturnType<typeof useGetResolutionLazyQuery>;
export type GetResolutionQueryResult = Apollo.QueryResult<GetResolutionQuery, GetResolutionQueryVariables>;
export const ListResolutionsDocument = gql`
    query ListResolutions {
  resolutions {
    ...Resolution
  }
}
    ${ResolutionFragmentDoc}`;

/**
 * __useListResolutionsQuery__
 *
 * To run a query within a React component, call `useListResolutionsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListResolutionsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListResolutionsQuery({
 *   variables: {
 *   },
 * });
 */
export function useListResolutionsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListResolutionsQuery, ListResolutionsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListResolutionsQuery, ListResolutionsQueryVariables>(ListResolutionsDocument, options);
      }
export function useListResolutionsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListResolutionsQuery, ListResolutionsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListResolutionsQuery, ListResolutionsQueryVariables>(ListResolutionsDocument, options);
        }
export type ListResolutionsQueryHookResult = ReturnType<typeof useListResolutionsQuery>;
export type ListResolutionsLazyQueryHookResult = ReturnType<typeof useListResolutionsLazyQuery>;
export type ListResolutionsQueryResult = Apollo.QueryResult<ListResolutionsQuery, ListResolutionsQueryVariables>;
export const ShareWorkflowTaskDocument = gql`
    query ShareWorkflowTask($id: ID!) {
  task(id: $id) {
    id
    createdAt
    action {
      id
      name
    }
    root {
      id
      createdAt
      action {
        id
        name
      }
    }
  }
}
    `;

/**
 * __useShareWorkflowTaskQuery__
 *
 * To run a query within a React component, call `useShareWorkflowTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useShareWorkflowTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useShareWorkflowTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useShareWorkflowTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ShareWorkflowTaskQuery, ShareWorkflowTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ShareWorkflowTaskQuery, ShareWorkflowTaskQueryVariables>(ShareWorkflowTaskDocument, options);
      }
export function useShareWorkflowTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ShareWorkflowTaskQuery, ShareWorkflowTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ShareWorkflowTaskQuery, ShareWorkflowTaskQueryVariables>(ShareWorkflowTaskDocument, options);
        }
export type ShareWorkflowTaskQueryHookResult = ReturnType<typeof useShareWorkflowTaskQuery>;
export type ShareWorkflowTaskLazyQueryHookResult = ReturnType<typeof useShareWorkflowTaskLazyQuery>;
export type ShareWorkflowTaskQueryResult = Apollo.QueryResult<ShareWorkflowTaskQuery, ShareWorkflowTaskQueryVariables>;
export const ShortcutsDocument = gql`
    query Shortcuts($pagination: OffsetPaginationInput, $filters: ShortcutFilter, $ordering: [ShortcutOrder!]) {
  shortcuts(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListShortcut
  }
}
    ${ListShortcutFragmentDoc}`;

/**
 * __useShortcutsQuery__
 *
 * To run a query within a React component, call `useShortcutsQuery` and pass it any options that fit your needs.
 * When your component renders, `useShortcutsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useShortcutsQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useShortcutsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ShortcutsQuery, ShortcutsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ShortcutsQuery, ShortcutsQueryVariables>(ShortcutsDocument, options);
      }
export function useShortcutsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ShortcutsQuery, ShortcutsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ShortcutsQuery, ShortcutsQueryVariables>(ShortcutsDocument, options);
        }
export type ShortcutsQueryHookResult = ReturnType<typeof useShortcutsQuery>;
export type ShortcutsLazyQueryHookResult = ReturnType<typeof useShortcutsLazyQuery>;
export type ShortcutsQueryResult = Apollo.QueryResult<ShortcutsQuery, ShortcutsQueryVariables>;
export const ShortcutDocument = gql`
    query Shortcut($id: ID!) {
  shortcut(id: $id) {
    ...Shortcut
  }
}
    ${ShortcutFragmentDoc}`;

/**
 * __useShortcutQuery__
 *
 * To run a query within a React component, call `useShortcutQuery` and pass it any options that fit your needs.
 * When your component renders, `useShortcutQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useShortcutQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useShortcutQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ShortcutQuery, ShortcutQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ShortcutQuery, ShortcutQueryVariables>(ShortcutDocument, options);
      }
export function useShortcutLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ShortcutQuery, ShortcutQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ShortcutQuery, ShortcutQueryVariables>(ShortcutDocument, options);
        }
export type ShortcutQueryHookResult = ReturnType<typeof useShortcutQuery>;
export type ShortcutLazyQueryHookResult = ReturnType<typeof useShortcutLazyQuery>;
export type ShortcutQueryResult = Apollo.QueryResult<ShortcutQuery, ShortcutQueryVariables>;
export const SpacesDocument = gql`
    query Spaces($pagination: OffsetPaginationInput, $filters: SpaceFilter, $ordering: [SpaceOrder!]) {
  spaces(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListSpace
  }
}
    ${ListSpaceFragmentDoc}`;

/**
 * __useSpacesQuery__
 *
 * To run a query within a React component, call `useSpacesQuery` and pass it any options that fit your needs.
 * When your component renders, `useSpacesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSpacesQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useSpacesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<SpacesQuery, SpacesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SpacesQuery, SpacesQueryVariables>(SpacesDocument, options);
      }
export function useSpacesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SpacesQuery, SpacesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SpacesQuery, SpacesQueryVariables>(SpacesDocument, options);
        }
export type SpacesQueryHookResult = ReturnType<typeof useSpacesQuery>;
export type SpacesLazyQueryHookResult = ReturnType<typeof useSpacesLazyQuery>;
export type SpacesQueryResult = Apollo.QueryResult<SpacesQuery, SpacesQueryVariables>;
export const SpaceDocument = gql`
    query Space($id: ID!) {
  space(id: $id) {
    ...Space
  }
}
    ${SpaceFragmentDoc}`;

/**
 * __useSpaceQuery__
 *
 * To run a query within a React component, call `useSpaceQuery` and pass it any options that fit your needs.
 * When your component renders, `useSpaceQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSpaceQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useSpaceQuery(baseOptions: ApolloReactHooks.QueryHookOptions<SpaceQuery, SpaceQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SpaceQuery, SpaceQueryVariables>(SpaceDocument, options);
      }
export function useSpaceLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SpaceQuery, SpaceQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SpaceQuery, SpaceQueryVariables>(SpaceDocument, options);
        }
export type SpaceQueryHookResult = ReturnType<typeof useSpaceQuery>;
export type SpaceLazyQueryHookResult = ReturnType<typeof useSpaceLazyQuery>;
export type SpaceQueryResult = Apollo.QueryResult<SpaceQuery, SpaceQueryVariables>;
export const SpaceByReferenceDocument = gql`
    query SpaceByReference($room: String!) {
  spaceByReference(room: $room) {
    ...Space
  }
}
    ${SpaceFragmentDoc}`;

/**
 * __useSpaceByReferenceQuery__
 *
 * To run a query within a React component, call `useSpaceByReferenceQuery` and pass it any options that fit your needs.
 * When your component renders, `useSpaceByReferenceQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSpaceByReferenceQuery({
 *   variables: {
 *      room: // value for 'room'
 *   },
 * });
 */
export function useSpaceByReferenceQuery(baseOptions: ApolloReactHooks.QueryHookOptions<SpaceByReferenceQuery, SpaceByReferenceQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SpaceByReferenceQuery, SpaceByReferenceQueryVariables>(SpaceByReferenceDocument, options);
      }
export function useSpaceByReferenceLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SpaceByReferenceQuery, SpaceByReferenceQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SpaceByReferenceQuery, SpaceByReferenceQueryVariables>(SpaceByReferenceDocument, options);
        }
export type SpaceByReferenceQueryHookResult = ReturnType<typeof useSpaceByReferenceQuery>;
export type SpaceByReferenceLazyQueryHookResult = ReturnType<typeof useSpaceByReferenceLazyQuery>;
export type SpaceByReferenceQueryResult = Apollo.QueryResult<SpaceByReferenceQuery, SpaceByReferenceQueryVariables>;
export const GetStateDocument = gql`
    query GetState($id: ID!) {
  state(id: $id) {
    ...State
  }
}
    ${StateFragmentDoc}`;

/**
 * __useGetStateQuery__
 *
 * To run a query within a React component, call `useGetStateQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetStateQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetStateQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetStateQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetStateQuery, GetStateQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetStateQuery, GetStateQueryVariables>(GetStateDocument, options);
      }
export function useGetStateLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetStateQuery, GetStateQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetStateQuery, GetStateQueryVariables>(GetStateDocument, options);
        }
export type GetStateQueryHookResult = ReturnType<typeof useGetStateQuery>;
export type GetStateLazyQueryHookResult = ReturnType<typeof useGetStateLazyQuery>;
export type GetStateQueryResult = Apollo.QueryResult<GetStateQuery, GetStateQueryVariables>;
export const CheckoutDocument = gql`
    query Checkout($state: ID!, $globalRevision: Int, $timestamp: DateTime, $sessionId: ID, $forwardPatchCount: Int, $backwardPatchCount: Int) {
  checkout(
    state: $state
    globalRevision: $globalRevision
    timestamp: $timestamp
    sessionId: $sessionId
    forwardPatchCount: $forwardPatchCount
    backwardPatchCount: $backwardPatchCount
  ) {
    stateId
    value
    globalRevision
    forwardPatches {
      ...Patch
    }
    backwardPatches {
      ...Patch
    }
  }
}
    ${PatchFragmentDoc}`;

/**
 * __useCheckoutQuery__
 *
 * To run a query within a React component, call `useCheckoutQuery` and pass it any options that fit your needs.
 * When your component renders, `useCheckoutQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useCheckoutQuery({
 *   variables: {
 *      state: // value for 'state'
 *      globalRevision: // value for 'globalRevision'
 *      timestamp: // value for 'timestamp'
 *      sessionId: // value for 'sessionId'
 *      forwardPatchCount: // value for 'forwardPatchCount'
 *      backwardPatchCount: // value for 'backwardPatchCount'
 *   },
 * });
 */
export function useCheckoutQuery(baseOptions: ApolloReactHooks.QueryHookOptions<CheckoutQuery, CheckoutQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<CheckoutQuery, CheckoutQueryVariables>(CheckoutDocument, options);
      }
export function useCheckoutLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<CheckoutQuery, CheckoutQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<CheckoutQuery, CheckoutQueryVariables>(CheckoutDocument, options);
        }
export type CheckoutQueryHookResult = ReturnType<typeof useCheckoutQuery>;
export type CheckoutLazyQueryHookResult = ReturnType<typeof useCheckoutLazyQuery>;
export type CheckoutQueryResult = Apollo.QueryResult<CheckoutQuery, CheckoutQueryVariables>;
export const CheckoutAgentDocument = gql`
    query CheckoutAgent($agent: ID!, $globalRevision: Int, $timestamp: DateTime, $sessionId: ID, $forwardPatchCount: Int, $backwardPatchCount: Int) {
  checkoutAgent(
    agent: $agent
    globalRevision: $globalRevision
    timestamp: $timestamp
    sessionId: $sessionId
    forwardPatchCount: $forwardPatchCount
    backwardPatchCount: $backwardPatchCount
  ) {
    agentId
    values
    globalRevision
    forwardPatches {
      ...Patch
    }
    backwardPatches {
      ...Patch
    }
  }
}
    ${PatchFragmentDoc}`;

/**
 * __useCheckoutAgentQuery__
 *
 * To run a query within a React component, call `useCheckoutAgentQuery` and pass it any options that fit your needs.
 * When your component renders, `useCheckoutAgentQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useCheckoutAgentQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *      globalRevision: // value for 'globalRevision'
 *      timestamp: // value for 'timestamp'
 *      sessionId: // value for 'sessionId'
 *      forwardPatchCount: // value for 'forwardPatchCount'
 *      backwardPatchCount: // value for 'backwardPatchCount'
 *   },
 * });
 */
export function useCheckoutAgentQuery(baseOptions: ApolloReactHooks.QueryHookOptions<CheckoutAgentQuery, CheckoutAgentQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<CheckoutAgentQuery, CheckoutAgentQueryVariables>(CheckoutAgentDocument, options);
      }
export function useCheckoutAgentLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<CheckoutAgentQuery, CheckoutAgentQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<CheckoutAgentQuery, CheckoutAgentQueryVariables>(CheckoutAgentDocument, options);
        }
export type CheckoutAgentQueryHookResult = ReturnType<typeof useCheckoutAgentQuery>;
export type CheckoutAgentLazyQueryHookResult = ReturnType<typeof useCheckoutAgentLazyQuery>;
export type CheckoutAgentQueryResult = Apollo.QueryResult<CheckoutAgentQuery, CheckoutAgentQueryVariables>;
export const CheckoutAgentRevisionDocument = gql`
    query CheckoutAgentRevision($agent: ID!, $globalRevision: Int, $timestamp: DateTime, $sessionId: ID, $forwardPatchCount: Int, $backwardPatchCount: Int) {
  checkoutAgent(
    agent: $agent
    globalRevision: $globalRevision
    timestamp: $timestamp
    sessionId: $sessionId
    forwardPatchCount: $forwardPatchCount
    backwardPatchCount: $backwardPatchCount
  ) {
    agentId
    values
    globalRevision
    forwardPatches {
      ...Patch
      sessionId
    }
    backwardPatches {
      ...Patch
      sessionId
    }
  }
}
    ${PatchFragmentDoc}`;

/**
 * __useCheckoutAgentRevisionQuery__
 *
 * To run a query within a React component, call `useCheckoutAgentRevisionQuery` and pass it any options that fit your needs.
 * When your component renders, `useCheckoutAgentRevisionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useCheckoutAgentRevisionQuery({
 *   variables: {
 *      agent: // value for 'agent'
 *      globalRevision: // value for 'globalRevision'
 *      timestamp: // value for 'timestamp'
 *      sessionId: // value for 'sessionId'
 *      forwardPatchCount: // value for 'forwardPatchCount'
 *      backwardPatchCount: // value for 'backwardPatchCount'
 *   },
 * });
 */
export function useCheckoutAgentRevisionQuery(baseOptions: ApolloReactHooks.QueryHookOptions<CheckoutAgentRevisionQuery, CheckoutAgentRevisionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<CheckoutAgentRevisionQuery, CheckoutAgentRevisionQueryVariables>(CheckoutAgentRevisionDocument, options);
      }
export function useCheckoutAgentRevisionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<CheckoutAgentRevisionQuery, CheckoutAgentRevisionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<CheckoutAgentRevisionQuery, CheckoutAgentRevisionQueryVariables>(CheckoutAgentRevisionDocument, options);
        }
export type CheckoutAgentRevisionQueryHookResult = ReturnType<typeof useCheckoutAgentRevisionQuery>;
export type CheckoutAgentRevisionLazyQueryHookResult = ReturnType<typeof useCheckoutAgentRevisionLazyQuery>;
export type CheckoutAgentRevisionQueryResult = Apollo.QueryResult<CheckoutAgentRevisionQuery, CheckoutAgentRevisionQueryVariables>;
export const SessionBoundariesDocument = gql`
    query SessionBoundaries($sessionId: ID!) {
  sessionBoundaries(sessionId: $sessionId) {
    sessionId
    startGlobalRevision
    endGlobalRevision
  }
}
    `;

/**
 * __useSessionBoundariesQuery__
 *
 * To run a query within a React component, call `useSessionBoundariesQuery` and pass it any options that fit your needs.
 * When your component renders, `useSessionBoundariesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSessionBoundariesQuery({
 *   variables: {
 *      sessionId: // value for 'sessionId'
 *   },
 * });
 */
export function useSessionBoundariesQuery(baseOptions: ApolloReactHooks.QueryHookOptions<SessionBoundariesQuery, SessionBoundariesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SessionBoundariesQuery, SessionBoundariesQueryVariables>(SessionBoundariesDocument, options);
      }
export function useSessionBoundariesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SessionBoundariesQuery, SessionBoundariesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SessionBoundariesQuery, SessionBoundariesQueryVariables>(SessionBoundariesDocument, options);
        }
export type SessionBoundariesQueryHookResult = ReturnType<typeof useSessionBoundariesQuery>;
export type SessionBoundariesLazyQueryHookResult = ReturnType<typeof useSessionBoundariesLazyQuery>;
export type SessionBoundariesQueryResult = Apollo.QueryResult<SessionBoundariesQuery, SessionBoundariesQueryVariables>;
export const ListStatesDocument = gql`
    query ListStates($filters: StateFilter, $ordering: [StateOrder!], $pagination: OffsetPaginationInput) {
  states(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListState
  }
}
    ${ListStateFragmentDoc}`;

/**
 * __useListStatesQuery__
 *
 * To run a query within a React component, call `useListStatesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListStatesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListStatesQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListStatesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListStatesQuery, ListStatesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListStatesQuery, ListStatesQueryVariables>(ListStatesDocument, options);
      }
export function useListStatesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListStatesQuery, ListStatesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListStatesQuery, ListStatesQueryVariables>(ListStatesDocument, options);
        }
export type ListStatesQueryHookResult = ReturnType<typeof useListStatesQuery>;
export type ListStatesLazyQueryHookResult = ReturnType<typeof useListStatesLazyQuery>;
export type ListStatesQueryResult = Apollo.QueryResult<ListStatesQuery, ListStatesQueryVariables>;
export const GetStructureDocument = gql`
    query GetStructure($id: ID!) {
  structure(identifier: $id) {
    ...Structure
  }
}
    ${StructureFragmentDoc}`;

/**
 * __useGetStructureQuery__
 *
 * To run a query within a React component, call `useGetStructureQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetStructureQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetStructureQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetStructureQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetStructureQuery, GetStructureQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetStructureQuery, GetStructureQueryVariables>(GetStructureDocument, options);
      }
export function useGetStructureLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetStructureQuery, GetStructureQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetStructureQuery, GetStructureQueryVariables>(GetStructureDocument, options);
        }
export type GetStructureQueryHookResult = ReturnType<typeof useGetStructureQuery>;
export type GetStructureLazyQueryHookResult = ReturnType<typeof useGetStructureLazyQuery>;
export type GetStructureQueryResult = Apollo.QueryResult<GetStructureQuery, GetStructureQueryVariables>;
export const ListStructuresDocument = gql`
    query ListStructures($search: String, $pagination: OffsetPaginationInput) {
  structures(search: $search, pagination: $pagination) {
    ...ListStructure
  }
}
    ${ListStructureFragmentDoc}`;

/**
 * __useListStructuresQuery__
 *
 * To run a query within a React component, call `useListStructuresQuery` and pass it any options that fit your needs.
 * When your component renders, `useListStructuresQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListStructuresQuery({
 *   variables: {
 *      search: // value for 'search'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListStructuresQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListStructuresQuery, ListStructuresQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListStructuresQuery, ListStructuresQueryVariables>(ListStructuresDocument, options);
      }
export function useListStructuresLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListStructuresQuery, ListStructuresQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListStructuresQuery, ListStructuresQueryVariables>(ListStructuresDocument, options);
        }
export type ListStructuresQueryHookResult = ReturnType<typeof useListStructuresQuery>;
export type ListStructuresLazyQueryHookResult = ReturnType<typeof useListStructuresLazyQuery>;
export type ListStructuresQueryResult = Apollo.QueryResult<ListStructuresQuery, ListStructuresQueryVariables>;
export const GetStructurePackageDocument = gql`
    query GetStructurePackage($id: ID!) {
  structurePackage(key: $id) {
    ...StructurePackage
  }
}
    ${StructurePackageFragmentDoc}`;

/**
 * __useGetStructurePackageQuery__
 *
 * To run a query within a React component, call `useGetStructurePackageQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetStructurePackageQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetStructurePackageQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetStructurePackageQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetStructurePackageQuery, GetStructurePackageQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetStructurePackageQuery, GetStructurePackageQueryVariables>(GetStructurePackageDocument, options);
      }
export function useGetStructurePackageLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetStructurePackageQuery, GetStructurePackageQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetStructurePackageQuery, GetStructurePackageQueryVariables>(GetStructurePackageDocument, options);
        }
export type GetStructurePackageQueryHookResult = ReturnType<typeof useGetStructurePackageQuery>;
export type GetStructurePackageLazyQueryHookResult = ReturnType<typeof useGetStructurePackageLazyQuery>;
export type GetStructurePackageQueryResult = Apollo.QueryResult<GetStructurePackageQuery, GetStructurePackageQueryVariables>;
export const ListStructurePackageDocument = gql`
    query ListStructurePackage($search: String, $pagination: OffsetPaginationInput) {
  structurePackages(search: $search, pagination: $pagination) {
    ...ListStructurePackage
  }
}
    ${ListStructurePackageFragmentDoc}`;

/**
 * __useListStructurePackageQuery__
 *
 * To run a query within a React component, call `useListStructurePackageQuery` and pass it any options that fit your needs.
 * When your component renders, `useListStructurePackageQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListStructurePackageQuery({
 *   variables: {
 *      search: // value for 'search'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListStructurePackageQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListStructurePackageQuery, ListStructurePackageQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListStructurePackageQuery, ListStructurePackageQueryVariables>(ListStructurePackageDocument, options);
      }
export function useListStructurePackageLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListStructurePackageQuery, ListStructurePackageQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListStructurePackageQuery, ListStructurePackageQueryVariables>(ListStructurePackageDocument, options);
        }
export type ListStructurePackageQueryHookResult = ReturnType<typeof useListStructurePackageQuery>;
export type ListStructurePackageLazyQueryHookResult = ReturnType<typeof useListStructurePackageLazyQuery>;
export type ListStructurePackageQueryResult = Apollo.QueryResult<ListStructurePackageQuery, ListStructurePackageQueryVariables>;
export const MyTasksDocument = gql`
    query MyTasks {
  myTasks {
    ...LiveTask
  }
}
    ${LiveTaskFragmentDoc}`;

/**
 * __useMyTasksQuery__
 *
 * To run a query within a React component, call `useMyTasksQuery` and pass it any options that fit your needs.
 * When your component renders, `useMyTasksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMyTasksQuery({
 *   variables: {
 *   },
 * });
 */
export function useMyTasksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MyTasksQuery, MyTasksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MyTasksQuery, MyTasksQueryVariables>(MyTasksDocument, options);
      }
export function useMyTasksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MyTasksQuery, MyTasksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MyTasksQuery, MyTasksQueryVariables>(MyTasksDocument, options);
        }
export type MyTasksQueryHookResult = ReturnType<typeof useMyTasksQuery>;
export type MyTasksLazyQueryHookResult = ReturnType<typeof useMyTasksLazyQuery>;
export type MyTasksQueryResult = Apollo.QueryResult<MyTasksQuery, MyTasksQueryVariables>;
export const DetailTaskDocument = gql`
    query DetailTask($id: ID!) {
  task(id: $id) {
    ...DetailTask
  }
}
    ${DetailTaskFragmentDoc}`;

/**
 * __useDetailTaskQuery__
 *
 * To run a query within a React component, call `useDetailTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useDetailTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDetailTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDetailTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DetailTaskQuery, DetailTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DetailTaskQuery, DetailTaskQueryVariables>(DetailTaskDocument, options);
      }
export function useDetailTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DetailTaskQuery, DetailTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DetailTaskQuery, DetailTaskQueryVariables>(DetailTaskDocument, options);
        }
export type DetailTaskQueryHookResult = ReturnType<typeof useDetailTaskQuery>;
export type DetailTaskLazyQueryHookResult = ReturnType<typeof useDetailTaskLazyQuery>;
export type DetailTaskQueryResult = Apollo.QueryResult<DetailTaskQuery, DetailTaskQueryVariables>;
export const TaskDocument = gql`
    query Task($id: ID!) {
  task(id: $id) {
    ...LiveTask
  }
}
    ${LiveTaskFragmentDoc}`;

/**
 * __useTaskQuery__
 *
 * To run a query within a React component, call `useTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TaskQuery, TaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TaskQuery, TaskQueryVariables>(TaskDocument, options);
      }
export function useTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TaskQuery, TaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TaskQuery, TaskQueryVariables>(TaskDocument, options);
        }
export type TaskQueryHookResult = ReturnType<typeof useTaskQuery>;
export type TaskLazyQueryHookResult = ReturnType<typeof useTaskLazyQuery>;
export type TaskQueryResult = Apollo.QueryResult<TaskQuery, TaskQueryVariables>;
export const ChildTaskDocument = gql`
    query ChildTask($id: ID!) {
  task(id: $id) {
    ...ChildTask
  }
}
    ${ChildTaskFragmentDoc}`;

/**
 * __useChildTaskQuery__
 *
 * To run a query within a React component, call `useChildTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useChildTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useChildTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useChildTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ChildTaskQuery, ChildTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ChildTaskQuery, ChildTaskQueryVariables>(ChildTaskDocument, options);
      }
export function useChildTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ChildTaskQuery, ChildTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ChildTaskQuery, ChildTaskQueryVariables>(ChildTaskDocument, options);
        }
export type ChildTaskQueryHookResult = ReturnType<typeof useChildTaskQuery>;
export type ChildTaskLazyQueryHookResult = ReturnType<typeof useChildTaskLazyQuery>;
export type ChildTaskQueryResult = Apollo.QueryResult<ChildTaskQuery, ChildTaskQueryVariables>;
export const FullTaskDocument = gql`
    query FullTask($id: ID!) {
  task(id: $id) {
    ...PostmanTask
  }
}
    ${PostmanTaskFragmentDoc}`;

/**
 * __useFullTaskQuery__
 *
 * To run a query within a React component, call `useFullTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useFullTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useFullTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useFullTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<FullTaskQuery, FullTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<FullTaskQuery, FullTaskQueryVariables>(FullTaskDocument, options);
      }
export function useFullTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<FullTaskQuery, FullTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<FullTaskQuery, FullTaskQueryVariables>(FullTaskDocument, options);
        }
export type FullTaskQueryHookResult = ReturnType<typeof useFullTaskQuery>;
export type FullTaskLazyQueryHookResult = ReturnType<typeof useFullTaskLazyQuery>;
export type FullTaskQueryResult = Apollo.QueryResult<FullTaskQuery, FullTaskQueryVariables>;
export const ListTasksDocument = gql`
    query ListTasks($filter: TaskFilter, $ordering: [TaskOrder!], $pagination: OffsetPaginationInput) {
  tasks(filters: $filter, pagination: $pagination, ordering: $ordering) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;

/**
 * __useListTasksQuery__
 *
 * To run a query within a React component, call `useListTasksQuery` and pass it any options that fit your needs.
 * When your component renders, `useListTasksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListTasksQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListTasksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListTasksQuery, ListTasksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListTasksQuery, ListTasksQueryVariables>(ListTasksDocument, options);
      }
export function useListTasksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListTasksQuery, ListTasksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListTasksQuery, ListTasksQueryVariables>(ListTasksDocument, options);
        }
export type ListTasksQueryHookResult = ReturnType<typeof useListTasksQuery>;
export type ListTasksLazyQueryHookResult = ReturnType<typeof useListTasksLazyQuery>;
export type ListTasksQueryResult = Apollo.QueryResult<ListTasksQuery, ListTasksQueryVariables>;
export const PastTasksDocument = gql`
    query PastTasks($filter: TaskFilter, $ordering: [TaskOrder!], $pagination: OffsetPaginationInput) {
  tasks(filters: $filter, pagination: $pagination, ordering: $ordering) {
    ...PastTask
  }
}
    ${PastTaskFragmentDoc}`;

/**
 * __usePastTasksQuery__
 *
 * To run a query within a React component, call `usePastTasksQuery` and pass it any options that fit your needs.
 * When your component renders, `usePastTasksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = usePastTasksQuery({
 *   variables: {
 *      filter: // value for 'filter'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function usePastTasksQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<PastTasksQuery, PastTasksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<PastTasksQuery, PastTasksQueryVariables>(PastTasksDocument, options);
      }
export function usePastTasksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<PastTasksQuery, PastTasksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<PastTasksQuery, PastTasksQueryVariables>(PastTasksDocument, options);
        }
export type PastTasksQueryHookResult = ReturnType<typeof usePastTasksQuery>;
export type PastTasksLazyQueryHookResult = ReturnType<typeof usePastTasksLazyQuery>;
export type PastTasksQueryResult = Apollo.QueryResult<PastTasksQuery, PastTasksQueryVariables>;
export const NoChildrenDetailTaskDocument = gql`
    query NoChildrenDetailTask($id: ID!) {
  task(id: $id) {
    ...NoChildrenDetailTask
  }
}
    ${NoChildrenDetailTaskFragmentDoc}`;

/**
 * __useNoChildrenDetailTaskQuery__
 *
 * To run a query within a React component, call `useNoChildrenDetailTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useNoChildrenDetailTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useNoChildrenDetailTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useNoChildrenDetailTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<NoChildrenDetailTaskQuery, NoChildrenDetailTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<NoChildrenDetailTaskQuery, NoChildrenDetailTaskQueryVariables>(NoChildrenDetailTaskDocument, options);
      }
export function useNoChildrenDetailTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<NoChildrenDetailTaskQuery, NoChildrenDetailTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<NoChildrenDetailTaskQuery, NoChildrenDetailTaskQueryVariables>(NoChildrenDetailTaskDocument, options);
        }
export type NoChildrenDetailTaskQueryHookResult = ReturnType<typeof useNoChildrenDetailTaskQuery>;
export type NoChildrenDetailTaskLazyQueryHookResult = ReturnType<typeof useNoChildrenDetailTaskLazyQuery>;
export type NoChildrenDetailTaskQueryResult = Apollo.QueryResult<NoChildrenDetailTaskQuery, NoChildrenDetailTaskQueryVariables>;
export const HoverTaskDocument = gql`
    query HoverTask($id: ID!) {
  task(id: $id) {
    ...HoverTask
  }
}
    ${HoverTaskFragmentDoc}`;

/**
 * __useHoverTaskQuery__
 *
 * To run a query within a React component, call `useHoverTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useHoverTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useHoverTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useHoverTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<HoverTaskQuery, HoverTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<HoverTaskQuery, HoverTaskQueryVariables>(HoverTaskDocument, options);
      }
export function useHoverTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<HoverTaskQuery, HoverTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<HoverTaskQuery, HoverTaskQueryVariables>(HoverTaskDocument, options);
        }
export type HoverTaskQueryHookResult = ReturnType<typeof useHoverTaskQuery>;
export type HoverTaskLazyQueryHookResult = ReturnType<typeof useHoverTaskLazyQuery>;
export type HoverTaskQueryResult = Apollo.QueryResult<HoverTaskQuery, HoverTaskQueryVariables>;
export const TaskBloksDocument = gql`
    query TaskBloks($id: ID!) {
  task(id: $id) {
    id
    isDone
    latestEventKind
    bloks {
      ...TaskBlok
    }
  }
}
    ${TaskBlokFragmentDoc}`;

/**
 * __useTaskBloksQuery__
 *
 * To run a query within a React component, call `useTaskBloksQuery` and pass it any options that fit your needs.
 * When your component renders, `useTaskBloksQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTaskBloksQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTaskBloksQuery(baseOptions: ApolloReactHooks.QueryHookOptions<TaskBloksQuery, TaskBloksQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TaskBloksQuery, TaskBloksQueryVariables>(TaskBloksDocument, options);
      }
export function useTaskBloksLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TaskBloksQuery, TaskBloksQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TaskBloksQuery, TaskBloksQueryVariables>(TaskBloksDocument, options);
        }
export type TaskBloksQueryHookResult = ReturnType<typeof useTaskBloksQuery>;
export type TaskBloksLazyQueryHookResult = ReturnType<typeof useTaskBloksLazyQuery>;
export type TaskBloksQueryResult = Apollo.QueryResult<TaskBloksQuery, TaskBloksQueryVariables>;
export const ToolboxesDocument = gql`
    query Toolboxes($pagination: OffsetPaginationInput, $filters: ToolboxFilter, $ordering: [ToolboxOrder!]) {
  toolboxes(ordering: $ordering, pagination: $pagination, filters: $filters) {
    ...ListToolbox
  }
}
    ${ListToolboxFragmentDoc}`;

/**
 * __useToolboxesQuery__
 *
 * To run a query within a React component, call `useToolboxesQuery` and pass it any options that fit your needs.
 * When your component renders, `useToolboxesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useToolboxesQuery({
 *   variables: {
 *      pagination: // value for 'pagination'
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *   },
 * });
 */
export function useToolboxesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ToolboxesQuery, ToolboxesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ToolboxesQuery, ToolboxesQueryVariables>(ToolboxesDocument, options);
      }
export function useToolboxesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ToolboxesQuery, ToolboxesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ToolboxesQuery, ToolboxesQueryVariables>(ToolboxesDocument, options);
        }
export type ToolboxesQueryHookResult = ReturnType<typeof useToolboxesQuery>;
export type ToolboxesLazyQueryHookResult = ReturnType<typeof useToolboxesLazyQuery>;
export type ToolboxesQueryResult = Apollo.QueryResult<ToolboxesQuery, ToolboxesQueryVariables>;
export const ToolboxDocument = gql`
    query Toolbox($id: ID!) {
  toolbox(id: $id) {
    ...Toolbox
  }
}
    ${ToolboxFragmentDoc}`;

/**
 * __useToolboxQuery__
 *
 * To run a query within a React component, call `useToolboxQuery` and pass it any options that fit your needs.
 * When your component renders, `useToolboxQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useToolboxQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useToolboxQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ToolboxQuery, ToolboxQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ToolboxQuery, ToolboxQueryVariables>(ToolboxDocument, options);
      }
export function useToolboxLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ToolboxQuery, ToolboxQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ToolboxQuery, ToolboxQueryVariables>(ToolboxDocument, options);
        }
export type ToolboxQueryHookResult = ReturnType<typeof useToolboxQuery>;
export type ToolboxLazyQueryHookResult = ReturnType<typeof useToolboxLazyQuery>;
export type ToolboxQueryResult = Apollo.QueryResult<ToolboxQuery, ToolboxQueryVariables>;
export const ModulesDocument = gql`
    query Modules {
  modules {
    ...Module
  }
}
    ${ModuleFragmentDoc}`;

/**
 * __useModulesQuery__
 *
 * To run a query within a React component, call `useModulesQuery` and pass it any options that fit your needs.
 * When your component renders, `useModulesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useModulesQuery({
 *   variables: {
 *   },
 * });
 */
export function useModulesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ModulesQuery, ModulesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ModulesQuery, ModulesQueryVariables>(ModulesDocument, options);
      }
export function useModulesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ModulesQuery, ModulesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ModulesQuery, ModulesQueryVariables>(ModulesDocument, options);
        }
export type ModulesQueryHookResult = ReturnType<typeof useModulesQuery>;
export type ModulesLazyQueryHookResult = ReturnType<typeof useModulesLazyQuery>;
export type ModulesQueryResult = Apollo.QueryResult<ModulesQuery, ModulesQueryVariables>;
export const WatchAssetsDocument = gql`
    subscription WatchAssets($refs: [String!]) {
  assets(refs: $refs) {
    id
    ref
    kind
  }
}
    `;

/**
 * __useWatchAssetsSubscription__
 *
 * To run a query within a React component, call `useWatchAssetsSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchAssetsSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchAssetsSubscription({
 *   variables: {
 *      refs: // value for 'refs'
 *   },
 * });
 */
export function useWatchAssetsSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchAssetsSubscription, WatchAssetsSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchAssetsSubscription, WatchAssetsSubscriptionVariables>(WatchAssetsDocument, options);
      }
export type WatchAssetsSubscriptionHookResult = ReturnType<typeof useWatchAssetsSubscription>;
export type WatchAssetsSubscriptionResult = Apollo.SubscriptionResult<WatchAssetsSubscription>;
export const WatchSchedulesDocument = gql`
    subscription WatchSchedules {
  schedules {
    create {
      ...RuleChange
    }
    update {
      ...RuleChange
    }
    delete
  }
}
    ${RuleChangeFragmentDoc}`;

/**
 * __useWatchSchedulesSubscription__
 *
 * To run a query within a React component, call `useWatchSchedulesSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchSchedulesSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchSchedulesSubscription({
 *   variables: {
 *   },
 * });
 */
export function useWatchSchedulesSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchSchedulesSubscription, WatchSchedulesSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchSchedulesSubscription, WatchSchedulesSubscriptionVariables>(WatchSchedulesDocument, options);
      }
export type WatchSchedulesSubscriptionHookResult = ReturnType<typeof useWatchSchedulesSubscription>;
export type WatchSchedulesSubscriptionResult = Apollo.SubscriptionResult<WatchSchedulesSubscription>;
export const WatchTriggersDocument = gql`
    subscription WatchTriggers {
  triggers {
    create {
      ...RuleChange
    }
    update {
      ...RuleChange
    }
    delete
  }
}
    ${RuleChangeFragmentDoc}`;

/**
 * __useWatchTriggersSubscription__
 *
 * To run a query within a React component, call `useWatchTriggersSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchTriggersSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchTriggersSubscription({
 *   variables: {
 *   },
 * });
 */
export function useWatchTriggersSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchTriggersSubscription, WatchTriggersSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchTriggersSubscription, WatchTriggersSubscriptionVariables>(WatchTriggersDocument, options);
      }
export type WatchTriggersSubscriptionHookResult = ReturnType<typeof useWatchTriggersSubscription>;
export type WatchTriggersSubscriptionResult = Apollo.SubscriptionResult<WatchTriggersSubscription>;
export const WatchSignalsDocument = gql`
    subscription WatchSignals {
  signals {
    create {
      ...SignalChange
    }
    update {
      ...SignalChange
    }
  }
}
    ${SignalChangeFragmentDoc}`;

/**
 * __useWatchSignalsSubscription__
 *
 * To run a query within a React component, call `useWatchSignalsSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchSignalsSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchSignalsSubscription({
 *   variables: {
 *   },
 * });
 */
export function useWatchSignalsSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<WatchSignalsSubscription, WatchSignalsSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchSignalsSubscription, WatchSignalsSubscriptionVariables>(WatchSignalsDocument, options);
      }
export type WatchSignalsSubscriptionHookResult = ReturnType<typeof useWatchSignalsSubscription>;
export type WatchSignalsSubscriptionResult = Apollo.SubscriptionResult<WatchSignalsSubscription>;
export const WatchImplementationDocument = gql`
    subscription WatchImplementation($implementation: ID!) {
  implementationChange(implementation: $implementation) {
    ...DetailImplementation
  }
}
    ${DetailImplementationFragmentDoc}`;

/**
 * __useWatchImplementationSubscription__
 *
 * To run a query within a React component, call `useWatchImplementationSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchImplementationSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchImplementationSubscription({
 *   variables: {
 *      implementation: // value for 'implementation'
 *   },
 * });
 */
export function useWatchImplementationSubscription(baseOptions: ApolloReactHooks.SubscriptionHookOptions<WatchImplementationSubscription, WatchImplementationSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchImplementationSubscription, WatchImplementationSubscriptionVariables>(WatchImplementationDocument, options);
      }
export type WatchImplementationSubscriptionHookResult = ReturnType<typeof useWatchImplementationSubscription>;
export type WatchImplementationSubscriptionResult = Apollo.SubscriptionResult<WatchImplementationSubscription>;
export const WatchImplementationsDocument = gql`
    subscription WatchImplementations($agent: ID!) {
  implementations(agent: $agent) {
    create {
      ...ListImplementation
    }
    update {
      ...ListImplementation
    }
    delete
  }
}
    ${ListImplementationFragmentDoc}`;

/**
 * __useWatchImplementationsSubscription__
 *
 * To run a query within a React component, call `useWatchImplementationsSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchImplementationsSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchImplementationsSubscription({
 *   variables: {
 *      agent: // value for 'agent'
 *   },
 * });
 */
export function useWatchImplementationsSubscription(baseOptions: ApolloReactHooks.SubscriptionHookOptions<WatchImplementationsSubscription, WatchImplementationsSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchImplementationsSubscription, WatchImplementationsSubscriptionVariables>(WatchImplementationsDocument, options);
      }
export type WatchImplementationsSubscriptionHookResult = ReturnType<typeof useWatchImplementationsSubscription>;
export type WatchImplementationsSubscriptionResult = Apollo.SubscriptionResult<WatchImplementationsSubscription>;