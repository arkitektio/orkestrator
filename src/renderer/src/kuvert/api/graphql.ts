import { gql } from '@/core/connection/graphql/lazyGql';
import * as Apollo from '@apollo/client';
import * as ApolloReactHooks from '@/kuvert/api/funcs';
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
  /** A number of bytes. 64-bit, unlike Int: serialized as a JSON number, and accepted as a number or a numeric string. */
  ByteCount: { input: number; output: number; }
  /** Date with time (isoformat) */
  DateTime: { input: string; output: string; }
  /** The `JSON` scalar type represents JSON values as specified by [ECMA-404](https://ecma-international.org/wp-content/uploads/ECMA-404_2nd_edition_december_2017.pdf). */
  JSON: { input: any; output: any; }
  _Any: { input: any; output: any; }
};

/** Objects to put in a collaboration at once: all of them, or none */
export type AddManyToCollaborationInput = {
  /** The collaboration's key (lok's) */
  collaboration: Scalars['ID']['input'];
  /** The collaboration's name, kept here when these are the first things put in */
  name?: InputMaybe<Scalars['String']['input']>;
  /** What to put in; a whole before its parts */
  objects: Array<CollaborationObjectRef>;
};

/** A mail address with its display name. */
export type Address = {
  __typename?: 'Address';
  /** The address. */
  address: Scalars['String']['output'];
  /** The display name (may be empty). */
  name: Scalars['String']['output'];
};

/** A span of a message's text an app marked as something to act on (an address, a date), with the params (`value`) an action is handed for it. Found again in the text by its quote: `exact`, with `prefix` and `suffix` around it. */
export type Anchor = {
  __typename?: 'Anchor';
  /** The mailbox. */
  account: MailAccount;
  /** The client id of the app that set it, if one did. */
  appClientId?: Maybe<Scalars['String']['output']>;
  /** The app's confidence (0–1). */
  confidence?: Maybe<Scalars['Float']['output']>;
  /** When. */
  createdAt: Scalars['DateTime']['output'];
  /** This object's descriptors, a flat mapping of key to value: the facts about it that an action's port can `require` and a trigger can test (e.g. `@kuvert/message_count`). The keys are the ones kuvert declares for this structure, and the values are the ones a signal about the object carries. Empty for a structure that declares none */
  descriptors: Scalars['JSON']['output'];
  /** The quoted text. */
  exact: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  /** What the span is (address, date, person…). */
  kind: Scalars['String']['output'];
  /** How to show it. */
  label: Scalars['String']['output'];
  /** The message it is in: the newest copy the caller sees, null when none is left. */
  message?: Maybe<Message>;
  /** The text just before it. */
  prefix: Scalars['String']['output'];
  /** The text just after it. */
  suffix: Scalars['String']['output'];
  /** The params an action is handed with it. */
  value: Scalars['JSON']['output'];
};

/**
 * A span of a message's text an app marked as something to act on (an address, a date), with its params.
 *
 * Kept under the message key, as categories are, so moves and copies keep it. Found again by
 * its quote (``exact`` with some ``prefix`` and ``suffix``), never by offsets: the text and the
 * HTML of a mail differ in whitespace.
 */
export type AnchorFilter = {
  AND?: InputMaybe<AnchorFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<AnchorFilter>;
  OR?: InputMaybe<AnchorFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  kind?: InputMaybe<Scalars['String']['input']>;
  message?: InputMaybe<Scalars['ID']['input']>;
  requires?: InputMaybe<Array<DescriptorConstraintInput>>;
};

/** A span of the message's text, and what it is. */
export type AnchorInput = {
  /** How sure the app is (0–1). */
  confidence?: InputMaybe<Scalars['Float']['input']>;
  /** The quoted text, as it is in the message's `textBody` (whitespace may differ). */
  exact: Scalars['String']['input'];
  /** What the span is, a slug (address, date, person…): what actions match on. */
  kind: Scalars['String']['input'];
  /** How to show it. */
  label?: Scalars['String']['input'];
  /** Some text just before it, to tell repeats apart. */
  prefix?: Scalars['String']['input'];
  /** Some text just after it. */
  suffix?: Scalars['String']['input'];
  /** The params an action is handed with it (none: {}). */
  value?: InputMaybe<Scalars['JSON']['input']>;
};

/** A file attached to a message. */
export type Attachment = {
  __typename?: 'Attachment';
  /** The Content-ID an HTML body references (cid:), without angle brackets. */
  contentId?: Maybe<Scalars['String']['output']>;
  /** The MIME type. */
  contentType: Scalars['String']['output'];
  /** The other attachments of this organization holding the same bytes: the same stored file, or one whose `digest` and size are this one's (the same document sent in several mails). Empty while the digest is owed; read only */
  duplicates: Array<Attachment>;
  /** The file name, as the sender gave it. */
  filename: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  /** Shown inside the HTML body (an inline image), not as a download. */
  inline: Scalars['Boolean']['output'];
  /** The part's position among the message's attachments. */
  position: Scalars['Int']['output'];
  /** The decoded size in bytes. */
  size: Scalars['Int']['output'];
  /** The bytes in the datalayer (request a read grant from it); null without a datalayer. */
  store?: Maybe<BigFileStore>;
};

/** How a started login finishes. */
export enum AuthFinish {
  Poll = 'POLL',
  Redirect = 'REDIRECT'
}

/** How the service logs in. PASSWORD: Username and (app) password; XOAUTH2: OAuth 2.0 access token (SASL XOAUTH2). */
export enum AuthMethod {
  Password = 'PASSWORD',
  Xoauth2 = 'XOAUTH2'
}

/** A Structure: what the login linked, so the app can open its page. */
export type AuthResult = {
  __typename?: 'AuthResult';
  id: Scalars['ID']['output'];
  identifier: Scalars['String']['output'];
  label?: Maybe<Scalars['String']['output']>;
};

/** A login at an external provider, the same shape in every service. Open `openUrl` in the user's browser; then, by `finish`: REDIRECT — the provider redirects to `redirectUrl` with `code` and `state`, call `completeAuth` with both; POLL — call `completeAuth` with the `state` every `interval` seconds until `status` is not PENDING. */
export type AuthSession = {
  __typename?: 'AuthSession';
  /** FAILED: machine-readable, the service's own error codes. */
  errorCode?: Maybe<Scalars['String']['output']>;
  /** FAILED: one sentence for the user. */
  errorMessage?: Maybe<Scalars['String']['output']>;
  /** Until when the first approval can happen. */
  expiresAt: Scalars['DateTime']['output'];
  finish: AuthFinish;
  /** POLL: seconds between two completeAuth calls. */
  interval?: Maybe<Scalars['Int']['output']>;
  /** https. What the app opens in the user's browser. */
  openUrl: Scalars['String']['output'];
  /** REDIRECT: where the provider sends the browser back to (the relay URL). */
  redirectUrl?: Maybe<Scalars['String']['output']>;
  /** DONE: what was linked. May be set earlier when it already exists (a relink). */
  result?: Maybe<AuthResult>;
  /** Opaque, unguessable, single-use, stored server-side. THE handle of the login. */
  state: Scalars['String']['output'];
  status: AuthStatus;
  /** Null until the first approval; then what is still awaited, e.g. MFA. */
  step?: Maybe<Scalars['String']['output']>;
  /** POLL: the code the user confirms on the provider's page. */
  userCode?: Maybe<Scalars['String']['output']>;
};

/** Where a login is. */
export enum AuthStatus {
  Cancelled = 'CANCELLED',
  Done = 'DONE',
  Expired = 'EXPIRED',
  Failed = 'FAILED',
  Pending = 'PENDING'
}

/** Temporary S3 credentials for reading a big file. */
export type BigFileAccessGrant = {
  __typename?: 'BigFileAccessGrant';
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

/** A BigFileStore represents a large object stored behind the S3 datalayer. */
export type BigFileStore = {
  __typename?: 'BigFileStore';
  /** Get temporary S3 read credentials for the object. */
  accessGrant: BigFileAccessGrant;
  /** The datalayer bucket/service this store belongs to. */
  bucket: Scalars['String']['output'];
  /** The client-provided content type for the uploaded file. */
  contentType?: Maybe<Scalars['String']['output']>;
  /** What the bytes are: the hex SHA-256 composite over parts cut at a size that follows from the file's size (`digestAlgorithm`). Two files with the same digest and size hold the same bytes. Null while it is owed */
  digest?: Maybe<Scalars['String']['output']>;
  /** How `digest` was computed: `sha256-composite` */
  digestAlgorithm?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** The object key/path within the datalayer bucket. */
  key: Scalars['String']['output'];
  /** The byte budget the upload grant advertised for this store. Advertised, not enforced: a session policy bounds what a credential may write, never how much, so a store may exceed this */
  maxBytes?: Maybe<Scalars['ByteCount']['output']>;
  /** The original client-provided file name. */
  originalFileName?: Maybe<Scalars['String']['output']>;
  /** The object-store URI of the file */
  path: Scalars['String']['output'];
  /** The tier its bytes are in now; differs from `tier` while a move is pending */
  placedTier: StorageTier;
  /** A fingerprint of the size and three windows of the file: what a client computes before uploading, to ask whether the file may already be stored. A candidate, not a proof */
  sample?: Maybe<Scalars['String']['output']>;
  /** How many bytes this store actually holds, measured when its upload was finished. Null while unfinished, or for stores written before this was recorded */
  sizeBytes?: Maybe<Scalars['ByteCount']['output']>;
  /** Until when a thawed copy of archived bytes is readable */
  thawedUntil?: Maybe<Scalars['DateTime']['output']>;
  /** The tier this store should be in */
  tier: StorageTier;
};

/** Temporary S3 credentials for uploading a big file. */
export type BigFileUploadGrant = {
  __typename?: 'BigFileUploadGrant';
  accessKey: Scalars['String']['output'];
  bucket: Scalars['String']['output'];
  checksumAlgorithm: Scalars['String']['output'];
  expiresIn: Scalars['Int']['output'];
  key: Scalars['String']['output'];
  maxBytes: Scalars['ByteCount']['output'];
  originalFileName?: Maybe<Scalars['String']['output']>;
  partSize: Scalars['ByteCount']['output'];
  path: Scalars['String']['output'];
  region: Scalars['String']['output'];
  secretKey: Scalars['String']['output'];
  sessionToken: Scalars['String']['output'];
  status: Scalars['String']['output'];
  store: Scalars['String']['output'];
  uploadContentType?: Maybe<Scalars['String']['output']>;
  uploadFileName: Scalars['String']['output'];
};

/** Put messages into categories of their mailbox and take them out (every copy of each message). */
export type CategorizeMessagesInput = {
  /** Categories to put the messages into. */
  add?: Array<Scalars['ID']['input']>;
  messages: Array<Scalars['ID']['input']>;
  /** Categories to take the messages out of. */
  remove?: Array<Scalars['ID']['input']>;
};

/** A category of a mailbox, shared by everyone who sees the mailbox: LOCAL, or kept on the server as an IMAP keyword (KEYWORD). */
export type Category = {
  __typename?: 'Category';
  /** The mailbox. */
  account: MailAccount;
  /** A display color (e.g. #4f86f7). */
  color: Scalars['String']['output'];
  /** When the category was created. */
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** The IMAP keyword a KEYWORD category is kept as. */
  keyword: Scalars['String']['output'];
  /** Messages in the category (every copy counts). */
  messageCount: Scalars['Int']['output'];
  /** The category's name. */
  name: Scalars['String']['output'];
  /** Where the category lives. */
  sync: CategorySync;
};

/**
 * A category of a mailbox, shared by everyone who sees the mailbox.
 *
 * A KEYWORD category *is* its keyword: a message is in it when the keyword is among its flags,
 * so the membership reaches other mail clients and survives moves made there. A LOCAL
 * category's members are its assignments, kept under the message key.
 */
export type CategoryFilter = {
  AND?: InputMaybe<CategoryFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<CategoryFilter>;
  OR?: InputMaybe<CategoryFilter>;
  account?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sync?: InputMaybe<CategorySync>;
};

/** Where a category lives. LOCAL: Only here; the server never sees it; KEYWORD: As an IMAP keyword on the server, so other mail clients see it. */
export enum CategorySync {
  Keyword = 'KEYWORD',
  Local = 'LOCAL'
}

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

/** Finish (REDIRECT) or advance (POLL) a started login. */
export type CompleteAuthInput = {
  /** REDIRECT: the `code` query parameter of the redirect. POLL: omitted. */
  code?: InputMaybe<Scalars['String']['input']>;
  /** REDIRECT: the provider's `error` / `error_description`, when it refused. */
  error?: InputMaybe<Scalars['String']['input']>;
  errorDescription?: InputMaybe<Scalars['String']['input']>;
  state: Scalars['String']['input'];
};

/** A new category of a mailbox. */
export type CreateCategoryInput = {
  account: Scalars['ID']['input'];
  color?: Scalars['String']['input'];
  /** The IMAP keyword (e.g. $Invoices); derived from the name when not given. A KEYWORD category starts out holding the messages that already carry it. */
  keyword?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  /** LOCAL keeps it here; KEYWORD keeps it on the server as `keyword`, so other mail clients see it. */
  sync?: CategorySync;
};

/** A mailbox to link with a username and (app) password, through one of the organization's IMAP providers. A provider with fixed servers takes only the login; otherwise servers default to the preset of the address's provider when there is one (`mailPresets`). */
export type CreateMailAccountInput = {
  /** The sender name of sent mail. */
  displayName?: InputMaybe<Scalars['String']['input']>;
  emailAddress: Scalars['String']['input'];
  /** The IMAP or POP3 server; the preset's by default. Not with a provider that fixes the servers. */
  incoming?: InputMaybe<ServerInput>;
  /** A display name for the mailbox; the address by default. */
  name?: InputMaybe<Scalars['String']['input']>;
  /** The (app) password. Stored encrypted, never returned. */
  password: Scalars['String']['input'];
  /** POP3: keep downloaded mail on the server. */
  popLeaveOnServer?: Scalars['Boolean']['input'];
  /** How incoming mail is read: the provider's when it fixes the servers, else IMAP by default. */
  protocol?: InputMaybe<Protocol>;
  /** The IMAP provider to link through (see `mailProviders`). */
  provider: Scalars['ID']['input'];
  /** Append sent mail to the Sent folder; the provider's choice with fixed servers, else the preset's (off for Gmail/Microsoft). */
  saveSentCopy?: InputMaybe<Scalars['Boolean']['input']>;
  /** The SMTP server; the preset's by default. Without one the mailbox cannot send. Not with a provider that fixes the servers. */
  smtp?: InputMaybe<ServerInput>;
  /** The separate SMTP password. */
  smtpPassword?: InputMaybe<Scalars['String']['input']>;
  /** A separate SMTP login, if the server wants one. */
  smtpUsername?: InputMaybe<Scalars['String']['input']>;
  /** The login; the address by default. */
  username?: InputMaybe<Scalars['String']['input']>;
  visibility?: Visibility;
};

/** A new Gmail or Microsoft provider: one OAuth client (a Google Cloud OAuth client, an Entra app registration). */
export type CreateOAuthProviderInput = {
  /** What to switch on; everything the kind can do by default (see `providerKinds`). */
  capabilities?: InputMaybe<Array<ProviderCapability>>;
  /** The OAuth client id. */
  clientId: Scalars['String']['input'];
  /** The client secret (a public client with PKCE has none). Stored encrypted and never returned. */
  clientSecret?: InputMaybe<Scalars['String']['input']>;
  /** GMAIL or MICROSOFT. */
  kind: Provider;
  /** What to call it, unique in the organization. */
  name: Scalars['String']['input'];
  /** The redirect URLs registered for the client, the default first. */
  redirectUrls: Array<Scalars['String']['input']>;
  /** Microsoft: the Entra tenant (id or domain); `common` (any account) by default. */
  tenant?: InputMaybe<Scalars['String']['input']>;
};

/** A new IMAP provider. With `incoming` (and `protocol`) its servers are fixed and members only give their login; without, each member names the servers (`mailPresets` fills in well-known ones). */
export type CreateServerProviderInput = {
  /** What to switch on; everything the kind can do by default (see `providerKinds`). */
  capabilities?: InputMaybe<Array<ProviderCapability>>;
  /** The fixed IMAP or POP3 server; omitted: members name their own. */
  incoming?: InputMaybe<ServerInput>;
  /** What to call it, unique in the organization. */
  name: Scalars['String']['input'];
  /** With fixed servers: how incoming mail is read. */
  protocol?: InputMaybe<Protocol>;
  /** Whether its mailboxes append sent mail to Sent (off when the server files it itself). */
  saveSentCopy?: Scalars['Boolean']['input'];
  /** The fixed SMTP server (only with `incoming`); omitted with fixed servers: its mailboxes cannot send. */
  smtp?: InputMaybe<ServerInput>;
};

/** A new task, optionally with its conversations. */
export type CreateTaskInput = {
  dueAt?: InputMaybe<Scalars['DateTime']['input']>;
  /** An app's own key; must be unique among the caller's tasks. */
  externalKey?: InputMaybe<Scalars['String']['input']>;
  /** How those conversations are linked. */
  link?: InputMaybe<ThreadLinkInput>;
  list?: InputMaybe<Scalars['ID']['input']>;
  notes?: Scalars['String']['input'];
  pinned?: Scalars['Boolean']['input'];
  /** Where it sorts; after the last task by default. */
  position?: InputMaybe<Scalars['Float']['input']>;
  /** Conversations to put into the task. */
  threads?: Array<Scalars['ID']['input']>;
  title: Scalars['String']['input'];
};

/** A new task list. */
export type CreateTaskListInput = {
  color?: Scalars['String']['input'];
  name: Scalars['String']['input'];
  /** Where it sorts; after the last list by default. */
  position?: InputMaybe<Scalars['Float']['input']>;
};

/** Delete messages: into Trash, or for good. */
export type DeleteMessagesInput = {
  messages: Array<Scalars['ID']['input']>;
  /** Expunge instead of moving to Trash (messages already in Trash are always expunged). */
  permanent?: Scalars['Boolean']['input'];
};

/** What a delete did. */
export type DeleteResult = {
  __typename?: 'DeleteResult';
  /** Messages deleted or moved to Trash (here at once; on the server after the undo window). */
  deleted: Scalars['Int']['output'];
};

/** One constraint on an object's descriptors, in the shape a rekuest port states its `requires` in -- so a picker hands a port's constraints on unchanged. `key` is one of the keys the structure declares (e.g. `@kuvert/has_attachments`); a key it does not declare is refused. */
export type DescriptorConstraintInput = {
  /** The descriptor key, e.g. `@kuvert/has_attachments` */
  key: Scalars['String']['input'];
  /** How the object's value is compared with `value`. MATCHES is equality, as EQUALS is */
  operator: DescriptorOperator;
  /** The value compared against: a number for GTE and LTE, a list for IN and NOT_IN, true or false for EXISTS, the member looked for with CONTAINS */
  value?: InputMaybe<Scalars['JSON']['input']>;
};

/** How a descriptor constraint compares the object's value with the stated one. The operators a rekuest port's `requires` and `provides` are written in, with the same meaning. */
export enum DescriptorOperator {
  Contains = 'CONTAINS',
  Equals = 'EQUALS',
  Exists = 'EXISTS',
  Gte = 'GTE',
  In = 'IN',
  Lte = 'LTE',
  Matches = 'MATCHES',
  NotEquals = 'NOT_EQUALS',
  NotIn = 'NOT_IN'
}

export type FinishBigFileUploadInput = {
  storeId: Scalars['String']['input'];
  valid?: Scalars['Boolean']['input'];
};

/** What a folder is for (IMAP SPECIAL-USE, else guessed from its name). INBOX: Incoming mail; SENT: Sent mail; DRAFTS: Drafts; TRASH: Deleted mail; ARCHIVE: Archived mail; JUNK: Spam; ALL: Every message (Gmail's All Mail); FLAGGED: A virtual folder of flagged mail; OTHER: A user folder. */
export enum FolderRole {
  All = 'ALL',
  Archive = 'ARCHIVE',
  Drafts = 'DRAFTS',
  Flagged = 'FLAGGED',
  Inbox = 'INBOX',
  Junk = 'JUNK',
  Other = 'OTHER',
  Sent = 'SENT',
  Trash = 'TRASH'
}

/** Put conversations into a task. A conversation already in it keeps its place; its link details are updated. */
export type LinkThreadsInput = {
  link?: InputMaybe<ThreadLinkInput>;
  task: Scalars['ID']['input'];
  threads: Array<Scalars['ID']['input']>;
};

/** A linked mailbox. Private to the member who linked it unless shared (`visibility`). */
export type MailAccount = {
  __typename?: 'MailAccount';
  /** How the service logs in. */
  authMethod: AuthMethod;
  /** Every synced folder has reached the backfill window. */
  backfillDone: Scalars['Boolean']['output'];
  /** Whether the mailbox can send: it has an SMTP server, and its provider is enabled with SEND switched on. */
  canSend: Scalars['Boolean']['output'];
  /** What the incoming server announced (IMAP CAPABILITY, POP3 CAPA). */
  capabilities: Array<Scalars['String']['output']>;
  /** The mailbox's categories. */
  categories: Array<Category>;
  /** When the mailbox was linked. */
  createdAt: Scalars['DateTime']['output'];
  /** The member who linked the mailbox; only they change its credentials or sharing. */
  creator?: Maybe<User>;
  /** The sender name of sent mail. */
  displayName: Scalars['String']['output'];
  /** The mailbox's address; the From of sent mail. */
  emailAddress: Scalars['String']['output'];
  /** Changes made here that did not reach the server (see `mailChanges`). */
  failedChanges: Scalars['Int']['output'];
  /** The mailbox's folders (a POP3 mailbox has one, its INBOX). */
  folders: Array<MailFolder>;
  id: Scalars['ID']['output'];
  /** The IMAP or POP3 server. */
  incomingHost: Scalars['String']['output'];
  /** The IMAP or POP3 port. */
  incomingPort: Scalars['Int']['output'];
  /** Transport security of the incoming connection. */
  incomingSecurity: Security;
  /** Whether the caller linked the mailbox (and so may change its credentials, sharing, or delete it). */
  isOwner: Scalars['Boolean']['output'];
  /** Why the last sync or connection failed, if it did. */
  lastError?: Maybe<Scalars['String']['output']>;
  /** The machine-readable kind of `last_error`. */
  lastErrorCode?: Maybe<MailErrorCode>;
  /** When the last successful sync finished. */
  lastSyncedAt?: Maybe<Scalars['DateTime']['output']>;
  /** The organization's provider the mailbox was linked through (null: none any more; an admin has to set one up). */
  mailProvider?: Maybe<MailProvider>;
  /** A display name for the mailbox (e.g. 'Work'). */
  name: Scalars['String']['output'];
  /** The organization this mailbox belongs to. */
  organization: Organization;
  /** The re-link of this mailbox still to be finished, when you started it and it is PENDING: continue it with `resumeAuth(state)`. Null otherwise. */
  pendingAuth?: Maybe<AuthSession>;
  /** Changes made here that have not reached the server yet. */
  pendingChanges: Scalars['Int']['output'];
  /** POP3: keep downloaded mail on the server. Off deletes it there once stored. */
  popLeaveOnServer: Scalars['Boolean']['output'];
  /** How incoming mail is read. */
  protocol: Protocol;
  /** Who hosts the mailbox. */
  provider: Provider;
  /** Deletes are pushed to the server (else only hidden here). */
  pushDeletes: Scalars['Boolean']['output'];
  /** Flagging is pushed to the server (else kept here). */
  pushFlagged: Scalars['Boolean']['output'];
  /** Keywords (KEYWORD categories) are pushed to the server (else kept here). */
  pushKeywords: Scalars['Boolean']['output'];
  /** Moves are pushed to the server (else refused). */
  pushMoves: Scalars['Boolean']['output'];
  /** Read/unread is pushed to the server (else kept here). */
  pushSeen: Scalars['Boolean']['output'];
  /** Set while the mailbox is retired (read-only, never synced); null while in use. */
  retirement?: Maybe<Retirement>;
  /** Append sent mail to the Sent folder (off for Gmail and Microsoft, which keep a copy themselves). */
  saveSentCopy: Scalars['Boolean']['output'];
  /** Whether folders, moves and flags live on the server (IMAP). On POP3 flags are local and moves are refused. */
  serverSideFolders: Scalars['Boolean']['output'];
  /** Members who see the mailbox when it is SHARED. */
  sharedWith: Array<User>;
  /** The SMTP server; without one the mailbox cannot send. */
  smtpHost?: Maybe<Scalars['String']['output']>;
  /** The SMTP port. */
  smtpPort?: Maybe<Scalars['Int']['output']>;
  /** Transport security of the SMTP connection. */
  smtpSecurity: Security;
  /** Where the mailbox is in its lifecycle. */
  status: MailAccountStatus;
  /** Whether a sync holds the mailbox right now. */
  syncing: Scalars['Boolean']['output'];
  /** Unread messages over the synced folders, as they are here. */
  unreadCount: Scalars['Int']['output'];
  /** The login name (usually the address). */
  username: Scalars['String']['output'];
  /** Who in the organization sees the mailbox and its mail. */
  visibility: Visibility;
};


/** A linked mailbox. Private to the member who linked it unless shared (`visibility`). */
export type MailAccountCategoriesArgs = {
  filters?: InputMaybe<CategoryFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


/** A linked mailbox. Private to the member who linked it unless shared (`visibility`). */
export type MailAccountFoldersArgs = {
  filters?: InputMaybe<MailFolderFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/**
 * One linked mailbox: where it lives, how to log in, and how far it is synced.
 *
 * A mailbox no longer used is retired (archived): read-only, out of lists, never synced or
 * pushed, its stored mail kept, until it is reinstated.
 *
 * ``secret`` holds the password (PASSWORD) or the refresh token (XOAUTH2), and
 * ``access_token`` the current OAuth access token -- both Fernet-encrypted
 * (:mod:`mail.crypto`), never exposed and never written to history rows.
 */
export type MailAccountFilter = {
  AND?: InputMaybe<MailAccountFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MailAccountFilter>;
  OR?: InputMaybe<MailAccountFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  mine?: InputMaybe<Scalars['Boolean']['input']>;
  provider?: InputMaybe<Scalars['ID']['input']>;
  retired?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  status?: InputMaybe<MailAccountStatus>;
};

/** Lifecycle of a linked mailbox. ACTIVE: Linked; syncs and sends; NEEDS_REAUTH: The credentials stopped working; update the password or link again; DISABLED: Paused by a user; neither synced nor used to send. */
export enum MailAccountStatus {
  Active = 'ACTIVE',
  Disabled = 'DISABLED',
  NeedsReauth = 'NEEDS_REAUTH'
}

/** A change made here that has not reached the server yet (a pushed one is gone). */
export type MailChange = {
  __typename?: 'MailChange';
  /** The mailbox. */
  account: MailAccount;
  /** FLAGS: flags and keywords to add. */
  add: Array<Scalars['String']['output']>;
  /** Failed attempts so far. */
  attempts: Scalars['Int']['output'];
  /** When the change was made. */
  createdAt: Scalars['DateTime']['output'];
  /** The member who made the change. */
  createdBy?: Maybe<User>;
  /** Why the last attempt failed. */
  error?: Maybe<Scalars['String']['output']>;
  /** The machine-readable kind of `error`. */
  errorCode?: Maybe<MailErrorCode>;
  id: Scalars['ID']['output'];
  /** What the change does. */
  kind: MailChangeKind;
  /** The message (also one deleted here, while its delete is on its way). */
  message?: Maybe<Message>;
  /** MOVE/EXPUNGE: the folder the server has the message in. */
  originFolder?: Maybe<MailFolder>;
  /** Not pushed before then (the undo window, or the wait after a failure). */
  pushAfter: Scalars['DateTime']['output'];
  /** FLAGS: flags and keywords to remove. */
  remove: Array<Scalars['String']['output']>;
  /** Where the change is. */
  state: MailChangeState;
  /** MOVE: the folder it goes to. */
  targetFolder?: Maybe<MailFolder>;
  /** Whether `undoMailChanges` can still take it back (in its undo window, or FAILED). */
  undoable: Scalars['Boolean']['output'];
};

/**
 * A change made here that still has to reach the server (see :mod:`mail.push`).
 *
 * ``origin_*`` is where a MOVE or EXPUNGE finds the message on the server: the row itself has
 * already left (moved rows wait with a null UID, deleted ones carry ``deleted_at``). A FLAGS
 * change finds it through its row, and through ``message_key`` once sync replaced the row.
 */
export type MailChangeFilter = {
  AND?: InputMaybe<MailChangeFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MailChangeFilter>;
  OR?: InputMaybe<MailChangeFilter>;
  account?: InputMaybe<Scalars['ID']['input']>;
  accounts?: InputMaybe<Array<Scalars['ID']['input']>>;
  kind?: InputMaybe<MailChangeKind>;
  message?: InputMaybe<Scalars['ID']['input']>;
  state?: InputMaybe<MailChangeState>;
};

/** What a queued change does on the server. FLAGS: Add and remove flags and keywords (STORE); MOVE: Move the message to another folder; EXPUNGE: Delete the message for good; POP_DELE: Delete the message on a POP3 server. */
export enum MailChangeKind {
  Expunge = 'EXPUNGE',
  Flags = 'FLAGS',
  Move = 'MOVE',
  PopDele = 'POP_DELE'
}

/** Where a queued change is (a pushed one is gone). PENDING: Waiting to be pushed (from `pushAfter` on); FAILED: The server refused it or it ran out of attempts; the local state stays. */
export enum MailChangeState {
  Failed = 'FAILED',
  Pending = 'PENDING'
}

/** Where a mailbox's queue of changes stands, after something queued, pushed, failed, retried or undid changes. */
export type MailChangesEvent = {
  __typename?: 'MailChangesEvent';
  accountId: Scalars['ID']['output'];
  /** Changes that did not reach the server. */
  failed: Scalars['Int']['output'];
  /** Changes still waiting. */
  pending: Scalars['Int']['output'];
  /** Changes that reached the server in the pass that caused this event. */
  pushed: Scalars['Int']['output'];
};

/** What went wrong, for a client to offer a fix. Also stored as ``last_error_code``. NOT_CONFIGURED: The organization or the service is not set up for this (no usable provider, the datalayer); AUTH_FAILED: The server refused the username or password; CONSENT_EXPIRED: The OAuth grant was revoked or ran out; link the mailbox again; CONNECTION_FAILED: The server could not be reached, or the connection broke; TLS_FAILED: The TLS handshake failed (certificate or protocol); TLS_REQUIRED: The mailbox asks for a connection without TLS, which is not allowed; HOST_NOT_ALLOWED: The host resolves to a private or internal address; SYNC_IN_PROGRESS: Another sync holds this mailbox right now; RATE_LIMITED: Synced too recently; try again later; SERVER_ERROR: The server answered a command with an error; SEND_REJECTED: The SMTP server refused the message or a recipient; UNSUPPORTED_BY_PROTOCOL: POP3 cannot do this (folders, flags on the server); MAILBOX_INACTIVE: The mailbox is disabled or needs new credentials; INVALID_STATE: The link state is unknown, used or belongs to someone else; CODE_EXPIRED: The link was not completed in time; PROVIDER_ERROR: The OAuth provider answered with an error; UNSUPPORTED_BY_POLICY: The mailbox is set not to change this on the server (its push settings); KEYWORDS_NOT_PERMITTED: The folder does not keep keywords (no \\* in PERMANENTFLAGS), the category stays local; MESSAGE_GONE: The message is no longer where the change expected it on the server; UNSAFE_EXPUNGE: Without UIDPLUS an expunge would also remove other deleted messages of the folder. */
export enum MailErrorCode {
  AuthFailed = 'AUTH_FAILED',
  CodeExpired = 'CODE_EXPIRED',
  ConnectionFailed = 'CONNECTION_FAILED',
  ConsentExpired = 'CONSENT_EXPIRED',
  HostNotAllowed = 'HOST_NOT_ALLOWED',
  InvalidState = 'INVALID_STATE',
  KeywordsNotPermitted = 'KEYWORDS_NOT_PERMITTED',
  MailboxInactive = 'MAILBOX_INACTIVE',
  MessageGone = 'MESSAGE_GONE',
  NotConfigured = 'NOT_CONFIGURED',
  ProviderError = 'PROVIDER_ERROR',
  RateLimited = 'RATE_LIMITED',
  SendRejected = 'SEND_REJECTED',
  ServerError = 'SERVER_ERROR',
  SyncInProgress = 'SYNC_IN_PROGRESS',
  TlsFailed = 'TLS_FAILED',
  TlsRequired = 'TLS_REQUIRED',
  UnsafeExpunge = 'UNSAFE_EXPUNGE',
  UnsupportedByPolicy = 'UNSUPPORTED_BY_POLICY',
  UnsupportedByProtocol = 'UNSUPPORTED_BY_PROTOCOL'
}

/** A folder of a mailbox. */
export type MailFolder = {
  __typename?: 'MailFolder';
  /** The mailbox this folder is in. */
  account: MailAccount;
  /** The backfill reached the window (or the first message). */
  backfillDone: Scalars['Boolean']['output'];
  /** The server's hierarchy delimiter. */
  delimiter?: Maybe<Scalars['String']['output']>;
  /** False once the server stopped listing the folder. */
  existsOnServer: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** The folder keeps any keyword on the server (else KEYWORD categories stay local here). */
  keywordsAllowed: Scalars['Boolean']['output'];
  /** When the folder was last synced. */
  lastSyncedAt?: Maybe<Scalars['DateTime']['output']>;
  /** The folder's messages. */
  messages: Array<Message>;
  /** The last segment of the path. */
  name: Scalars['String']['output'];
  /** The folder's full name on the server, decoded (e.g. 'INBOX/Receipts'). */
  path: Scalars['String']['output'];
  /** What the folder is for. */
  role: FolderRole;
  /** Whether the folder can hold messages (\Noselect folders only hold folders). */
  selectable: Scalars['Boolean']['output'];
  /** Unread messages in the folder, as the server counted them at the last sync. */
  serverUnreadCount: Scalars['Int']['output'];
  /** Whether syncs read this folder. */
  syncEnabled: Scalars['Boolean']['output'];
  /** Messages in the folder, as the server counts them. */
  totalCount: Scalars['Int']['output'];
  /** Unread messages in the folder, as they are here (local changes included). */
  unreadCount: Scalars['Int']['output'];
};


/** A folder of a mailbox. */
export type MailFolderMessagesArgs = {
  filters?: InputMaybe<MessageFilter>;
  ordering?: Array<MessageOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A folder (IMAP mailbox) of a linked mailbox; a POP3 mailbox has exactly one, its INBOX. */
export type MailFolderFilter = {
  AND?: InputMaybe<MailFolderFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MailFolderFilter>;
  OR?: InputMaybe<MailFolderFilter>;
  account?: InputMaybe<Scalars['ID']['input']>;
  existsOnServer?: InputMaybe<Scalars['Boolean']['input']>;
  role?: InputMaybe<FolderRole>;
  search?: InputMaybe<Scalars['String']['input']>;
  selectable?: InputMaybe<Scalars['Boolean']['input']>;
  syncEnabled?: InputMaybe<Scalars['Boolean']['input']>;
};

/** Server settings of a well-known mail provider, to fill in a new mailbox. */
export type MailPreset = {
  __typename?: 'MailPreset';
  domains: Array<Scalars['String']['output']>;
  imap?: Maybe<ServerSettings>;
  key: Scalars['String']['output'];
  name: Scalars['String']['output'];
  note: Scalars['String']['output'];
  /** The provider is linked through OAuth (`startOAuthLink`). */
  oauth: Scalars['Boolean']['output'];
  /** The organization has an enabled provider for it (`mailProviders`). */
  oauthConfigured: Scalars['Boolean']['output'];
  pop3?: Maybe<ServerSettings>;
  provider: Provider;
  saveSentCopy: Scalars['Boolean']['output'];
  smtp?: Maybe<ServerSettings>;
};

/** A provider the organization's admins set up (an IMAP server, a Gmail or Microsoft OAuth client). Every mailbox is linked through one; credentials are never returned. */
export type MailProvider = {
  __typename?: 'MailProvider';
  /** The capabilities switched on for this provider. */
  capabilities: Array<ProviderCapability>;
  /** When the provider was set up. */
  createdAt: Scalars['DateTime']['output'];
  /** The admin who set it up. */
  creator?: Maybe<User>;
  /** This object's descriptors, a flat mapping of key to value: the facts about it that an action's port can `require` and a trigger can test (e.g. `@kuvert/message_count`). The keys are the ones kuvert declares for this structure, and the values are the ones a signal about the object carries. Empty for a structure that declares none */
  descriptors: Scalars['JSON']['output'];
  /** A disabled provider links no mailbox, and its mailboxes neither sync, push nor send. */
  enabled: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** Which kind of provider this is. */
  kind: Provider;
  /** What its kind is and can do. */
  kindInfo: ProviderKind;
  /** How many mailboxes of the organization are linked through it (all of them, whoever sees them). */
  mailboxCount: Scalars['Int']['output'];
  /** What the organization calls it. */
  name: Scalars['String']['output'];
  /** Its OAuth client when it is a Gmail or Microsoft provider, else null. */
  oauth?: Maybe<OAuthClientSettings>;
  /** The organization this provider belongs to. */
  organization: Organization;
  /** Its servers when it is an IMAP provider, else null. */
  server?: Maybe<MailServerSettings>;
  /** When it was last changed. */
  updatedAt: Scalars['DateTime']['output'];
};

/**
 * A provider an organization's admin set up: one kind, its settings and credentials, and what is switched on.
 *
 * Every mailbox is linked through one. A Gmail or Microsoft provider is one OAuth client (its
 * id and redirect URLs in ``settings``, its secret Fernet-encrypted in ``secret``); an IMAP
 * provider is a mail server (fixed in ``settings``), or any server its members name. What a
 * kind's ``settings`` hold is :mod:`mail.providers`'s to validate; a kind needing other
 * settings needs no migration.
 */
export type MailProviderFilter = {
  AND?: InputMaybe<MailProviderFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MailProviderFilter>;
  OR?: InputMaybe<MailProviderFilter>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  kind?: InputMaybe<Provider>;
  requires?: InputMaybe<Array<DescriptorConstraintInput>>;
};

/** The servers of an IMAP provider: fixed by the admin, or left to each member (`fixed` false). */
export type MailServerSettings = {
  __typename?: 'MailServerSettings';
  /** True: its mailboxes use these servers, members only give their login. False: members name the servers. */
  fixed: Scalars['Boolean']['output'];
  /** With fixed servers: the IMAP or POP3 server. */
  incoming?: Maybe<ServerSettings>;
  /** With fixed servers: how incoming mail is read. */
  protocol?: Maybe<Protocol>;
  /** Whether its mailboxes append sent mail to Sent. */
  saveSentCopy: Scalars['Boolean']['output'];
  /** With fixed servers: the SMTP server (null: its mailboxes cannot send). */
  smtp?: Maybe<ServerSettings>;
};

/** A mailbox finished syncing. */
export type MailboxSyncEvent = {
  __typename?: 'MailboxSyncEvent';
  accountId: Scalars['ID']['output'];
  created: Scalars['Int']['output'];
  deleted: Scalars['Int']['output'];
  /** The folders whose messages changed, so a client refetches only those lists. */
  folders: Array<Scalars['ID']['output']>;
  more: Scalars['Boolean']['output'];
  updated: Scalars['Int']['output'];
};

/** Mark messages read or unread. */
export type MarkMessagesInput = {
  messages: Array<Scalars['ID']['input']>;
  read?: Scalars['Boolean']['input'];
};

/** A message in a folder. A copy in another folder is another message with the same `messageId`. */
export type Message = {
  __typename?: 'Message';
  /** The mailbox. */
  account: MailAccount;
  /** The spans of the text apps marked as something to act on. */
  anchors: Array<Anchor>;
  /** Attached files, inline images included (`inline`). */
  attachments: Array<Attachment>;
  /** Bcc addresses (only known on sent mail). */
  bcc: Array<Address>;
  /** The categories the message is in. */
  categories: Array<Category>;
  /** Cc addresses. */
  cc: Array<Address>;
  /** Changes made here that have not reached the server (pending or failed). */
  changes: Array<MailChange>;
  /** When the message was first stored. */
  createdAt: Scalars['DateTime']['output'];
  /** The Date header (else when the server received it). */
  date?: Maybe<Scalars['DateTime']['output']>;
  /** This object's descriptors, a flat mapping of key to value: the facts about it that an action's port can `require` and a trigger can test (e.g. `@kuvert/message_count`). The keys are the ones kuvert declares for this structure, and the values are the ones a signal about the object carries. Empty for a structure that declares none */
  descriptors: Scalars['JSON']['output'];
  /** The flags and keywords as they are here: the server's with local changes applied. */
  flags: Array<Scalars['String']['output']>;
  /** The folder the message is in. */
  folder: MailFolder;
  /** The message has attachments (not counting inline images). */
  hasAttachments: Scalars['Boolean']['output'];
  /** The HTML loads images from the internet. */
  hasRemoteImages: Scalars['Boolean']['output'];
  /** The HTML body, sanitized: no scripts, styles, event handlers or forms. Remote images are removed unless `allowRemote` (loading one tells the sender the mail was read); inline images keep their `cid:` references (see `attachments.contentId`). Null for a plain-text message. */
  html?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** The In-Reply-To header, without angle brackets. */
  inReplyTo?: Maybe<Scalars['String']['output']>;
  /** Whether the message was answered (\Answered). */
  isAnswered: Scalars['Boolean']['output'];
  /** Whether the message is flagged (\Flagged). */
  isFlagged: Scalars['Boolean']['output'];
  /** Whether the message is read (\Seen). */
  isRead: Scalars['Boolean']['output'];
  /** The Message-ID header, without angle brackets. */
  messageId?: Maybe<Scalars['String']['output']>;
  /** The raw RFC 5322 message in the datalayer; null without a datalayer. */
  raw?: Maybe<BigFileStore>;
  /** When the server received the message (IMAP INTERNALDATE). */
  receivedAt?: Maybe<Scalars['DateTime']['output']>;
  /** The References header, oldest first. */
  references: Array<Scalars['String']['output']>;
  /** Reply-To addresses. */
  replyTo: Array<Address>;
  /** The sender. */
  sender: Address;
  /** The From address, lower-cased. */
  senderAddress: Scalars['String']['output'];
  /** The From display name. */
  senderName: Scalars['String']['output'];
  /** The flags and keywords as the server last had them. */
  serverFlags: Array<Scalars['String']['output']>;
  /** The message size in bytes. */
  size: Scalars['Int']['output'];
  /** The start of the text, for list views. */
  snippet: Scalars['String']['output'];
  /** The decoded subject. */
  subject: Scalars['String']['output'];
  /** How the message here relates to the server. */
  syncState: SyncState;
  /** The plain-text body (converted from HTML when there is none). */
  textBody: Scalars['String']['output'];
  /** The conversation. */
  thread?: Maybe<Thread>;
  /** To addresses. */
  to: Array<Address>;
  /** The message was larger than the sync limit; only its headers are stored. */
  truncated: Scalars['Boolean']['output'];
  /** IMAP: the UID in the folder (a string: UIDs are 32-bit unsigned). */
  uid?: Maybe<Scalars['String']['output']>;
};


/** A message in a folder. A copy in another folder is another message with the same `messageId`. */
export type MessageHtmlArgs = {
  allowRemote?: Scalars['Boolean']['input'];
};

/** One message in one folder. A copy in another folder is another row with the same ``message_id``. */
export type MessageFilter = {
  AND?: InputMaybe<MessageFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<MessageFilter>;
  OR?: InputMaybe<MessageFilter>;
  account?: InputMaybe<Scalars['ID']['input']>;
  category?: InputMaybe<Scalars['ID']['input']>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  dateFrom?: InputMaybe<Scalars['DateTime']['input']>;
  dateTo?: InputMaybe<Scalars['DateTime']['input']>;
  flagged?: InputMaybe<Scalars['Boolean']['input']>;
  folder?: InputMaybe<Scalars['ID']['input']>;
  folderRole?: InputMaybe<FolderRole>;
  hasAttachments?: InputMaybe<Scalars['Boolean']['input']>;
  hasFlag?: InputMaybe<Scalars['String']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  recipient?: InputMaybe<Scalars['String']['input']>;
  requires?: InputMaybe<Array<DescriptorConstraintInput>>;
  /** Search by text: a case-insensitive substring of the subject, sender or text; or semantic similarity to them ("flight booking" finds the airline's confirmation). Substring matches rank first, then by similarity; an explicit `ordering` replaces that ranking. */
  search?: InputMaybe<Scalars['String']['input']>;
  sender?: InputMaybe<Scalars['String']['input']>;
  /** Order by similarity to the given message, nearest first (no cut-off; composes with other filters and pagination). Empty when the message is not visible or has no embedding yet. */
  similarTo?: InputMaybe<Scalars['ID']['input']>;
  syncState?: InputMaybe<SyncState>;
  thread?: InputMaybe<Scalars['ID']['input']>;
  threads?: InputMaybe<Array<Scalars['ID']['input']>>;
  unread?: InputMaybe<Scalars['Boolean']['input']>;
};

export type MessageOrder =
  { date: Ordering; receivedAt?: never; senderAddress?: never; size?: never; subject?: never; }
  |  { date?: never; receivedAt: Ordering; senderAddress?: never; size?: never; subject?: never; }
  |  { date?: never; receivedAt?: never; senderAddress: Ordering; size?: never; subject?: never; }
  |  { date?: never; receivedAt?: never; senderAddress?: never; size: Ordering; subject?: never; }
  |  { date?: never; receivedAt?: never; senderAddress?: never; size?: never; subject: Ordering; };

/** Move messages to another folder of their mailbox: one `folder`, or each message's own mailbox's folder of a `role` (Archive, Junk, ...). */
export type MoveMessagesInput = {
  folder?: InputMaybe<Scalars['ID']['input']>;
  messages: Array<Scalars['ID']['input']>;
  /** Instead of `folder`: the folder of this role in each message's mailbox (messages of several mailboxes move at once). */
  role?: InputMaybe<FolderRole>;
};

export type Mutation = {
  __typename?: 'Mutation';
  /** Put several conversations, messages or sent mails in a collaboration at once, each with what it needs to be read; all or none. */
  addManyToCollaboration: Collaboration;
  /** Put a conversation, a message or sent mail in a collaboration (lok's, by its key) for its guests to read: a conversation brings its messages as they are now, a message its attachments. Never a mailbox or a provider. The first thing put in makes kuvert's row of the collaboration. */
  addToCollaboration: Collaboration;
  /** Drop a login that will not be finished. Idempotent. */
  cancelAuth: AuthSession;
  /** Put messages into categories and take them out. */
  categorizeMessages: Array<Message>;
  /** REDIRECT: finish with the code. POLL: advance one step; call until not PENDING. */
  completeAuth: AuthSession;
  /** Create a category of a mailbox. */
  createCategory: Category;
  /** Link a mailbox with a username and (app) password through an IMAP provider; the login is tested first. */
  createMailAccount: MailAccount;
  /** Admins: set up a Gmail or Microsoft OAuth client as a provider. */
  createOAuthProvider: MailProvider;
  /** Admins: set up an IMAP provider, with fixed servers or open to any. */
  createServerProvider: MailProvider;
  /** Create a task, optionally with conversations. */
  createTask: Task;
  /** Create a task list. */
  createTaskList: TaskList;
  /** Remove an anchor. */
  deleteAnchor: Scalars['ID']['output'];
  /** Trash a category. */
  deleteCategory: Scalars['ID']['output'];
  /** Take everything kuvert holds in a collaboration (by its key) out of it: its guests read none of it here any more. lok's collaboration and its grants stay. */
  deleteCollaboration: Scalars['ID']['output'];
  /** Unlink a mailbox (owner only). Mail on the server is untouched. */
  deleteMailAccount: Scalars['ID']['output'];
  /** Delete messages (into Trash, or for good). */
  deleteMessages: DeleteResult;
  /** Admins: trash a provider no mailbox goes through. */
  deleteProvider: Scalars['ID']['output'];
  /** Trash a task. */
  deleteTask: Scalars['ID']['output'];
  /** Trash a task list; its tasks show on no list. */
  deleteTaskList: Scalars['ID']['output'];
  /** Finalize the caller's file upload after the client has written the object. */
  finishBigfileUpload: BigFileStore;
  /** Put conversations into a task. */
  linkThreads: Array<TaskThread>;
  /** Mark messages read or unread. */
  markMessagesRead: Array<Message>;
  /** Move messages to another folder of their mailbox. */
  moveMessages: Array<Message>;
  /** Admins: delete what was trashed for good (a KEYWORD category's keyword leaves the server if its trashing asked). */
  purgeTrash: Scalars['ID']['output'];
  /** Push the due changes of several mailboxes now: these, or every visible one with pending changes. */
  pushAllMailChanges: Array<PushResult>;
  /** Push a mailbox's due changes now. */
  pushMailChanges: PushResult;
  /** Reissue upload credentials for a bigfile upload still in flight, to the same key, so a write that outlives its credentials carries on. Only the uploader may, never for a finished store, and never past the upload's time limit */
  refreshBigfileUpload: BigFileUploadGrant;
  /** Bring a retired mailbox back into use (owner only). */
  reinstateMailAccount: MailAccount;
  /** Take mail out of a collaboration, with what it brought that nothing else there needs. */
  removeFromCollaboration: Collaboration;
  /** Request temporary S3 credentials to upload one file (an attachment to send). */
  requestBigfileUpload: BigFileUploadGrant;
  /** Bring back what was trashed together; who may delete it may restore it. */
  restoreTrash: Scalars['ID']['output'];
  /** The same login again (a fresh openUrl if the old one cannot be reused). */
  resumeAuth: AuthSession;
  /** Retire a mailbox no longer used (owner only): read-only, out of lists, never synced. Not the mail Archive folder. */
  retireMailAccount: MailAccount;
  /** Queue failed changes again: these, or every failed change of a mailbox. */
  retryMailChanges: Array<MailChange>;
  /** Drop local-only and queued flag changes of messages: back to what the server has. */
  revertMessagesToServer: Array<Message>;
  /** Send a message through a mailbox's SMTP server. */
  sendMessage: OutgoingMessage;
  /** Put anchors on a message, replacing the ones the calling app put there before. Each quotes the message's text. */
  setAnchors: Array<Anchor>;
  /** Add and remove flags of messages. */
  setMessageFlags: Array<Message>;
  /** Mark tasks OPEN, DONE or DISMISSED. */
  setTaskStatus: Array<Task>;
  /** Set who sees a mailbox (owner only). */
  shareMailAccount: MailAccount;
  /** Put the mail a workflow (its root task) sent, through mailboxes the caller sees, in a collaboration, as it is now. Messages and conversations come from the mail server and record no workflow: they are reported unknown. `dryRun` only says what would be put in. */
  shareWorkflow: WorkflowShare;
  /** Snooze tasks until a time (null wakes them). */
  snoozeTasks: Array<Task>;
  /** Start linking (or re-linking) a mailbox through a Gmail or Microsoft provider. */
  startOAuthLink: AuthSession;
  /** Sync a mailbox now. */
  syncMailAccount: SyncResult;
  /** Log in to a mailbox's servers now. */
  testMailAccount: MailAccount;
  /** Take back changes that have not reached the server. */
  undoMailChanges: Array<Message>;
  /** Take conversations out of a task. */
  unlinkThreads: Task;
  /** Change a category. */
  updateCategory: Category;
  /** Change a mailbox (owner only); new servers or credentials are tested first. */
  updateMailAccount: MailAccount;
  /** Turn syncing a folder on or off. */
  updateMailFolder: MailFolder;
  /** Admins: change a Gmail or Microsoft provider; an empty secret keeps the stored one. */
  updateOAuthProvider: MailProvider;
  /** Admins: rename, enable or disable any provider, or change its capabilities. */
  updateProvider: MailProvider;
  /** Admins: change an IMAP provider; its mailboxes follow new fixed servers. */
  updateServerProvider: MailProvider;
  /** Change a task. */
  updateTask: Task;
  /** Rename, recolor or move a task list. */
  updateTaskList: TaskList;
  /** Create or update the caller's task with this externalKey, and add conversations to it. */
  upsertTask: Task;
};


export type MutationAddManyToCollaborationArgs = {
  input: AddManyToCollaborationInput;
};


export type MutationAddToCollaborationArgs = {
  input: CollaborationObjectInput;
};


export type MutationCancelAuthArgs = {
  state: Scalars['String']['input'];
};


export type MutationCategorizeMessagesArgs = {
  input: CategorizeMessagesInput;
};


export type MutationCompleteAuthArgs = {
  input: CompleteAuthInput;
};


export type MutationCreateCategoryArgs = {
  input: CreateCategoryInput;
};


export type MutationCreateMailAccountArgs = {
  input: CreateMailAccountInput;
};


export type MutationCreateOAuthProviderArgs = {
  input: CreateOAuthProviderInput;
};


export type MutationCreateServerProviderArgs = {
  input: CreateServerProviderInput;
};


export type MutationCreateTaskArgs = {
  input: CreateTaskInput;
};


export type MutationCreateTaskListArgs = {
  input: CreateTaskListInput;
};


export type MutationDeleteAnchorArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteCategoryArgs = {
  id: Scalars['ID']['input'];
  removeKeywords?: Scalars['Boolean']['input'];
};


export type MutationDeleteCollaborationArgs = {
  key: Scalars['ID']['input'];
};


export type MutationDeleteMailAccountArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteMessagesArgs = {
  input: DeleteMessagesInput;
};


export type MutationDeleteProviderArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteTaskArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteTaskListArgs = {
  id: Scalars['ID']['input'];
};


export type MutationFinishBigfileUploadArgs = {
  input: FinishBigFileUploadInput;
};


export type MutationLinkThreadsArgs = {
  input: LinkThreadsInput;
};


export type MutationMarkMessagesReadArgs = {
  input: MarkMessagesInput;
};


export type MutationMoveMessagesArgs = {
  input: MoveMessagesInput;
};


export type MutationPurgeTrashArgs = {
  id: Scalars['ID']['input'];
};


export type MutationPushAllMailChangesArgs = {
  accounts?: InputMaybe<Array<Scalars['ID']['input']>>;
};


export type MutationPushMailChangesArgs = {
  account: Scalars['ID']['input'];
};


export type MutationRefreshBigfileUploadArgs = {
  input: RefreshUploadInput;
};


export type MutationReinstateMailAccountArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRemoveFromCollaborationArgs = {
  input: CollaborationObjectInput;
};


export type MutationRequestBigfileUploadArgs = {
  input: RequestBigFileUploadInput;
};


export type MutationRestoreTrashArgs = {
  id: Scalars['ID']['input'];
};


export type MutationResumeAuthArgs = {
  state: Scalars['String']['input'];
};


export type MutationRetireMailAccountArgs = {
  id: Scalars['ID']['input'];
  reason?: Scalars['String']['input'];
};


export type MutationRetryMailChangesArgs = {
  account?: InputMaybe<Scalars['ID']['input']>;
  changes?: InputMaybe<Array<Scalars['ID']['input']>>;
};


export type MutationRevertMessagesToServerArgs = {
  messages: Array<Scalars['ID']['input']>;
};


export type MutationSendMessageArgs = {
  input: SendMessageInput;
};


export type MutationSetAnchorsArgs = {
  input: SetAnchorsInput;
};


export type MutationSetMessageFlagsArgs = {
  input: SetMessageFlagsInput;
};


export type MutationSetTaskStatusArgs = {
  input: SetTaskStatusInput;
};


export type MutationShareMailAccountArgs = {
  input: ShareMailAccountInput;
};


export type MutationShareWorkflowArgs = {
  input: ShareWorkflowInput;
};


export type MutationSnoozeTasksArgs = {
  input: SnoozeTasksInput;
};


export type MutationStartOAuthLinkArgs = {
  input: StartOAuthLinkInput;
};


export type MutationSyncMailAccountArgs = {
  folders?: InputMaybe<Array<Scalars['ID']['input']>>;
  id: Scalars['ID']['input'];
};


export type MutationTestMailAccountArgs = {
  id: Scalars['ID']['input'];
};


export type MutationUndoMailChangesArgs = {
  input: UndoMailChangesInput;
};


export type MutationUnlinkThreadsArgs = {
  input: UnlinkThreadsInput;
};


export type MutationUpdateCategoryArgs = {
  input: UpdateCategoryInput;
};


export type MutationUpdateMailAccountArgs = {
  input: UpdateMailAccountInput;
};


export type MutationUpdateMailFolderArgs = {
  input: UpdateMailFolderInput;
};


export type MutationUpdateOAuthProviderArgs = {
  input: UpdateOAuthProviderInput;
};


export type MutationUpdateProviderArgs = {
  input: UpdateProviderInput;
};


export type MutationUpdateServerProviderArgs = {
  input: UpdateServerProviderInput;
};


export type MutationUpdateTaskArgs = {
  input: UpdateTaskInput;
};


export type MutationUpdateTaskListArgs = {
  input: UpdateTaskListInput;
};


export type MutationUpsertTaskArgs = {
  input: UpsertTaskInput;
};

/** The OAuth client of a Gmail or Microsoft provider. Its secret is never returned. */
export type OAuthClientSettings = {
  __typename?: 'OAuthClientSettings';
  /** The OAuth client id. */
  clientId: Scalars['String']['output'];
  /** Whether a client secret is stored (a public client with PKCE has none). */
  hasSecret: Scalars['Boolean']['output'];
  /** The redirect URLs a login may use; the first is the default. */
  redirectUrls: Array<Scalars['String']['output']>;
  /** Microsoft: the Entra tenant logins go through (`common`: any account). */
  tenant: Scalars['String']['output'];
};

export type OffsetPaginationInput = {
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: Scalars['Int']['input'];
};

export enum Ordering {
  Asc = 'ASC',
  AscNullsFirst = 'ASC_NULLS_FIRST',
  AscNullsLast = 'ASC_NULLS_LAST',
  Desc = 'DESC',
  DescNullsFirst = 'DESC_NULLS_FIRST',
  DescNullsLast = 'DESC_NULLS_LAST'
}

/** An organization (tenant). Every mailbox belongs to exactly one, and queries only see the current one's data. */
export type Organization = {
  __typename?: 'Organization';
  id: Scalars['ID']['output'];
  /** The organization across issuers and services: `<issuer>#<org>`. */
  identifier: Scalars['String']['output'];
};

/** A message sent through a mailbox's SMTP server. */
export type OutgoingMessage = {
  __typename?: 'OutgoingMessage';
  /** The mailbox it is sent from. */
  account: MailAccount;
  /** The files attached. */
  attachments: Array<BigFileStore>;
  /** Bcc addresses. */
  bcc: Array<Address>;
  /** Cc addresses. */
  cc: Array<Address>;
  /** When sending was asked for. */
  createdAt: Scalars['DateTime']['output'];
  /** The member who sent it. */
  creator?: Maybe<User>;
  /** This object's descriptors, a flat mapping of key to value: the facts about it that an action's port can `require` and a trigger can test (e.g. `@kuvert/message_count`). The keys are the ones kuvert declares for this structure, and the values are the ones a signal about the object carries. Empty for a structure that declares none */
  descriptors: Scalars['JSON']['output'];
  /** Why sending failed. */
  error?: Maybe<Scalars['String']['output']>;
  /** The machine-readable kind of `error`. */
  errorCode?: Maybe<MailErrorCode>;
  /** The HTML body, as given. */
  htmlBody: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  /** The message this answers (sets In-Reply-To/References). */
  inReplyTo?: Maybe<Message>;
  /** The Message-ID given to the message. */
  messageId: Scalars['String']['output'];
  /** Recipients the SMTP server refused while accepting the rest. */
  refused: Array<RefusedRecipient>;
  /** A copy was appended to the Sent folder. */
  savedToSent: Scalars['Boolean']['output'];
  /** When the SMTP server accepted it. */
  sentAt?: Maybe<Scalars['DateTime']['output']>;
  /** Where the message is. */
  status: OutgoingStatus;
  /** The subject. */
  subject: Scalars['String']['output'];
  /** The plain-text body. */
  textBody: Scalars['String']['output'];
  /** To addresses. */
  to: Array<Address>;
};

/** A message sent through a mailbox's SMTP server: what was asked, and what happened. */
export type OutgoingMessageFilter = {
  AND?: InputMaybe<OutgoingMessageFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<OutgoingMessageFilter>;
  OR?: InputMaybe<OutgoingMessageFilter>;
  account?: InputMaybe<Scalars['ID']['input']>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  requires?: InputMaybe<Array<DescriptorConstraintInput>>;
  status?: InputMaybe<OutgoingStatus>;
};

/** Where a sent message is. SENDING: Being handed to the SMTP server; SENT: Accepted by the SMTP server; FAILED: Refused or not delivered to the SMTP server. */
export enum OutgoingStatus {
  Failed = 'FAILED',
  Sending = 'SENDING',
  Sent = 'SENT'
}

/** How incoming mail is read. IMAP: IMAP: folders, flags and moves live on the server; POP3: POP3: one inbox, downloaded; flags are local. */
export enum Protocol {
  Imap = 'IMAP',
  Pop3 = 'POP3'
}

/** Who hosts a mailbox (decides OAuth, presets and Sent-copy behaviour); also the kind of a :class:`MailProvider`. GENERIC: Any IMAP/POP3 server; GMAIL: Gmail / Google Workspace; MICROSOFT: Outlook.com / Microsoft 365. */
export enum Provider {
  Generic = 'GENERIC',
  Gmail = 'GMAIL',
  Microsoft = 'MICROSOFT'
}

/** What a provider may be used for, beyond reading mail (which every one does). SEND: Send mail through its mailboxes' SMTP servers; SCHEDULED_SYNC: Let the unattended sync_all_mailboxes action sync its mailboxes. */
export enum ProviderCapability {
  ScheduledSync = 'SCHEDULED_SYNC',
  Send = 'SEND'
}

/** A capability a provider can have switched on, as shown to whoever switches it. */
export type ProviderCapabilityInfo = {
  __typename?: 'ProviderCapabilityInfo';
  capability: ProviderCapability;
  description: Scalars['String']['output'];
  label: Scalars['String']['output'];
};

/** A kind of provider this server can run. What a client needs to offer it, without knowing the kinds itself. */
export type ProviderKind = {
  __typename?: 'ProviderKind';
  /** How its mailboxes log in: PASSWORD — link one with `createMailAccount`; XOAUTH2 — with `startOAuthLink`. */
  authMethod: AuthMethod;
  /** Everything the kind can do; a provider enables a subset. */
  capabilities: Array<ProviderCapabilityInfo>;
  description: Scalars['String']['output'];
  kind: Provider;
  label: Scalars['String']['output'];
};

/** What pushing a mailbox's changes did. */
export type PushResult = {
  __typename?: 'PushResult';
  account: MailAccount;
  /** Changes that did not reach the server. */
  failed: Scalars['Int']['output'];
  /** Changes still waiting (in their undo window, backing off, or a sync held the mailbox). */
  pending: Scalars['Int']['output'];
  /** Changes that reached the server. */
  pushed: Scalars['Int']['output'];
};

export type Query = {
  __typename?: 'Query';
  _entities: Array<Maybe<_Entity>>;
  _service: _Service;
  /** An anchor by id. */
  anchor: Anchor;
  /** Anchors in the messages of the visible mailboxes (filter by `message`, `kind`, a port's `requires`). */
  anchors: Array<Anchor>;
  /** Where a login is. No side effect. */
  authSession: AuthSession;
  /** Categories of the visible mailboxes (filter by `account`). */
  categories: Array<Category>;
  /** A category by id. */
  category: Category;
  /** What kuvert holds in a collaboration, by its key (lok's). */
  collaboration: Collaboration;
  /** The organization's collaborations kuvert holds mail in (a guest: the ones granted to them). */
  collaborations: Array<Collaboration>;
  /** Count the collaborations `collaborations` lists, and the objects in them. */
  collaborationsStats: CollaborationStats;
  /** A mailbox by id. */
  mailAccount: MailAccount;
  /** The mailboxes the caller sees: their own, shared with them, and the organization's. Retired ones only when the filters ask (`retired`, `ids`). */
  mailAccounts: Array<MailAccount>;
  /** Changes made here that have not reached the server yet (pending or failed), oldest first. */
  mailChanges: Array<MailChange>;
  /** How many queued changes match the filters (the same as `mailChanges`), past any page. */
  mailChangesCount: Scalars['Int']['output'];
  /** A folder by id. */
  mailFolder: MailFolder;
  /** Folders of the visible mailboxes (filter by `account`). */
  mailFolders: Array<MailFolder>;
  /** Server settings of well-known providers (the one for `address`, when given). */
  mailPresets: Array<MailPreset>;
  /** A provider by id. */
  mailProvider: MailProvider;
  /** The providers the organization set up; every mailbox is linked through one. */
  mailProviders: Array<MailProvider>;
  /** A message by id. */
  message: Message;
  /** Messages of the visible mailboxes (paginated, filterable — `search` also matches by meaning — and orderable). A retired mailbox's only when the filters name it, a folder or a conversation. */
  messages: Array<Message>;
  /** How many messages match the filters. */
  messagesCount: Scalars['Int']['output'];
  /** Mail sent through the visible mailboxes, newest first. */
  outbox: Array<OutgoingMessage>;
  /** A sent message by id. */
  outgoingMessage: OutgoingMessage;
  /** The kinds of provider this server can run, each with its capabilities. */
  providerKinds: Array<ProviderKind>;
  /** A task by id. */
  task: Task;
  /** A task list by id. */
  taskList: TaskList;
  /** The caller's task lists. */
  taskLists: Array<TaskList>;
  /** The caller's tasks (paginated, filterable — `active` is the Inbox view — and orderable). */
  tasks: Array<Task>;
  /** How many of the caller's tasks match the filters. */
  tasksCount: Scalars['Int']['output'];
  /** A conversation by id. */
  thread: Thread;
  /** Conversations of the visible mailboxes (paginated, filterable, orderable). A retired mailbox's only when the filters name it, a folder or a conversation. */
  threads: Array<Thread>;
  /** How many conversations match the filters (for a list header). */
  threadsCount: Scalars['Int']['output'];
  /** Categories, task lists, tasks and (admins) providers in the trash that the caller may restore, newest first. */
  trash: Array<Trash>;
};


export type Query_EntitiesArgs = {
  representations: Array<Scalars['_Any']['input']>;
};


export type QueryAnchorArgs = {
  id: Scalars['ID']['input'];
};


export type QueryAnchorsArgs = {
  filters?: InputMaybe<AnchorFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryAuthSessionArgs = {
  state: Scalars['String']['input'];
};


export type QueryCategoriesArgs = {
  filters?: InputMaybe<CategoryFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryCategoryArgs = {
  id: Scalars['ID']['input'];
};


export type QueryCollaborationArgs = {
  key: Scalars['ID']['input'];
};


export type QueryCollaborationsArgs = {
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMailAccountArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMailAccountsArgs = {
  filters?: InputMaybe<MailAccountFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMailChangesArgs = {
  filters?: InputMaybe<MailChangeFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMailChangesCountArgs = {
  filters?: InputMaybe<MailChangeFilter>;
};


export type QueryMailFolderArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMailFoldersArgs = {
  filters?: InputMaybe<MailFolderFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMailPresetsArgs = {
  address?: InputMaybe<Scalars['String']['input']>;
};


export type QueryMailProviderArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMailProvidersArgs = {
  filters?: InputMaybe<MailProviderFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMessageArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMessagesArgs = {
  filters?: InputMaybe<MessageFilter>;
  ordering?: Array<MessageOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryMessagesCountArgs = {
  filters?: InputMaybe<MessageFilter>;
};


export type QueryOutboxArgs = {
  filters?: InputMaybe<OutgoingMessageFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryOutgoingMessageArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTaskArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTaskListArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTaskListsArgs = {
  filters?: InputMaybe<TaskListFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryTasksArgs = {
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryTasksCountArgs = {
  filters?: InputMaybe<TaskFilter>;
};


export type QueryThreadArgs = {
  id: Scalars['ID']['input'];
};


export type QueryThreadsArgs = {
  filters?: InputMaybe<ThreadFilter>;
  ordering?: Array<ThreadOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};


export type QueryThreadsCountArgs = {
  filters?: InputMaybe<ThreadFilter>;
};

/** A recipient. */
export type RecipientInput = {
  address: Scalars['String']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
};

export type RefreshUploadInput = {
  storeId: Scalars['String']['input'];
};

/** A recipient the SMTP server refused. */
export type RefusedRecipient = {
  __typename?: 'RefusedRecipient';
  address: Scalars['String']['output'];
  code: Scalars['Int']['output'];
  message: Scalars['String']['output'];
};

export type RequestBigFileUploadInput = {
  contentType?: InputMaybe<Scalars['String']['input']>;
  fileSize: Scalars['ByteCount']['input'];
  originalFileName: Scalars['String']['input'];
};

/** A mailbox's retirement: read-only and out of lists until reinstated. */
export type Retirement = {
  __typename?: 'Retirement';
  /** When it was retired. */
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** Why it was retired. */
  reason: Scalars['String']['output'];
  /** Who retired it. */
  user?: Maybe<User>;
};

/** Transport security of a connection. TLS: Implicit TLS (IMAPS 993, POP3S 995, SMTPS 465); STARTTLS: Plain connection upgraded with STARTTLS (IMAP 143, POP3 110, SMTP 587); NONE: No encryption (only when the deployment allows it). */
export enum Security {
  None = 'NONE',
  Starttls = 'STARTTLS',
  Tls = 'TLS'
}

/** A message to send from a mailbox. A reply (`inReplyTo`) gets In-Reply-To/References and, without a subject, 'Re: ' + the original's. */
export type SendMessageInput = {
  account: Scalars['ID']['input'];
  /** Stores uploaded with `requestBigfileUpload` / `finishBigfileUpload` (by the caller). */
  attachments?: Array<Scalars['String']['input']>;
  bcc?: Array<RecipientInput>;
  cc?: Array<RecipientInput>;
  /** An HTML alternative, sent as given. */
  html?: InputMaybe<Scalars['String']['input']>;
  /** The message this answers (from any visible folder of the same mailbox). */
  inReplyTo?: InputMaybe<Scalars['ID']['input']>;
  subject?: Scalars['String']['input'];
  /** The plain-text body. */
  text?: Scalars['String']['input'];
  to?: Array<RecipientInput>;
};

/** Where a server is reached. */
export type ServerInput = {
  host: Scalars['String']['input'];
  port: Scalars['Int']['input'];
  security?: Security;
};

/** Where a server is reached. */
export type ServerSettings = {
  __typename?: 'ServerSettings';
  host: Scalars['String']['output'];
  port: Scalars['Int']['output'];
  security: Security;
};

/** The anchors the calling app puts on a message, replacing the ones it put there before. */
export type SetAnchorsInput = {
  anchors: Array<AnchorInput>;
  message: Scalars['ID']['input'];
};

/** Flags to add to and remove from messages (\Seen, \Flagged, \Answered, \Draft, or keywords like $Label1). */
export type SetMessageFlagsInput = {
  add?: Array<Scalars['String']['input']>;
  messages: Array<Scalars['ID']['input']>;
  remove?: Array<Scalars['String']['input']>;
};

/** Set the status of tasks (DONE records when; OPEN clears it). */
export type SetTaskStatusInput = {
  status: TaskStatus;
  tasks: Array<Scalars['ID']['input']>;
};

/** Who sees a mailbox. */
export type ShareMailAccountInput = {
  id: Scalars['ID']['input'];
  /** The members a SHARED mailbox is shared with (replaces the list). Must be members of the organization. */
  users?: InputMaybe<Array<Scalars['ID']['input']>>;
  visibility: Visibility;
};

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

/** Hide tasks from the active view until a time; null wakes them now. */
export type SnoozeTasksInput = {
  tasks: Array<Scalars['ID']['input']>;
  until?: InputMaybe<Scalars['DateTime']['input']>;
};

/** Start linking a mailbox through one of the organization's Gmail or Microsoft providers, or re-link one (`account`) whose grant ran out. */
export type StartOAuthLinkInput = {
  /** Re-link this mailbox (owner only). */
  account?: InputMaybe<Scalars['ID']['input']>;
  /** The address to pre-fill at the provider. */
  loginHint?: InputMaybe<Scalars['String']['input']>;
  /** A display name for the new mailbox. */
  name?: InputMaybe<Scalars['String']['input']>;
  protocol?: Protocol;
  /** The provider to link through (see `mailProviders`). A re-link goes through the mailbox's own by default, or another of its kind. */
  provider?: InputMaybe<Scalars['ID']['input']>;
  /** One of the deployment's registered redirect URLs; the first by default. */
  redirectUrl?: InputMaybe<Scalars['String']['input']>;
};

/** How hot a store's bytes are kept. */
export enum StorageTier {
  Archive = 'ARCHIVE',
  Auto = 'AUTO',
  Cool = 'COOL',
  Hot = 'HOT'
}

export type Subscription = {
  __typename?: 'Subscription';
  /** A login as it is now, then whenever it changes, until it is no longer PENDING. Only its starter may watch it. */
  authSession: AuthSession;
  /** Where a visible mailbox's queue of changes stands, whenever something queues, pushes, fails, retries or undoes a change. */
  mailChanges: MailChangesEvent;
  /** Events whenever a visible mailbox finished syncing. */
  mailboxSyncs: MailboxSyncEvent;
};


export type SubscriptionAuthSessionArgs = {
  state: Scalars['String']['input'];
};


export type SubscriptionMailChangesArgs = {
  account?: InputMaybe<Scalars['ID']['input']>;
};

/** What one mailbox sync did. */
export type SyncResult = {
  __typename?: 'SyncResult';
  account: MailAccount;
  /** New messages. */
  created: Scalars['Int']['output'];
  /** Messages gone from the server. */
  deleted: Scalars['Int']['output'];
  /** Folders synced. */
  folders: Scalars['Int']['output'];
  /** More mail is waiting (the backfill or a burst of new mail continues on the next sync). */
  more: Scalars['Boolean']['output'];
  /** Messages whose flags changed. */
  updated: Scalars['Int']['output'];
};

/** How a message here relates to the server. SYNCED: As the server has it; PENDING: Changed here, the change is on its way to the server; LOCAL: Changed here only (the mailbox does not push it, or it was deleted here only); FAILED: A change did not reach the server (see `changes`). */
export enum SyncState {
  Failed = 'FAILED',
  Local = 'LOCAL',
  Pending = 'PENDING',
  Synced = 'SYNCED'
}

/** Something to do, made of mail conversations from any mailbox its owner can see. Only its owner sees it. Its status is independent of the mail: finishing a task changes no message. */
export type Task = {
  __typename?: 'Task';
  /** The client id of the app that created the task, if one did. */
  appClientId?: Maybe<Scalars['String']['output']>;
  /** When it was marked DONE. */
  completedAt?: Maybe<Scalars['DateTime']['output']>;
  /** When the task was created. */
  createdAt: Scalars['DateTime']['output'];
  /** When it is due. */
  dueAt?: Maybe<Scalars['DateTime']['output']>;
  /** An app's own key for the task: `upsertTask` finds the task by it, so sorting again updates instead of duplicating. */
  externalKey?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** The newest message over the task's conversations. */
  latestMessage?: Maybe<Message>;
  /** The task's conversations with who put them there; only those in mailboxes the caller can still see. */
  links: Array<TaskThread>;
  /** The list the task is on; null: none, or one in the trash. */
  list?: Maybe<TaskList>;
  /** Free notes. */
  notes: Scalars['String']['output'];
  /** Pinned to the top. */
  pinned: Scalars['Boolean']['output'];
  /** Where the task sorts in its list. */
  position: Scalars['Float']['output'];
  /** Whether the task is snoozed right now. */
  snoozed: Scalars['Boolean']['output'];
  /** Hidden from the active view until then. */
  snoozedUntil?: Maybe<Scalars['DateTime']['output']>;
  /** Where the task is. */
  status: TaskStatus;
  /** How many conversations the task has (visible ones). */
  threadCount: Scalars['Int']['output'];
  /** The task's conversations, newest first; only those in mailboxes the caller can still see. */
  threads: Array<Thread>;
  /** What to do. */
  title: Scalars['String']['output'];
  /** Unread messages over the task's conversations. */
  unreadCount: Scalars['Int']['output'];
  /** When the task last changed. */
  updatedAt: Scalars['DateTime']['output'];
};

/** Something to do, made of mail threads (from any mailbox its owner can see). Personal: only its owner sees it. */
export type TaskFilter = {
  AND?: InputMaybe<TaskFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TaskFilter>;
  OR?: InputMaybe<TaskFilter>;
  active?: InputMaybe<Scalars['Boolean']['input']>;
  dueBefore?: InputMaybe<Scalars['DateTime']['input']>;
  externalKey?: InputMaybe<Scalars['String']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  list?: InputMaybe<Scalars['ID']['input']>;
  noList?: InputMaybe<Scalars['Boolean']['input']>;
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  snoozed?: InputMaybe<Scalars['Boolean']['input']>;
  status?: InputMaybe<TaskStatus>;
  thread?: InputMaybe<Scalars['ID']['input']>;
};

/** Who put a thread into a task. USER: A person, by hand; APP: An app that sorts mail. */
export enum TaskLinkSource {
  App = 'APP',
  User = 'USER'
}

/** A member's list of tasks (an Inbox bundle or project). Only its owner sees it. */
export type TaskList = {
  __typename?: 'TaskList';
  /** A display color (e.g. #4f86f7). */
  color: Scalars['String']['output'];
  /** When the list was created. */
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** The list's name. */
  name: Scalars['String']['output'];
  /** How many tasks on the list are OPEN. */
  openCount: Scalars['Int']['output'];
  /** Where the list sorts among the owner's lists. */
  position: Scalars['Float']['output'];
  /** The tasks on the list. */
  tasks: Array<Task>;
};


/** A member's list of tasks (an Inbox bundle or project). Only its owner sees it. */
export type TaskListTasksArgs = {
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder>;
  pagination?: InputMaybe<OffsetPaginationInput>;
};

/** A member's list of tasks (an Inbox "bundle" or project). Personal: only its owner sees it. */
export type TaskListFilter = {
  AND?: InputMaybe<TaskListFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<TaskListFilter>;
  OR?: InputMaybe<TaskListFilter>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  search?: InputMaybe<Scalars['String']['input']>;
};

export type TaskOrder =
  { createdAt: Ordering; dueAt?: never; pinned?: never; position?: never; title?: never; updatedAt?: never; }
  |  { createdAt?: never; dueAt: Ordering; pinned?: never; position?: never; title?: never; updatedAt?: never; }
  |  { createdAt?: never; dueAt?: never; pinned: Ordering; position?: never; title?: never; updatedAt?: never; }
  |  { createdAt?: never; dueAt?: never; pinned?: never; position: Ordering; title?: never; updatedAt?: never; }
  |  { createdAt?: never; dueAt?: never; pinned?: never; position?: never; title: Ordering; updatedAt?: never; }
  |  { createdAt?: never; dueAt?: never; pinned?: never; position?: never; title?: never; updatedAt: Ordering; };

/** Where a task is. OPEN: To do; DONE: Done; DISMISSED: Dropped without doing it. */
export enum TaskStatus {
  Dismissed = 'DISMISSED',
  Done = 'DONE',
  Open = 'OPEN'
}

/** A conversation in a task: who put it there, and (for an app) how sure it was and why. */
export type TaskThread = {
  __typename?: 'TaskThread';
  /** The client id of the app the link was made from, if any. */
  appClientId?: Maybe<Scalars['String']['output']>;
  /** An app's confidence (0–1) that the thread belongs here. */
  confidence?: Maybe<Scalars['Float']['output']>;
  /** When the thread was put into the task. */
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** Where the thread sorts within the task. */
  position: Scalars['Float']['output'];
  /** Why the thread belongs here, in words. */
  reason: Scalars['String']['output'];
  /** Who put the thread into the task. */
  source: TaskLinkSource;
  /** The task. */
  task: Task;
  /** The conversation. */
  thread: Thread;
};

/** A conversation: messages linked by In-Reply-To/References, across the mailbox's folders. */
export type Thread = {
  __typename?: 'Thread';
  /** The mailbox the conversation is in. */
  account: MailAccount;
  /** This object's descriptors, a flat mapping of key to value: the facts about it that an action's port can `require` and a trigger can test (e.g. `@kuvert/message_count`). The keys are the ones kuvert declares for this structure, and the values are the ones a signal about the object carries. Empty for a structure that declares none */
  descriptors: Scalars['JSON']['output'];
  /** Whether any message of the conversation is flagged. */
  flagged: Scalars['Boolean']['output'];
  /** Whether any message of the conversation has attachments. */
  hasAttachments: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** The date of the newest message. */
  lastMessageAt?: Maybe<Scalars['DateTime']['output']>;
  /** The newest message, optionally only within a folder or a folder role: what a list row shows. Null when the conversation has no message there. */
  latestMessage?: Maybe<Message>;
  /** How many messages are in the conversation. */
  messageCount: Scalars['Int']['output'];
  /** The conversation's messages, oldest first. */
  messages: Array<Message>;
  /** Distinct senders, oldest first ("Anna, Ben & 2 more"). */
  participants: Array<Address>;
  /** The subject without Re:/Fwd: prefixes. */
  subject: Scalars['String']['output'];
  /** The caller's tasks this conversation is in. */
  tasks: Array<Task>;
  /** Whether a message of the conversation is unread. */
  unread: Scalars['Boolean']['output'];
  /** Unread messages, optionally only within a folder or a folder role. */
  unreadCount: Scalars['Int']['output'];
};


/** A conversation: messages linked by In-Reply-To/References, across the mailbox's folders. */
export type ThreadLatestMessageArgs = {
  folder?: InputMaybe<Scalars['ID']['input']>;
  folderRole?: InputMaybe<FolderRole>;
};


/** A conversation: messages linked by In-Reply-To/References, across the mailbox's folders. */
export type ThreadUnreadCountArgs = {
  folder?: InputMaybe<Scalars['ID']['input']>;
  folderRole?: InputMaybe<FolderRole>;
};

/** A conversation: messages linked by In-Reply-To/References, across the mailbox's folders. */
export type ThreadFilter = {
  AND?: InputMaybe<ThreadFilter>;
  DISTINCT?: InputMaybe<Scalars['Boolean']['input']>;
  NOT?: InputMaybe<ThreadFilter>;
  OR?: InputMaybe<ThreadFilter>;
  account?: InputMaybe<Scalars['ID']['input']>;
  category?: InputMaybe<Scalars['ID']['input']>;
  /** Only what the workflow (its root task id) created */
  createdUnder?: InputMaybe<Scalars['ID']['input']>;
  flagged?: InputMaybe<Scalars['Boolean']['input']>;
  folder?: InputMaybe<Scalars['ID']['input']>;
  folderRole?: InputMaybe<FolderRole>;
  hasAttachments?: InputMaybe<Scalars['Boolean']['input']>;
  hasTask?: InputMaybe<Scalars['Boolean']['input']>;
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only what is in this collaboration (its key): put in, or part of what was */
  inCollaboration?: InputMaybe<Scalars['ID']['input']>;
  requires?: InputMaybe<Array<DescriptorConstraintInput>>;
  /** Only conversations with a message matching the text: the same substring and meaning search as `messages(filters: {search})`. */
  search?: InputMaybe<Scalars['String']['input']>;
  task?: InputMaybe<Scalars['ID']['input']>;
  unread?: InputMaybe<Scalars['Boolean']['input']>;
};

/** How a conversation is put into a task. */
export type ThreadLinkInput = {
  /** An app's confidence, 0–1. */
  confidence?: InputMaybe<Scalars['Float']['input']>;
  /** Why the conversation belongs here. */
  reason?: Scalars['String']['input'];
  /** APP when an app sorted it; USER when a person did. */
  source?: TaskLinkSource;
};

export type ThreadOrder =
  { lastMessageAt: Ordering; messageCount?: never; }
  |  { lastMessageAt?: never; messageCount: Ordering; };

/** Rows trashed together: restorable until purged. */
export type Trash = {
  __typename?: 'Trash';
  /** How many rows of each model went with it: {'app.Model': 3}. */
  contents: Scalars['JSON']['output'];
  /** When they were trashed. */
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** The id of the row that was trashed. */
  rootId: Scalars['ID']['output'];
  /** What was trashed: `mail.Category`, `mail.TaskList`, `mail.Task` or `mail.MailProvider`. */
  rootModel: Scalars['String']['output'];
  /** Who trashed them. */
  user?: Maybe<User>;
};

/** Take back changes that have not reached the server: by change, or every one of some messages. */
export type UndoMailChangesInput = {
  changes?: InputMaybe<Array<Scalars['ID']['input']>>;
  messages?: InputMaybe<Array<Scalars['ID']['input']>>;
};

/** Take conversations out of a task. */
export type UnlinkThreadsInput = {
  task: Scalars['ID']['input'];
  threads: Array<Scalars['ID']['input']>;
};

/** Changes to a category. */
export type UpdateCategoryInput = {
  color?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  /** A new keyword; a KEYWORD category's messages are re-keyed on the server. */
  keyword?: InputMaybe<Scalars['String']['input']>;
  name?: InputMaybe<Scalars['String']['input']>;
  /** KEYWORD → LOCAL: also take the keyword off the messages on the server. */
  removeKeywords?: Scalars['Boolean']['input'];
  /** Move the category between LOCAL and KEYWORD; its messages stay in it. */
  sync?: InputMaybe<CategorySync>;
};

/** Changes to a mailbox; omitted fields stay as they are. Changing servers or credentials tests the login first. A mailbox whose provider fixes the servers keeps them (an admin changes them on the provider). */
export type UpdateMailAccountInput = {
  displayName?: InputMaybe<Scalars['String']['input']>;
  /** False pauses the mailbox (DISABLED); true makes it ACTIVE again (after a successful login). */
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  id: Scalars['ID']['input'];
  incoming?: InputMaybe<ServerInput>;
  name?: InputMaybe<Scalars['String']['input']>;
  password?: InputMaybe<Scalars['String']['input']>;
  popLeaveOnServer?: InputMaybe<Scalars['Boolean']['input']>;
  /** Push deletes. Off only hides deleted mail here. */
  pushDeletes?: InputMaybe<Scalars['Boolean']['input']>;
  /** Push flagging to the server. Off keeps it here. */
  pushFlagged?: InputMaybe<Scalars['Boolean']['input']>;
  /** Push keywords (KEYWORD categories) to the server. Off keeps them here. */
  pushKeywords?: InputMaybe<Scalars['Boolean']['input']>;
  /** Push moves and archiving. Off refuses moves (a folder only exists on the server). */
  pushMoves?: InputMaybe<Scalars['Boolean']['input']>;
  /** Push read/unread to the server. Off keeps it here; turning it on pushes what was kept. */
  pushSeen?: InputMaybe<Scalars['Boolean']['input']>;
  saveSentCopy?: InputMaybe<Scalars['Boolean']['input']>;
  smtp?: InputMaybe<ServerInput>;
  smtpPassword?: InputMaybe<Scalars['String']['input']>;
  smtpUsername?: InputMaybe<Scalars['String']['input']>;
  username?: InputMaybe<Scalars['String']['input']>;
};

/** Changes to a folder. */
export type UpdateMailFolderInput = {
  id: Scalars['ID']['input'];
  /** Whether syncs read the folder. Turning it off keeps what is stored. */
  syncEnabled: Scalars['Boolean']['input'];
};

/** Changes to a Gmail or Microsoft provider; omitted fields stay as they are. Its client id stays while mailboxes go through it (their refresh tokens belong to that client). */
export type UpdateOAuthProviderInput = {
  capabilities?: InputMaybe<Array<ProviderCapability>>;
  clientId?: InputMaybe<Scalars['String']['input']>;
  /** A new client secret. Omitted or empty: the stored one is kept. */
  clientSecret?: InputMaybe<Scalars['String']['input']>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  redirectUrls?: InputMaybe<Array<Scalars['String']['input']>>;
  tenant?: InputMaybe<Scalars['String']['input']>;
};

/** Changes any provider takes, whatever its kind; omitted fields stay as they are. */
export type UpdateProviderInput = {
  capabilities?: InputMaybe<Array<ProviderCapability>>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
};

/** Changes to an IMAP provider; omitted fields stay as they are. Fixed servers may change and its mailboxes follow; while it has mailboxes, its protocol and whether its servers are fixed stay. */
export type UpdateServerProviderInput = {
  capabilities?: InputMaybe<Array<ProviderCapability>>;
  enabled?: InputMaybe<Scalars['Boolean']['input']>;
  id: Scalars['ID']['input'];
  incoming?: InputMaybe<ServerInput>;
  name?: InputMaybe<Scalars['String']['input']>;
  protocol?: InputMaybe<Protocol>;
  saveSentCopy?: InputMaybe<Scalars['Boolean']['input']>;
  smtp?: InputMaybe<ServerInput>;
};

/** Changes to a task; omitted fields stay as they are. */
export type UpdateTaskInput = {
  dueAt?: InputMaybe<Scalars['DateTime']['input']>;
  id: Scalars['ID']['input'];
  /** Another list; null takes it off its list. */
  list?: InputMaybe<Scalars['ID']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  position?: InputMaybe<Scalars['Float']['input']>;
  title?: InputMaybe<Scalars['String']['input']>;
};

/** Changes to a task list; omitted fields stay as they are. */
export type UpdateTaskListInput = {
  color?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  position?: InputMaybe<Scalars['Float']['input']>;
};

/** Create or update the caller's task with this `externalKey` (an app's idempotent sort call). Omitted fields keep their value on update; `threads` are added (never removed). */
export type UpsertTaskInput = {
  dueAt?: InputMaybe<Scalars['DateTime']['input']>;
  externalKey: Scalars['String']['input'];
  link?: InputMaybe<ThreadLinkInput>;
  list?: InputMaybe<Scalars['ID']['input']>;
  notes?: InputMaybe<Scalars['String']['input']>;
  pinned?: InputMaybe<Scalars['Boolean']['input']>;
  threads?: Array<Scalars['ID']['input']>;
  title: Scalars['String']['input'];
};

/** A user account; sub is the stable subject identifier from the identity provider. */
export type User = {
  __typename?: 'User';
  id: Scalars['ID']['output'];
  preferredUsername: Scalars['String']['output'];
  sub: Scalars['String']['output'];
};

/** Who in the organization sees a mailbox and its mail. PRIVATE: Only the member who linked it; SHARED: The member who linked it and the members it is shared with; ORGANIZATION: Every member of the organization (a team mailbox). */
export enum Visibility {
  Organization = 'ORGANIZATION',
  Private = 'PRIVATE',
  Shared = 'SHARED'
}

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

export type _Entity = Anchor | Attachment | BigFileStore | Category | MailAccount | MailChange | MailFolder | MailProvider | Message | Organization | OutgoingMessage | Retirement | Task | TaskList | TaskThread | Thread | Trash | User;

export type _Service = {
  __typename?: '_Service';
  sdl: Scalars['String']['output'];
};

export type ListMailAccountFragment = { __typename?: 'MailAccount', id: string, name: string, emailAddress: string, displayName: string, provider: Provider, status: MailAccountStatus, protocol: Protocol, visibility: Visibility, authMethod: AuthMethod, lastSyncedAt?: string | null, lastError?: string | null, lastErrorCode?: MailErrorCode | null, syncing: boolean, canSend: boolean, isOwner: boolean, unreadCount: number, pendingChanges: number, failedChanges: number, mailProvider?: (
    { __typename?: 'MailProvider' }
    & MailProviderRefFragment
  ) | null, retirement?: { __typename?: 'Retirement', id: string } | null };

export type MailAccountFragment = (
  { __typename?: 'MailAccount', incomingHost: string, incomingPort: number, incomingSecurity: Security, smtpHost?: string | null, smtpPort?: number | null, smtpSecurity: Security, username: string, saveSentCopy: boolean, popLeaveOnServer: boolean, pushSeen: boolean, pushFlagged: boolean, pushMoves: boolean, pushDeletes: boolean, pushKeywords: boolean, capabilities: Array<string>, backfillDone: boolean, serverSideFolders: boolean, createdAt: string, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, sharedWith: Array<{ __typename?: 'User', id: string, sub: string, preferredUsername: string }>, folders: Array<(
    { __typename?: 'MailFolder' }
    & MailFolderFragment
  )>, categories: Array<(
    { __typename?: 'Category' }
    & CategoryFragment
  )>, retirement?: (
    { __typename?: 'Retirement' }
    & RetirementFragment
  ) | null }
  & ListMailAccountFragment
);

export type SenderAccountFragment = { __typename?: 'MailAccount', id: string, name: string, emailAddress: string, displayName: string, canSend: boolean, status: MailAccountStatus };

export type AnchorFragment = { __typename?: 'Anchor', id: string, kind: string, label: string, exact: string, prefix: string, suffix: string, value: any, confidence?: number | null, appClientId?: string | null, descriptors: any };

export type AttachmentFragment = { __typename?: 'Attachment', id: string, position: number, filename: string, contentType: string, size: number, contentId?: string | null, inline: boolean, store?: { __typename?: 'BigFileStore', id: string } | null };

export type AuthSessionFragment = { __typename?: 'AuthSession', state: string, status: AuthStatus, finish: AuthFinish, openUrl: string, expiresAt: string, redirectUrl?: string | null, interval?: number | null, userCode?: string | null, step?: string | null, errorCode?: string | null, errorMessage?: string | null, result?: { __typename?: 'AuthResult', identifier: string, id: string, label?: string | null } | null };

export type CategoryChipFragment = { __typename?: 'Category', id: string, name: string, color: string, sync: CategorySync };

export type CategoryFragment = (
  { __typename?: 'Category', keyword: string, messageCount: number, createdAt: string, account: { __typename?: 'MailAccount', id: string, name: string, emailAddress: string } }
  & CategoryChipFragment
);

export type MailChangeFragment = { __typename?: 'MailChange', id: string, kind: MailChangeKind, state: MailChangeState, add: Array<string>, remove: Array<string>, attempts: number, error?: string | null, errorCode?: MailErrorCode | null, createdAt: string, pushAfter: string, undoable: boolean, createdBy?: { __typename?: 'User', id: string, sub: string } | null, account: { __typename?: 'MailAccount', id: string, name: string, emailAddress: string }, message?: { __typename?: 'Message', id: string, subject: string, senderName: string, senderAddress: string, thread?: { __typename?: 'Thread', id: string } | null } | null, originFolder?: { __typename?: 'MailFolder', id: string, name: string, role: FolderRole } | null, targetFolder?: { __typename?: 'MailFolder', id: string, name: string, role: FolderRole } | null };

export type BigFileAccessGrantFragment = { __typename?: 'BigFileAccessGrant', accessKey: string, secretKey: string, sessionToken: string, region: string, expiresIn: number, path: string, key: string, bucket: string };

export type BigFileUploadGrantFragment = { __typename?: 'BigFileUploadGrant', accessKey: string, secretKey: string, sessionToken: string, region: string, path: string, key: string, bucket: string, expiresIn: number, maxBytes: number, store: string };

export type MailFolderFragment = { __typename?: 'MailFolder', id: string, path: string, name: string, role: FolderRole, selectable: boolean, syncEnabled: boolean, existsOnServer: boolean, totalCount: number, unreadCount: number, serverUnreadCount: number, keywordsAllowed: boolean, backfillDone: boolean, lastSyncedAt?: string | null };

export type DetailMailFolderFragment = (
  { __typename?: 'MailFolder', delimiter?: string | null, account: (
    { __typename?: 'MailAccount' }
    & ListMailAccountFragment
  ) }
  & MailFolderFragment
);

export type KuvertTrashFragment = { __typename?: 'Trash', id: string, rootId: string, rootModel: string, contents: any, createdAt: string, user?: { __typename?: 'User', id: string, sub: string } | null };

export type RetirementFragment = { __typename?: 'Retirement', id: string, reason: string, createdAt: string, user?: { __typename?: 'User', id: string, sub: string } | null };

export type AddressFragment = { __typename?: 'Address', name: string, address: string };

export type ListMessageFragment = { __typename?: 'Message', id: string, subject: string, senderName: string, senderAddress: string, date?: string | null, snippet: string, isRead: boolean, isFlagged: boolean, isAnswered: boolean, hasAttachments: boolean, syncState: SyncState, categories: Array<(
    { __typename?: 'Category' }
    & CategoryChipFragment
  )>, account: { __typename?: 'MailAccount', id: string, name: string, emailAddress: string, canSend: boolean }, folder: { __typename?: 'MailFolder', id: string, name: string, role: FolderRole }, thread?: { __typename?: 'Thread', id: string, messageCount: number } | null };

export type MessageHeaderFragment = (
  { __typename?: 'Message', messageId?: string | null, receivedAt?: string | null, hasRemoteImages: boolean, size: number, flags: Array<string>, serverFlags: Array<string>, truncated: boolean, changes: Array<(
    { __typename?: 'MailChange' }
    & MailChangeFragment
  )>, sender: (
    { __typename?: 'Address' }
    & AddressFragment
  ), replyTo: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, to: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, cc: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, bcc: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, attachments: Array<(
    { __typename?: 'Attachment' }
    & AttachmentFragment
  )> }
  & ListMessageFragment
);

export type MessageBodyFragment = { __typename?: 'Message', id: string, textBody: string, html?: string | null };

export type MessageFragment = (
  { __typename?: 'Message' }
  & MessageHeaderFragment
  & MessageBodyFragment
);

export type RecipientsFragment = { __typename?: 'OutgoingMessage', to: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, cc: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, bcc: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )> };

export type ListOutgoingMessageFragment = { __typename?: 'OutgoingMessage', id: string, subject: string, status: OutgoingStatus, error?: string | null, errorCode?: MailErrorCode | null, createdAt: string, sentAt?: string | null, account: { __typename?: 'MailAccount', id: string, name: string, emailAddress: string }, to: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )> };

export type OutgoingMessageFragment = (
  { __typename?: 'OutgoingMessage', textBody: string, htmlBody: string, messageId: string, savedToSent: boolean, creator?: { __typename?: 'User', id: string, sub: string } | null, inReplyTo?: { __typename?: 'Message', id: string, subject: string, thread?: { __typename?: 'Thread', id: string } | null } | null, attachments: Array<{ __typename?: 'BigFileStore', id: string, originalFileName?: string | null, contentType?: string | null, sizeBytes?: number | null }>, refused: Array<{ __typename?: 'RefusedRecipient', address: string, code: number, message: string }> }
  & ListOutgoingMessageFragment
  & RecipientsFragment
);

export type ServerSettingsFragment = { __typename?: 'ServerSettings', host: string, port: number, security: Security };

export type MailPresetFragment = { __typename?: 'MailPreset', key: string, name: string, domains: Array<string>, provider: Provider, saveSentCopy: boolean, oauth: boolean, oauthConfigured: boolean, note: string, imap?: (
    { __typename?: 'ServerSettings' }
    & ServerSettingsFragment
  ) | null, pop3?: (
    { __typename?: 'ServerSettings' }
    & ServerSettingsFragment
  ) | null, smtp?: (
    { __typename?: 'ServerSettings' }
    & ServerSettingsFragment
  ) | null };

export type ProviderKindFragment = { __typename?: 'ProviderKind', kind: Provider, label: string, description: string, authMethod: AuthMethod, capabilities: Array<{ __typename?: 'ProviderCapabilityInfo', capability: ProviderCapability, label: string, description: string }> };

export type MailProviderRefFragment = { __typename?: 'MailProvider', id: string, name: string, kind: Provider, enabled: boolean, capabilities: Array<ProviderCapability>, server?: { __typename?: 'MailServerSettings', fixed: boolean } | null };

export type ListMailProviderFragment = { __typename?: 'MailProvider', id: string, name: string, kind: Provider, enabled: boolean, capabilities: Array<ProviderCapability>, mailboxCount: number, kindInfo: (
    { __typename?: 'ProviderKind' }
    & ProviderKindFragment
  ), server?: { __typename?: 'MailServerSettings', fixed: boolean, protocol?: Protocol | null, incoming?: (
      { __typename?: 'ServerSettings' }
      & ServerSettingsFragment
    ) | null } | null };

export type MailProviderFragment = (
  { __typename?: 'MailProvider', createdAt: string, updatedAt: string, creator?: { __typename?: 'User', id: string, sub: string, preferredUsername: string } | null, oauth?: { __typename?: 'OAuthClientSettings', clientId: string, hasSecret: boolean, redirectUrls: Array<string>, tenant: string } | null, server?: { __typename?: 'MailServerSettings', fixed: boolean, protocol?: Protocol | null, saveSentCopy: boolean, incoming?: (
      { __typename?: 'ServerSettings' }
      & ServerSettingsFragment
    ) | null, smtp?: (
      { __typename?: 'ServerSettings' }
      & ServerSettingsFragment
    ) | null } | null }
  & ListMailProviderFragment
);

export type ListTaskListFragment = { __typename?: 'TaskList', id: string, name: string, color: string, position: number, openCount: number, createdAt: string };

export type TaskChipFragment = { __typename?: 'Task', id: string, title: string, status: TaskStatus, list?: { __typename?: 'TaskList', id: string, name: string, color: string } | null };

export type ListTaskFragment = { __typename?: 'Task', id: string, title: string, notes: string, status: TaskStatus, pinned: boolean, dueAt?: string | null, snoozed: boolean, snoozedUntil?: string | null, completedAt?: string | null, position: number, threadCount: number, unreadCount: number, createdAt: string, updatedAt: string, externalKey?: string | null, appClientId?: string | null, list?: (
    { __typename?: 'TaskList' }
    & ListTaskListFragment
  ) | null, latestMessage?: (
    { __typename?: 'Message' }
    & ListMessageFragment
  ) | null };

export type TaskThreadFragment = { __typename?: 'TaskThread', id: string, source: TaskLinkSource, reason: string, confidence?: number | null, position: number, createdAt: string, appClientId?: string | null, thread: (
    { __typename?: 'Thread' }
    & ListThreadFragment
  ) };

export type TaskFragment = (
  { __typename?: 'Task', links: Array<(
    { __typename?: 'TaskThread' }
    & TaskThreadFragment
  )> }
  & ListTaskFragment
);

export type ListThreadFragment = { __typename?: 'Thread', id: string, subject: string, lastMessageAt?: string | null, messageCount: number, unread: boolean, flagged: boolean, hasAttachments: boolean, unreadCount: number, participants: Array<(
    { __typename?: 'Address' }
    & AddressFragment
  )>, account: { __typename?: 'MailAccount', id: string, name: string, emailAddress: string }, latestMessage?: (
    { __typename?: 'Message' }
    & ListMessageFragment
  ) | null };

export type ThreadFragment = { __typename?: 'Thread', id: string, subject: string, lastMessageAt?: string | null, messageCount: number, unread: boolean, tasks: Array<(
    { __typename?: 'Task' }
    & TaskChipFragment
  )>, account: (
    { __typename?: 'MailAccount' }
    & SenderAccountFragment
  ), messages: Array<(
    { __typename?: 'Message' }
    & MessageHeaderFragment
  )> };

export type CreateMailAccountMutationVariables = Exact<{
  input: CreateMailAccountInput;
}>;


export type CreateMailAccountMutation = { __typename?: 'Mutation', createMailAccount: (
    { __typename?: 'MailAccount' }
    & MailAccountFragment
  ) };

export type UpdateMailAccountMutationVariables = Exact<{
  input: UpdateMailAccountInput;
}>;


export type UpdateMailAccountMutation = { __typename?: 'Mutation', updateMailAccount: (
    { __typename?: 'MailAccount' }
    & MailAccountFragment
  ) };

export type TestMailAccountMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type TestMailAccountMutation = { __typename?: 'Mutation', testMailAccount: (
    { __typename?: 'MailAccount' }
    & ListMailAccountFragment
  ) };

export type DeleteMailAccountMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteMailAccountMutation = { __typename?: 'Mutation', deleteMailAccount: string };

export type ShareMailAccountMutationVariables = Exact<{
  input: ShareMailAccountInput;
}>;


export type ShareMailAccountMutation = { __typename?: 'Mutation', shareMailAccount: (
    { __typename?: 'MailAccount' }
    & MailAccountFragment
  ) };

export type UpdateMailFolderMutationVariables = Exact<{
  input: UpdateMailFolderInput;
}>;


export type UpdateMailFolderMutation = { __typename?: 'Mutation', updateMailFolder: (
    { __typename?: 'MailFolder' }
    & MailFolderFragment
  ) };

export type SyncMailAccountMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  folders?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type SyncMailAccountMutation = { __typename?: 'Mutation', syncMailAccount: { __typename?: 'SyncResult', created: number, updated: number, deleted: number, folders: number, more: boolean, account: (
      { __typename?: 'MailAccount' }
      & ListMailAccountFragment
    ) } };

export type DeleteAnchorMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteAnchorMutation = { __typename?: 'Mutation', deleteAnchor: string };

export type CreateCategoryMutationVariables = Exact<{
  input: CreateCategoryInput;
}>;


export type CreateCategoryMutation = { __typename?: 'Mutation', createCategory: (
    { __typename?: 'Category' }
    & CategoryFragment
  ) };

export type UpdateCategoryMutationVariables = Exact<{
  input: UpdateCategoryInput;
}>;


export type UpdateCategoryMutation = { __typename?: 'Mutation', updateCategory: (
    { __typename?: 'Category' }
    & CategoryFragment
  ) };

export type DeleteCategoryMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  removeKeywords?: Scalars['Boolean']['input'];
}>;


export type DeleteCategoryMutation = { __typename?: 'Mutation', deleteCategory: string };

export type CategorizeMessagesMutationVariables = Exact<{
  input: CategorizeMessagesInput;
}>;


export type CategorizeMessagesMutation = { __typename?: 'Mutation', categorizeMessages: Array<(
    { __typename?: 'Message' }
    & MessageStateFragment
  )> };

export type PushMailChangesMutationVariables = Exact<{
  account: Scalars['ID']['input'];
}>;


export type PushMailChangesMutation = { __typename?: 'Mutation', pushMailChanges: { __typename?: 'PushResult', pushed: number, failed: number, pending: number, account: (
      { __typename?: 'MailAccount' }
      & ListMailAccountFragment
    ) } };

export type RetryMailChangesMutationVariables = Exact<{
  changes?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
  account?: InputMaybe<Scalars['ID']['input']>;
}>;


export type RetryMailChangesMutation = { __typename?: 'Mutation', retryMailChanges: Array<(
    { __typename?: 'MailChange' }
    & MailChangeFragment
  )> };

export type PushAllMailChangesMutationVariables = Exact<{
  accounts?: InputMaybe<Array<Scalars['ID']['input']> | Scalars['ID']['input']>;
}>;


export type PushAllMailChangesMutation = { __typename?: 'Mutation', pushAllMailChanges: Array<{ __typename?: 'PushResult', pushed: number, failed: number, pending: number, account: (
      { __typename?: 'MailAccount' }
      & ListMailAccountFragment
    ) }> };

export type UndoMailChangesMutationVariables = Exact<{
  input: UndoMailChangesInput;
}>;


export type UndoMailChangesMutation = { __typename?: 'Mutation', undoMailChanges: Array<(
    { __typename?: 'Message' }
    & MessageStateFragment
  )> };

export type RevertMessagesToServerMutationVariables = Exact<{
  messages: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type RevertMessagesToServerMutation = { __typename?: 'Mutation', revertMessagesToServer: Array<(
    { __typename?: 'Message' }
    & MessageStateFragment
  )> };

export type RequestBigfileUploadMutationVariables = Exact<{
  input: RequestBigFileUploadInput;
}>;


export type RequestBigfileUploadMutation = { __typename?: 'Mutation', requestBigfileUpload: (
    { __typename?: 'BigFileUploadGrant' }
    & BigFileUploadGrantFragment
  ) };

export type FinishBigfileUploadMutationVariables = Exact<{
  input: FinishBigFileUploadInput;
}>;


export type FinishBigfileUploadMutation = { __typename?: 'Mutation', finishBigfileUpload: { __typename?: 'BigFileStore', id: string, originalFileName?: string | null, sizeBytes?: number | null } };

export type RestoreKuvertTrashMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type RestoreKuvertTrashMutation = { __typename?: 'Mutation', restoreTrash: string };

export type PurgeKuvertTrashMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type PurgeKuvertTrashMutation = { __typename?: 'Mutation', purgeTrash: string };

export type RetireMailAccountMutationVariables = Exact<{
  id: Scalars['ID']['input'];
  reason?: Scalars['String']['input'];
}>;


export type RetireMailAccountMutation = { __typename?: 'Mutation', retireMailAccount: (
    { __typename?: 'MailAccount' }
    & MailAccountFragment
  ) };

export type ReinstateMailAccountMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ReinstateMailAccountMutation = { __typename?: 'Mutation', reinstateMailAccount: (
    { __typename?: 'MailAccount' }
    & MailAccountFragment
  ) };

export type MessageStateFragment = { __typename?: 'Message', id: string, flags: Array<string>, isRead: boolean, isFlagged: boolean, isAnswered: boolean, syncState: SyncState, categories: Array<(
    { __typename?: 'Category' }
    & CategoryChipFragment
  )>, changes: Array<(
    { __typename?: 'MailChange' }
    & MailChangeFragment
  )>, folder: { __typename?: 'MailFolder', id: string, name: string, role: FolderRole }, thread?: { __typename?: 'Thread', id: string, unread: boolean } | null };

export type SetMessageFlagsMutationVariables = Exact<{
  input: SetMessageFlagsInput;
}>;


export type SetMessageFlagsMutation = { __typename?: 'Mutation', setMessageFlags: Array<(
    { __typename?: 'Message' }
    & MessageStateFragment
  )> };

export type MarkMessagesReadMutationVariables = Exact<{
  input: MarkMessagesInput;
}>;


export type MarkMessagesReadMutation = { __typename?: 'Mutation', markMessagesRead: Array<(
    { __typename?: 'Message' }
    & MessageStateFragment
  )> };

export type MoveMessagesMutationVariables = Exact<{
  input: MoveMessagesInput;
}>;


export type MoveMessagesMutation = { __typename?: 'Mutation', moveMessages: Array<(
    { __typename?: 'Message' }
    & MessageStateFragment
  )> };

export type DeleteMessagesMutationVariables = Exact<{
  input: DeleteMessagesInput;
}>;


export type DeleteMessagesMutation = { __typename?: 'Mutation', deleteMessages: { __typename?: 'DeleteResult', deleted: number } };

export type SendMessageMutationVariables = Exact<{
  input: SendMessageInput;
}>;


export type SendMessageMutation = { __typename?: 'Mutation', sendMessage: (
    { __typename?: 'OutgoingMessage' }
    & OutgoingMessageFragment
  ) };

export type StartOAuthLinkMutationVariables = Exact<{
  input: StartOAuthLinkInput;
}>;


export type StartOAuthLinkMutation = { __typename?: 'Mutation', startOAuthLink: (
    { __typename?: 'AuthSession' }
    & AuthSessionFragment
  ) };

export type CompleteAuthMutationVariables = Exact<{
  input: CompleteAuthInput;
}>;


export type CompleteAuthMutation = { __typename?: 'Mutation', completeAuth: (
    { __typename?: 'AuthSession' }
    & AuthSessionFragment
  ) };

export type ResumeAuthMutationVariables = Exact<{
  state: Scalars['String']['input'];
}>;


export type ResumeAuthMutation = { __typename?: 'Mutation', resumeAuth: (
    { __typename?: 'AuthSession' }
    & AuthSessionFragment
  ) };

export type CancelAuthMutationVariables = Exact<{
  state: Scalars['String']['input'];
}>;


export type CancelAuthMutation = { __typename?: 'Mutation', cancelAuth: (
    { __typename?: 'AuthSession' }
    & AuthSessionFragment
  ) };

export type CreateOAuthProviderMutationVariables = Exact<{
  input: CreateOAuthProviderInput;
}>;


export type CreateOAuthProviderMutation = { __typename?: 'Mutation', createOAuthProvider: (
    { __typename?: 'MailProvider' }
    & MailProviderFragment
  ) };

export type UpdateOAuthProviderMutationVariables = Exact<{
  input: UpdateOAuthProviderInput;
}>;


export type UpdateOAuthProviderMutation = { __typename?: 'Mutation', updateOAuthProvider: (
    { __typename?: 'MailProvider' }
    & MailProviderFragment
  ) };

export type CreateServerProviderMutationVariables = Exact<{
  input: CreateServerProviderInput;
}>;


export type CreateServerProviderMutation = { __typename?: 'Mutation', createServerProvider: (
    { __typename?: 'MailProvider' }
    & MailProviderFragment
  ) };

export type UpdateServerProviderMutationVariables = Exact<{
  input: UpdateServerProviderInput;
}>;


export type UpdateServerProviderMutation = { __typename?: 'Mutation', updateServerProvider: (
    { __typename?: 'MailProvider' }
    & MailProviderFragment
  ) };

export type UpdateProviderMutationVariables = Exact<{
  input: UpdateProviderInput;
}>;


export type UpdateProviderMutation = { __typename?: 'Mutation', updateProvider: (
    { __typename?: 'MailProvider' }
    & MailProviderFragment
  ) };

export type DeleteProviderMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteProviderMutation = { __typename?: 'Mutation', deleteProvider: string };

export type ShareWorkflowMutationVariables = Exact<{
  input: ShareWorkflowInput;
}>;


export type ShareWorkflowMutation = { __typename?: 'Mutation', shareWorkflow: { __typename?: 'WorkflowShare', collaboration: string, dryRun: boolean, covered: number, unknown: Array<string>, added: Array<{ __typename?: 'SharedObject', identifier?: string | null, object: string }>, skipped: Array<{ __typename?: 'SkippedObject', identifier?: string | null, object: string, wholeIdentifier?: string | null, whole: string }> } };

export type CreateTaskMutationVariables = Exact<{
  input: CreateTaskInput;
}>;


export type CreateTaskMutation = { __typename?: 'Mutation', createTask: (
    { __typename?: 'Task' }
    & ListTaskFragment
  ) };

export type UpdateTaskMutationVariables = Exact<{
  input: UpdateTaskInput;
}>;


export type UpdateTaskMutation = { __typename?: 'Mutation', updateTask: (
    { __typename?: 'Task' }
    & ListTaskFragment
  ) };

export type DeleteTaskMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteTaskMutation = { __typename?: 'Mutation', deleteTask: string };

export type SetTaskStatusMutationVariables = Exact<{
  input: SetTaskStatusInput;
}>;


export type SetTaskStatusMutation = { __typename?: 'Mutation', setTaskStatus: Array<(
    { __typename?: 'Task' }
    & ListTaskFragment
  )> };

export type SnoozeTasksMutationVariables = Exact<{
  input: SnoozeTasksInput;
}>;


export type SnoozeTasksMutation = { __typename?: 'Mutation', snoozeTasks: Array<(
    { __typename?: 'Task' }
    & ListTaskFragment
  )> };

export type LinkThreadsMutationVariables = Exact<{
  input: LinkThreadsInput;
}>;


export type LinkThreadsMutation = { __typename?: 'Mutation', linkThreads: Array<{ __typename?: 'TaskThread', id: string, task: { __typename?: 'Task', id: string, threadCount: number, unreadCount: number }, thread: { __typename?: 'Thread', id: string, tasks: Array<(
        { __typename?: 'Task' }
        & TaskChipFragment
      )> } }> };

export type UnlinkThreadsMutationVariables = Exact<{
  input: UnlinkThreadsInput;
}>;


export type UnlinkThreadsMutation = { __typename?: 'Mutation', unlinkThreads: (
    { __typename?: 'Task' }
    & ListTaskFragment
  ) };

export type CreateTaskListMutationVariables = Exact<{
  input: CreateTaskListInput;
}>;


export type CreateTaskListMutation = { __typename?: 'Mutation', createTaskList: (
    { __typename?: 'TaskList' }
    & ListTaskListFragment
  ) };

export type UpdateTaskListMutationVariables = Exact<{
  input: UpdateTaskListInput;
}>;


export type UpdateTaskListMutation = { __typename?: 'Mutation', updateTaskList: (
    { __typename?: 'TaskList' }
    & ListTaskListFragment
  ) };

export type DeleteTaskListMutationVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DeleteTaskListMutation = { __typename?: 'Mutation', deleteTaskList: string };

export type ListMailAccountsQueryVariables = Exact<{
  filters?: InputMaybe<MailAccountFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListMailAccountsQuery = { __typename?: 'Query', mailAccounts: Array<(
    { __typename?: 'MailAccount' }
    & ListMailAccountFragment
  )> };

export type GetMailAccountQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetMailAccountQuery = { __typename?: 'Query', mailAccount: (
    { __typename?: 'MailAccount' }
    & MailAccountFragment
  ) };

export type MailboxTreeQueryVariables = Exact<{ [key: string]: never; }>;


export type MailboxTreeQuery = { __typename?: 'Query', mailAccounts: Array<(
    { __typename?: 'MailAccount', folders: Array<(
      { __typename?: 'MailFolder' }
      & MailFolderFragment
    )> }
    & ListMailAccountFragment
  )> };

export type SenderAccountsQueryVariables = Exact<{ [key: string]: never; }>;


export type SenderAccountsQuery = { __typename?: 'Query', mailAccounts: Array<(
    { __typename?: 'MailAccount' }
    & SenderAccountFragment
  )> };

export type DisplayMailAccountQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DisplayMailAccountQuery = { __typename?: 'Query', mailAccount: (
    { __typename?: 'MailAccount' }
    & ListMailAccountFragment
  ) };

export type MailPresetsQueryVariables = Exact<{
  address?: InputMaybe<Scalars['String']['input']>;
}>;


export type MailPresetsQuery = { __typename?: 'Query', mailPresets: Array<(
    { __typename?: 'MailPreset' }
    & MailPresetFragment
  )> };

export type AuthSessionQueryVariables = Exact<{
  state: Scalars['String']['input'];
}>;


export type AuthSessionQuery = { __typename?: 'Query', authSession: (
    { __typename?: 'AuthSession' }
    & AuthSessionFragment
  ) };

export type ListCategoriesQueryVariables = Exact<{
  filters?: InputMaybe<CategoryFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListCategoriesQuery = { __typename?: 'Query', categories: Array<(
    { __typename?: 'Category' }
    & CategoryFragment
  )> };

export type GetCategoryQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetCategoryQuery = { __typename?: 'Query', category: (
    { __typename?: 'Category' }
    & CategoryFragment
  ) };

export type ListMailChangesQueryVariables = Exact<{
  filters?: InputMaybe<MailChangeFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListMailChangesQuery = { __typename?: 'Query', mailChanges: Array<(
    { __typename?: 'MailChange' }
    & MailChangeFragment
  )> };

export type MailChangesCountQueryVariables = Exact<{
  filters?: InputMaybe<MailChangeFilter>;
}>;


export type MailChangesCountQuery = { __typename?: 'Query', mailChangesCount: number };

export type MessageAttachmentAccessQueryVariables = Exact<{
  message: Scalars['ID']['input'];
}>;


export type MessageAttachmentAccessQuery = { __typename?: 'Query', message: { __typename?: 'Message', id: string, attachments: Array<{ __typename?: 'Attachment', id: string, contentId?: string | null, filename: string, store?: { __typename?: 'BigFileStore', id: string, accessGrant: (
          { __typename?: 'BigFileAccessGrant' }
          & BigFileAccessGrantFragment
        ) } | null }> } };

export type ListMailFoldersQueryVariables = Exact<{
  filters?: InputMaybe<MailFolderFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListMailFoldersQuery = { __typename?: 'Query', mailFolders: Array<(
    { __typename?: 'MailFolder' }
    & MailFolderFragment
  )> };

export type GetMailFolderQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetMailFolderQuery = { __typename?: 'Query', mailFolder: (
    { __typename?: 'MailFolder' }
    & DetailMailFolderFragment
  ) };

export type ListKuvertTrashQueryVariables = Exact<{ [key: string]: never; }>;


export type ListKuvertTrashQuery = { __typename?: 'Query', trash: Array<(
    { __typename?: 'Trash' }
    & KuvertTrashFragment
  )> };

export type ListMessagesQueryVariables = Exact<{
  filters?: InputMaybe<MessageFilter>;
  ordering?: Array<MessageOrder> | MessageOrder;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListMessagesQuery = { __typename?: 'Query', messages: Array<(
    { __typename?: 'Message' }
    & ListMessageFragment
  )> };

export type GetMessageQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  allowRemote?: Scalars['Boolean']['input'];
}>;


export type GetMessageQuery = { __typename?: 'Query', message: (
    { __typename?: 'Message' }
    & MessageFragment
  ) };

export type GetMessageBodyQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  allowRemote?: Scalars['Boolean']['input'];
}>;


export type GetMessageBodyQuery = { __typename?: 'Query', message: (
    { __typename?: 'Message' }
    & MessageBodyFragment
  ) };

export type GetMessageAnchorsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetMessageAnchorsQuery = { __typename?: 'Query', message: { __typename?: 'Message', id: string, anchors: Array<(
      { __typename?: 'Anchor' }
      & AnchorFragment
    )> } };

export type DisplayMessageQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DisplayMessageQuery = { __typename?: 'Query', message: (
    { __typename?: 'Message' }
    & ListMessageFragment
  ) };

export type ThreadsMessageIdsQueryVariables = Exact<{
  threads: Array<Scalars['ID']['input']> | Scalars['ID']['input'];
}>;


export type ThreadsMessageIdsQuery = { __typename?: 'Query', messages: Array<{ __typename?: 'Message', id: string }> };

export type ListOutboxQueryVariables = Exact<{
  filters?: InputMaybe<OutgoingMessageFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListOutboxQuery = { __typename?: 'Query', outbox: Array<(
    { __typename?: 'OutgoingMessage' }
    & ListOutgoingMessageFragment
  )> };

export type GetOutgoingMessageQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetOutgoingMessageQuery = { __typename?: 'Query', outgoingMessage: (
    { __typename?: 'OutgoingMessage' }
    & OutgoingMessageFragment
  ) };

export type KuvertPaletteSearchQueryVariables = Exact<{
  search: Scalars['String']['input'];
  limit: Scalars['Int']['input'];
}>;


export type KuvertPaletteSearchQuery = { __typename?: 'Query', messages: Array<{ __typename?: 'Message', id: string, subject: string, senderName: string, senderAddress: string, date?: string | null }> };

export type ListMailProvidersQueryVariables = Exact<{
  filters?: InputMaybe<MailProviderFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListMailProvidersQuery = { __typename?: 'Query', mailProviders: Array<(
    { __typename?: 'MailProvider' }
    & ListMailProviderFragment
  )> };

export type GetMailProviderQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetMailProviderQuery = { __typename?: 'Query', mailProvider: (
    { __typename?: 'MailProvider' }
    & MailProviderFragment
  ) };

export type ProviderKindsQueryVariables = Exact<{ [key: string]: never; }>;


export type ProviderKindsQuery = { __typename?: 'Query', providerKinds: Array<(
    { __typename?: 'ProviderKind' }
    & ProviderKindFragment
  )> };

export type ListTasksQueryVariables = Exact<{
  filters?: InputMaybe<TaskFilter>;
  ordering?: Array<TaskOrder> | TaskOrder;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListTasksQuery = { __typename?: 'Query', tasks: Array<(
    { __typename?: 'Task' }
    & ListTaskFragment
  )> };

export type TasksCountQueryVariables = Exact<{
  filters?: InputMaybe<TaskFilter>;
}>;


export type TasksCountQuery = { __typename?: 'Query', tasksCount: number };

export type GetTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
  inFolder?: InputMaybe<Scalars['ID']['input']>;
  inRole?: InputMaybe<FolderRole>;
}>;


export type GetTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task' }
    & TaskFragment
  ) };

export type ListTaskListsQueryVariables = Exact<{
  filters?: InputMaybe<TaskListFilter>;
  pagination?: InputMaybe<OffsetPaginationInput>;
}>;


export type ListTaskListsQuery = { __typename?: 'Query', taskLists: Array<(
    { __typename?: 'TaskList' }
    & ListTaskListFragment
  )> };

export type GetTaskListQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetTaskListQuery = { __typename?: 'Query', taskList: (
    { __typename?: 'TaskList' }
    & ListTaskListFragment
  ) };

export type DisplayTaskQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type DisplayTaskQuery = { __typename?: 'Query', task: (
    { __typename?: 'Task', dueAt?: string | null, threadCount: number }
    & TaskChipFragment
  ) };

export type ListThreadsQueryVariables = Exact<{
  filters?: InputMaybe<ThreadFilter>;
  ordering?: Array<ThreadOrder> | ThreadOrder;
  pagination?: InputMaybe<OffsetPaginationInput>;
  inFolder?: InputMaybe<Scalars['ID']['input']>;
  inRole?: InputMaybe<FolderRole>;
}>;


export type ListThreadsQuery = { __typename?: 'Query', threads: Array<(
    { __typename?: 'Thread' }
    & ListThreadFragment
  )> };

export type GetThreadQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type GetThreadQuery = { __typename?: 'Query', thread: (
    { __typename?: 'Thread' }
    & ThreadFragment
  ) };

export type ThreadMessageIdsQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type ThreadMessageIdsQuery = { __typename?: 'Query', thread: { __typename?: 'Thread', id: string, account: { __typename?: 'MailAccount', id: string }, messages: Array<{ __typename?: 'Message', id: string }> } };

export type ThreadsCountQueryVariables = Exact<{
  filters?: InputMaybe<ThreadFilter>;
}>;


export type ThreadsCountQuery = { __typename?: 'Query', threadsCount: number };

export type WatchAuthSessionSubscriptionVariables = Exact<{
  state: Scalars['String']['input'];
}>;


export type WatchAuthSessionSubscription = { __typename?: 'Subscription', authSession: (
    { __typename?: 'AuthSession' }
    & AuthSessionFragment
  ) };

export type MailChangesSubscriptionVariables = Exact<{
  account?: InputMaybe<Scalars['ID']['input']>;
}>;


export type MailChangesSubscription = { __typename?: 'Subscription', mailChanges: { __typename?: 'MailChangesEvent', accountId: string, pending: number, failed: number, pushed: number } };

export type MailboxSyncsSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type MailboxSyncsSubscription = { __typename?: 'Subscription', mailboxSyncs: { __typename?: 'MailboxSyncEvent', accountId: string, created: number, updated: number, deleted: number, more: boolean, folders: Array<string> } };

export const MailProviderRefFragmentDoc = gql`
    fragment MailProviderRef on MailProvider {
  id
  name
  kind
  enabled
  capabilities
  server {
    fixed
  }
}
    `;
export const ListMailAccountFragmentDoc = gql`
    fragment ListMailAccount on MailAccount {
  id
  name
  emailAddress
  displayName
  provider
  status
  protocol
  visibility
  authMethod
  lastSyncedAt
  lastError
  lastErrorCode
  syncing
  canSend
  isOwner
  unreadCount
  pendingChanges
  failedChanges
  mailProvider {
    ...MailProviderRef
  }
  retirement {
    id
  }
}
    ${MailProviderRefFragmentDoc}`;
export const MailFolderFragmentDoc = gql`
    fragment MailFolder on MailFolder {
  id
  path
  name
  role
  selectable
  syncEnabled
  existsOnServer
  totalCount
  unreadCount
  serverUnreadCount
  keywordsAllowed
  backfillDone
  lastSyncedAt
}
    `;
export const CategoryChipFragmentDoc = gql`
    fragment CategoryChip on Category {
  id
  name
  color
  sync
}
    `;
export const CategoryFragmentDoc = gql`
    fragment Category on Category {
  ...CategoryChip
  keyword
  messageCount
  createdAt
  account {
    id
    name
    emailAddress
  }
}
    ${CategoryChipFragmentDoc}`;
export const RetirementFragmentDoc = gql`
    fragment Retirement on Retirement {
  id
  reason
  createdAt
  user {
    id
    sub
  }
}
    `;
export const MailAccountFragmentDoc = gql`
    fragment MailAccount on MailAccount {
  ...ListMailAccount
  incomingHost
  incomingPort
  incomingSecurity
  smtpHost
  smtpPort
  smtpSecurity
  username
  saveSentCopy
  popLeaveOnServer
  pushSeen
  pushFlagged
  pushMoves
  pushDeletes
  pushKeywords
  capabilities
  backfillDone
  serverSideFolders
  createdAt
  creator {
    id
    sub
    preferredUsername
  }
  sharedWith {
    id
    sub
    preferredUsername
  }
  folders {
    ...MailFolder
  }
  categories {
    ...Category
  }
  retirement {
    ...Retirement
  }
}
    ${ListMailAccountFragmentDoc}
${MailFolderFragmentDoc}
${CategoryFragmentDoc}
${RetirementFragmentDoc}`;
export const AnchorFragmentDoc = gql`
    fragment Anchor on Anchor {
  id
  kind
  label
  exact
  prefix
  suffix
  value
  confidence
  appClientId
  descriptors
}
    `;
export const AuthSessionFragmentDoc = gql`
    fragment AuthSession on AuthSession {
  state
  status
  finish
  openUrl
  expiresAt
  redirectUrl
  interval
  userCode
  step
  errorCode
  errorMessage
  result {
    identifier
    id
    label
  }
}
    `;
export const BigFileAccessGrantFragmentDoc = gql`
    fragment BigFileAccessGrant on BigFileAccessGrant {
  accessKey
  secretKey
  sessionToken
  region
  expiresIn
  path
  key
  bucket
}
    `;
export const BigFileUploadGrantFragmentDoc = gql`
    fragment BigFileUploadGrant on BigFileUploadGrant {
  accessKey
  secretKey
  sessionToken
  region
  path
  key
  bucket
  expiresIn
  maxBytes
  store
}
    `;
export const DetailMailFolderFragmentDoc = gql`
    fragment DetailMailFolder on MailFolder {
  ...MailFolder
  delimiter
  account {
    ...ListMailAccount
  }
}
    ${MailFolderFragmentDoc}
${ListMailAccountFragmentDoc}`;
export const KuvertTrashFragmentDoc = gql`
    fragment KuvertTrash on Trash {
  id
  rootId
  rootModel
  contents
  createdAt
  user {
    id
    sub
  }
}
    `;
export const ListMessageFragmentDoc = gql`
    fragment ListMessage on Message {
  id
  subject
  senderName
  senderAddress
  date
  snippet
  isRead
  isFlagged
  isAnswered
  hasAttachments
  syncState
  categories {
    ...CategoryChip
  }
  account {
    id
    name
    emailAddress
    canSend
  }
  folder {
    id
    name
    role
  }
  thread {
    id
    messageCount
  }
}
    ${CategoryChipFragmentDoc}`;
export const MailChangeFragmentDoc = gql`
    fragment MailChange on MailChange {
  id
  kind
  state
  add
  remove
  attempts
  error
  errorCode
  createdAt
  pushAfter
  undoable
  createdBy {
    id
    sub
  }
  account {
    id
    name
    emailAddress
  }
  message {
    id
    subject
    senderName
    senderAddress
    thread {
      id
    }
  }
  originFolder {
    id
    name
    role
  }
  targetFolder {
    id
    name
    role
  }
}
    `;
export const AddressFragmentDoc = gql`
    fragment Address on Address {
  name
  address
}
    `;
export const AttachmentFragmentDoc = gql`
    fragment Attachment on Attachment {
  id
  position
  filename
  contentType
  size
  contentId
  inline
  store {
    id
  }
}
    `;
export const MessageHeaderFragmentDoc = gql`
    fragment MessageHeader on Message {
  ...ListMessage
  messageId
  receivedAt
  hasRemoteImages
  size
  flags
  serverFlags
  changes {
    ...MailChange
  }
  truncated
  sender {
    ...Address
  }
  replyTo {
    ...Address
  }
  to {
    ...Address
  }
  cc {
    ...Address
  }
  bcc {
    ...Address
  }
  attachments {
    ...Attachment
  }
}
    ${ListMessageFragmentDoc}
${MailChangeFragmentDoc}
${AddressFragmentDoc}
${AttachmentFragmentDoc}`;
export const MessageBodyFragmentDoc = gql`
    fragment MessageBody on Message {
  id
  textBody
  html(allowRemote: $allowRemote)
}
    `;
export const MessageFragmentDoc = gql`
    fragment Message on Message {
  ...MessageHeader
  ...MessageBody
}
    ${MessageHeaderFragmentDoc}
${MessageBodyFragmentDoc}`;
export const ListOutgoingMessageFragmentDoc = gql`
    fragment ListOutgoingMessage on OutgoingMessage {
  id
  subject
  status
  error
  errorCode
  createdAt
  sentAt
  account {
    id
    name
    emailAddress
  }
  to {
    ...Address
  }
}
    ${AddressFragmentDoc}`;
export const RecipientsFragmentDoc = gql`
    fragment Recipients on OutgoingMessage {
  to {
    ...Address
  }
  cc {
    ...Address
  }
  bcc {
    ...Address
  }
}
    ${AddressFragmentDoc}`;
export const OutgoingMessageFragmentDoc = gql`
    fragment OutgoingMessage on OutgoingMessage {
  ...ListOutgoingMessage
  ...Recipients
  textBody
  htmlBody
  messageId
  savedToSent
  creator {
    id
    sub
  }
  inReplyTo {
    id
    subject
    thread {
      id
    }
  }
  attachments {
    id
    originalFileName
    contentType
    sizeBytes
  }
  refused {
    address
    code
    message
  }
}
    ${ListOutgoingMessageFragmentDoc}
${RecipientsFragmentDoc}`;
export const ServerSettingsFragmentDoc = gql`
    fragment ServerSettings on ServerSettings {
  host
  port
  security
}
    `;
export const MailPresetFragmentDoc = gql`
    fragment MailPreset on MailPreset {
  key
  name
  domains
  provider
  imap {
    ...ServerSettings
  }
  pop3 {
    ...ServerSettings
  }
  smtp {
    ...ServerSettings
  }
  saveSentCopy
  oauth
  oauthConfigured
  note
}
    ${ServerSettingsFragmentDoc}`;
export const ProviderKindFragmentDoc = gql`
    fragment ProviderKind on ProviderKind {
  kind
  label
  description
  authMethod
  capabilities {
    capability
    label
    description
  }
}
    `;
export const ListMailProviderFragmentDoc = gql`
    fragment ListMailProvider on MailProvider {
  id
  name
  kind
  enabled
  capabilities
  mailboxCount
  kindInfo {
    ...ProviderKind
  }
  server {
    fixed
    protocol
    incoming {
      ...ServerSettings
    }
  }
}
    ${ProviderKindFragmentDoc}
${ServerSettingsFragmentDoc}`;
export const MailProviderFragmentDoc = gql`
    fragment MailProvider on MailProvider {
  ...ListMailProvider
  createdAt
  updatedAt
  creator {
    id
    sub
    preferredUsername
  }
  oauth {
    clientId
    hasSecret
    redirectUrls
    tenant
  }
  server {
    fixed
    protocol
    saveSentCopy
    incoming {
      ...ServerSettings
    }
    smtp {
      ...ServerSettings
    }
  }
}
    ${ListMailProviderFragmentDoc}
${ServerSettingsFragmentDoc}`;
export const ListTaskListFragmentDoc = gql`
    fragment ListTaskList on TaskList {
  id
  name
  color
  position
  openCount
  createdAt
}
    `;
export const ListTaskFragmentDoc = gql`
    fragment ListTask on Task {
  id
  title
  notes
  status
  pinned
  dueAt
  snoozed
  snoozedUntil
  completedAt
  position
  threadCount
  unreadCount
  createdAt
  updatedAt
  externalKey
  appClientId
  list {
    ...ListTaskList
  }
  latestMessage {
    ...ListMessage
  }
}
    ${ListTaskListFragmentDoc}
${ListMessageFragmentDoc}`;
export const ListThreadFragmentDoc = gql`
    fragment ListThread on Thread {
  id
  subject
  lastMessageAt
  messageCount
  unread
  flagged
  hasAttachments
  unreadCount(folder: $inFolder, folderRole: $inRole)
  participants {
    ...Address
  }
  account {
    id
    name
    emailAddress
  }
  latestMessage(folder: $inFolder, folderRole: $inRole) {
    ...ListMessage
  }
}
    ${AddressFragmentDoc}
${ListMessageFragmentDoc}`;
export const TaskThreadFragmentDoc = gql`
    fragment TaskThread on TaskThread {
  id
  source
  reason
  confidence
  position
  createdAt
  appClientId
  thread {
    ...ListThread
  }
}
    ${ListThreadFragmentDoc}`;
export const TaskFragmentDoc = gql`
    fragment Task on Task {
  ...ListTask
  links {
    ...TaskThread
  }
}
    ${ListTaskFragmentDoc}
${TaskThreadFragmentDoc}`;
export const TaskChipFragmentDoc = gql`
    fragment TaskChip on Task {
  id
  title
  status
  list {
    id
    name
    color
  }
}
    `;
export const SenderAccountFragmentDoc = gql`
    fragment SenderAccount on MailAccount {
  id
  name
  emailAddress
  displayName
  canSend
  status
}
    `;
export const ThreadFragmentDoc = gql`
    fragment Thread on Thread {
  id
  subject
  lastMessageAt
  messageCount
  unread
  tasks {
    ...TaskChip
  }
  account {
    ...SenderAccount
  }
  messages {
    ...MessageHeader
  }
}
    ${TaskChipFragmentDoc}
${SenderAccountFragmentDoc}
${MessageHeaderFragmentDoc}`;
export const MessageStateFragmentDoc = gql`
    fragment MessageState on Message {
  id
  flags
  isRead
  isFlagged
  isAnswered
  syncState
  categories {
    ...CategoryChip
  }
  changes {
    ...MailChange
  }
  folder {
    id
    name
    role
  }
  thread {
    id
    unread
  }
}
    ${CategoryChipFragmentDoc}
${MailChangeFragmentDoc}`;
export const CreateMailAccountDocument = gql`
    mutation CreateMailAccount($input: CreateMailAccountInput!) {
  createMailAccount(input: $input) {
    ...MailAccount
  }
}
    ${MailAccountFragmentDoc}`;
export type CreateMailAccountMutationFn = Apollo.MutationFunction<CreateMailAccountMutation, CreateMailAccountMutationVariables>;

/**
 * __useCreateMailAccountMutation__
 *
 * To run a mutation, you first call `useCreateMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createMailAccountMutation, { data, loading, error }] = useCreateMailAccountMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateMailAccountMutation, CreateMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateMailAccountMutation, CreateMailAccountMutationVariables>(CreateMailAccountDocument, options);
      }
export type CreateMailAccountMutationHookResult = ReturnType<typeof useCreateMailAccountMutation>;
export type CreateMailAccountMutationResult = Apollo.MutationResult<CreateMailAccountMutation>;
export type CreateMailAccountMutationOptions = Apollo.BaseMutationOptions<CreateMailAccountMutation, CreateMailAccountMutationVariables>;
export const UpdateMailAccountDocument = gql`
    mutation UpdateMailAccount($input: UpdateMailAccountInput!) {
  updateMailAccount(input: $input) {
    ...MailAccount
  }
}
    ${MailAccountFragmentDoc}`;
export type UpdateMailAccountMutationFn = Apollo.MutationFunction<UpdateMailAccountMutation, UpdateMailAccountMutationVariables>;

/**
 * __useUpdateMailAccountMutation__
 *
 * To run a mutation, you first call `useUpdateMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateMailAccountMutation, { data, loading, error }] = useUpdateMailAccountMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateMailAccountMutation, UpdateMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateMailAccountMutation, UpdateMailAccountMutationVariables>(UpdateMailAccountDocument, options);
      }
export type UpdateMailAccountMutationHookResult = ReturnType<typeof useUpdateMailAccountMutation>;
export type UpdateMailAccountMutationResult = Apollo.MutationResult<UpdateMailAccountMutation>;
export type UpdateMailAccountMutationOptions = Apollo.BaseMutationOptions<UpdateMailAccountMutation, UpdateMailAccountMutationVariables>;
export const TestMailAccountDocument = gql`
    mutation TestMailAccount($id: ID!) {
  testMailAccount(id: $id) {
    ...ListMailAccount
  }
}
    ${ListMailAccountFragmentDoc}`;
export type TestMailAccountMutationFn = Apollo.MutationFunction<TestMailAccountMutation, TestMailAccountMutationVariables>;

/**
 * __useTestMailAccountMutation__
 *
 * To run a mutation, you first call `useTestMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useTestMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [testMailAccountMutation, { data, loading, error }] = useTestMailAccountMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useTestMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<TestMailAccountMutation, TestMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<TestMailAccountMutation, TestMailAccountMutationVariables>(TestMailAccountDocument, options);
      }
export type TestMailAccountMutationHookResult = ReturnType<typeof useTestMailAccountMutation>;
export type TestMailAccountMutationResult = Apollo.MutationResult<TestMailAccountMutation>;
export type TestMailAccountMutationOptions = Apollo.BaseMutationOptions<TestMailAccountMutation, TestMailAccountMutationVariables>;
export const DeleteMailAccountDocument = gql`
    mutation DeleteMailAccount($id: ID!) {
  deleteMailAccount(id: $id)
}
    `;
export type DeleteMailAccountMutationFn = Apollo.MutationFunction<DeleteMailAccountMutation, DeleteMailAccountMutationVariables>;

/**
 * __useDeleteMailAccountMutation__
 *
 * To run a mutation, you first call `useDeleteMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteMailAccountMutation, { data, loading, error }] = useDeleteMailAccountMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteMailAccountMutation, DeleteMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteMailAccountMutation, DeleteMailAccountMutationVariables>(DeleteMailAccountDocument, options);
      }
export type DeleteMailAccountMutationHookResult = ReturnType<typeof useDeleteMailAccountMutation>;
export type DeleteMailAccountMutationResult = Apollo.MutationResult<DeleteMailAccountMutation>;
export type DeleteMailAccountMutationOptions = Apollo.BaseMutationOptions<DeleteMailAccountMutation, DeleteMailAccountMutationVariables>;
export const ShareMailAccountDocument = gql`
    mutation ShareMailAccount($input: ShareMailAccountInput!) {
  shareMailAccount(input: $input) {
    ...MailAccount
  }
}
    ${MailAccountFragmentDoc}`;
export type ShareMailAccountMutationFn = Apollo.MutationFunction<ShareMailAccountMutation, ShareMailAccountMutationVariables>;

/**
 * __useShareMailAccountMutation__
 *
 * To run a mutation, you first call `useShareMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useShareMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [shareMailAccountMutation, { data, loading, error }] = useShareMailAccountMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useShareMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ShareMailAccountMutation, ShareMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ShareMailAccountMutation, ShareMailAccountMutationVariables>(ShareMailAccountDocument, options);
      }
export type ShareMailAccountMutationHookResult = ReturnType<typeof useShareMailAccountMutation>;
export type ShareMailAccountMutationResult = Apollo.MutationResult<ShareMailAccountMutation>;
export type ShareMailAccountMutationOptions = Apollo.BaseMutationOptions<ShareMailAccountMutation, ShareMailAccountMutationVariables>;
export const UpdateMailFolderDocument = gql`
    mutation UpdateMailFolder($input: UpdateMailFolderInput!) {
  updateMailFolder(input: $input) {
    ...MailFolder
  }
}
    ${MailFolderFragmentDoc}`;
export type UpdateMailFolderMutationFn = Apollo.MutationFunction<UpdateMailFolderMutation, UpdateMailFolderMutationVariables>;

/**
 * __useUpdateMailFolderMutation__
 *
 * To run a mutation, you first call `useUpdateMailFolderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateMailFolderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateMailFolderMutation, { data, loading, error }] = useUpdateMailFolderMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateMailFolderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateMailFolderMutation, UpdateMailFolderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateMailFolderMutation, UpdateMailFolderMutationVariables>(UpdateMailFolderDocument, options);
      }
export type UpdateMailFolderMutationHookResult = ReturnType<typeof useUpdateMailFolderMutation>;
export type UpdateMailFolderMutationResult = Apollo.MutationResult<UpdateMailFolderMutation>;
export type UpdateMailFolderMutationOptions = Apollo.BaseMutationOptions<UpdateMailFolderMutation, UpdateMailFolderMutationVariables>;
export const SyncMailAccountDocument = gql`
    mutation SyncMailAccount($id: ID!, $folders: [ID!]) {
  syncMailAccount(id: $id, folders: $folders) {
    created
    updated
    deleted
    folders
    more
    account {
      ...ListMailAccount
    }
  }
}
    ${ListMailAccountFragmentDoc}`;
export type SyncMailAccountMutationFn = Apollo.MutationFunction<SyncMailAccountMutation, SyncMailAccountMutationVariables>;

/**
 * __useSyncMailAccountMutation__
 *
 * To run a mutation, you first call `useSyncMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSyncMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [syncMailAccountMutation, { data, loading, error }] = useSyncMailAccountMutation({
 *   variables: {
 *      id: // value for 'id'
 *      folders: // value for 'folders'
 *   },
 * });
 */
export function useSyncMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SyncMailAccountMutation, SyncMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SyncMailAccountMutation, SyncMailAccountMutationVariables>(SyncMailAccountDocument, options);
      }
export type SyncMailAccountMutationHookResult = ReturnType<typeof useSyncMailAccountMutation>;
export type SyncMailAccountMutationResult = Apollo.MutationResult<SyncMailAccountMutation>;
export type SyncMailAccountMutationOptions = Apollo.BaseMutationOptions<SyncMailAccountMutation, SyncMailAccountMutationVariables>;
export const DeleteAnchorDocument = gql`
    mutation DeleteAnchor($id: ID!) {
  deleteAnchor(id: $id)
}
    `;
export type DeleteAnchorMutationFn = Apollo.MutationFunction<DeleteAnchorMutation, DeleteAnchorMutationVariables>;

/**
 * __useDeleteAnchorMutation__
 *
 * To run a mutation, you first call `useDeleteAnchorMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteAnchorMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteAnchorMutation, { data, loading, error }] = useDeleteAnchorMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteAnchorMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteAnchorMutation, DeleteAnchorMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteAnchorMutation, DeleteAnchorMutationVariables>(DeleteAnchorDocument, options);
      }
export type DeleteAnchorMutationHookResult = ReturnType<typeof useDeleteAnchorMutation>;
export type DeleteAnchorMutationResult = Apollo.MutationResult<DeleteAnchorMutation>;
export type DeleteAnchorMutationOptions = Apollo.BaseMutationOptions<DeleteAnchorMutation, DeleteAnchorMutationVariables>;
export const CreateCategoryDocument = gql`
    mutation CreateCategory($input: CreateCategoryInput!) {
  createCategory(input: $input) {
    ...Category
  }
}
    ${CategoryFragmentDoc}`;
export type CreateCategoryMutationFn = Apollo.MutationFunction<CreateCategoryMutation, CreateCategoryMutationVariables>;

/**
 * __useCreateCategoryMutation__
 *
 * To run a mutation, you first call `useCreateCategoryMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateCategoryMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createCategoryMutation, { data, loading, error }] = useCreateCategoryMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateCategoryMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateCategoryMutation, CreateCategoryMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateCategoryMutation, CreateCategoryMutationVariables>(CreateCategoryDocument, options);
      }
export type CreateCategoryMutationHookResult = ReturnType<typeof useCreateCategoryMutation>;
export type CreateCategoryMutationResult = Apollo.MutationResult<CreateCategoryMutation>;
export type CreateCategoryMutationOptions = Apollo.BaseMutationOptions<CreateCategoryMutation, CreateCategoryMutationVariables>;
export const UpdateCategoryDocument = gql`
    mutation UpdateCategory($input: UpdateCategoryInput!) {
  updateCategory(input: $input) {
    ...Category
  }
}
    ${CategoryFragmentDoc}`;
export type UpdateCategoryMutationFn = Apollo.MutationFunction<UpdateCategoryMutation, UpdateCategoryMutationVariables>;

/**
 * __useUpdateCategoryMutation__
 *
 * To run a mutation, you first call `useUpdateCategoryMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateCategoryMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateCategoryMutation, { data, loading, error }] = useUpdateCategoryMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateCategoryMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateCategoryMutation, UpdateCategoryMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateCategoryMutation, UpdateCategoryMutationVariables>(UpdateCategoryDocument, options);
      }
export type UpdateCategoryMutationHookResult = ReturnType<typeof useUpdateCategoryMutation>;
export type UpdateCategoryMutationResult = Apollo.MutationResult<UpdateCategoryMutation>;
export type UpdateCategoryMutationOptions = Apollo.BaseMutationOptions<UpdateCategoryMutation, UpdateCategoryMutationVariables>;
export const DeleteCategoryDocument = gql`
    mutation DeleteCategory($id: ID!, $removeKeywords: Boolean! = false) {
  deleteCategory(id: $id, removeKeywords: $removeKeywords)
}
    `;
export type DeleteCategoryMutationFn = Apollo.MutationFunction<DeleteCategoryMutation, DeleteCategoryMutationVariables>;

/**
 * __useDeleteCategoryMutation__
 *
 * To run a mutation, you first call `useDeleteCategoryMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteCategoryMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteCategoryMutation, { data, loading, error }] = useDeleteCategoryMutation({
 *   variables: {
 *      id: // value for 'id'
 *      removeKeywords: // value for 'removeKeywords'
 *   },
 * });
 */
export function useDeleteCategoryMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteCategoryMutation, DeleteCategoryMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteCategoryMutation, DeleteCategoryMutationVariables>(DeleteCategoryDocument, options);
      }
export type DeleteCategoryMutationHookResult = ReturnType<typeof useDeleteCategoryMutation>;
export type DeleteCategoryMutationResult = Apollo.MutationResult<DeleteCategoryMutation>;
export type DeleteCategoryMutationOptions = Apollo.BaseMutationOptions<DeleteCategoryMutation, DeleteCategoryMutationVariables>;
export const CategorizeMessagesDocument = gql`
    mutation CategorizeMessages($input: CategorizeMessagesInput!) {
  categorizeMessages(input: $input) {
    ...MessageState
  }
}
    ${MessageStateFragmentDoc}`;
export type CategorizeMessagesMutationFn = Apollo.MutationFunction<CategorizeMessagesMutation, CategorizeMessagesMutationVariables>;

/**
 * __useCategorizeMessagesMutation__
 *
 * To run a mutation, you first call `useCategorizeMessagesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCategorizeMessagesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [categorizeMessagesMutation, { data, loading, error }] = useCategorizeMessagesMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCategorizeMessagesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CategorizeMessagesMutation, CategorizeMessagesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CategorizeMessagesMutation, CategorizeMessagesMutationVariables>(CategorizeMessagesDocument, options);
      }
export type CategorizeMessagesMutationHookResult = ReturnType<typeof useCategorizeMessagesMutation>;
export type CategorizeMessagesMutationResult = Apollo.MutationResult<CategorizeMessagesMutation>;
export type CategorizeMessagesMutationOptions = Apollo.BaseMutationOptions<CategorizeMessagesMutation, CategorizeMessagesMutationVariables>;
export const PushMailChangesDocument = gql`
    mutation PushMailChanges($account: ID!) {
  pushMailChanges(account: $account) {
    pushed
    failed
    pending
    account {
      ...ListMailAccount
    }
  }
}
    ${ListMailAccountFragmentDoc}`;
export type PushMailChangesMutationFn = Apollo.MutationFunction<PushMailChangesMutation, PushMailChangesMutationVariables>;

/**
 * __usePushMailChangesMutation__
 *
 * To run a mutation, you first call `usePushMailChangesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePushMailChangesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pushMailChangesMutation, { data, loading, error }] = usePushMailChangesMutation({
 *   variables: {
 *      account: // value for 'account'
 *   },
 * });
 */
export function usePushMailChangesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PushMailChangesMutation, PushMailChangesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PushMailChangesMutation, PushMailChangesMutationVariables>(PushMailChangesDocument, options);
      }
export type PushMailChangesMutationHookResult = ReturnType<typeof usePushMailChangesMutation>;
export type PushMailChangesMutationResult = Apollo.MutationResult<PushMailChangesMutation>;
export type PushMailChangesMutationOptions = Apollo.BaseMutationOptions<PushMailChangesMutation, PushMailChangesMutationVariables>;
export const RetryMailChangesDocument = gql`
    mutation RetryMailChanges($changes: [ID!], $account: ID) {
  retryMailChanges(changes: $changes, account: $account) {
    ...MailChange
  }
}
    ${MailChangeFragmentDoc}`;
export type RetryMailChangesMutationFn = Apollo.MutationFunction<RetryMailChangesMutation, RetryMailChangesMutationVariables>;

/**
 * __useRetryMailChangesMutation__
 *
 * To run a mutation, you first call `useRetryMailChangesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRetryMailChangesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [retryMailChangesMutation, { data, loading, error }] = useRetryMailChangesMutation({
 *   variables: {
 *      changes: // value for 'changes'
 *      account: // value for 'account'
 *   },
 * });
 */
export function useRetryMailChangesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RetryMailChangesMutation, RetryMailChangesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RetryMailChangesMutation, RetryMailChangesMutationVariables>(RetryMailChangesDocument, options);
      }
export type RetryMailChangesMutationHookResult = ReturnType<typeof useRetryMailChangesMutation>;
export type RetryMailChangesMutationResult = Apollo.MutationResult<RetryMailChangesMutation>;
export type RetryMailChangesMutationOptions = Apollo.BaseMutationOptions<RetryMailChangesMutation, RetryMailChangesMutationVariables>;
export const PushAllMailChangesDocument = gql`
    mutation PushAllMailChanges($accounts: [ID!]) {
  pushAllMailChanges(accounts: $accounts) {
    pushed
    failed
    pending
    account {
      ...ListMailAccount
    }
  }
}
    ${ListMailAccountFragmentDoc}`;
export type PushAllMailChangesMutationFn = Apollo.MutationFunction<PushAllMailChangesMutation, PushAllMailChangesMutationVariables>;

/**
 * __usePushAllMailChangesMutation__
 *
 * To run a mutation, you first call `usePushAllMailChangesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePushAllMailChangesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [pushAllMailChangesMutation, { data, loading, error }] = usePushAllMailChangesMutation({
 *   variables: {
 *      accounts: // value for 'accounts'
 *   },
 * });
 */
export function usePushAllMailChangesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PushAllMailChangesMutation, PushAllMailChangesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PushAllMailChangesMutation, PushAllMailChangesMutationVariables>(PushAllMailChangesDocument, options);
      }
export type PushAllMailChangesMutationHookResult = ReturnType<typeof usePushAllMailChangesMutation>;
export type PushAllMailChangesMutationResult = Apollo.MutationResult<PushAllMailChangesMutation>;
export type PushAllMailChangesMutationOptions = Apollo.BaseMutationOptions<PushAllMailChangesMutation, PushAllMailChangesMutationVariables>;
export const UndoMailChangesDocument = gql`
    mutation UndoMailChanges($input: UndoMailChangesInput!) {
  undoMailChanges(input: $input) {
    ...MessageState
  }
}
    ${MessageStateFragmentDoc}`;
export type UndoMailChangesMutationFn = Apollo.MutationFunction<UndoMailChangesMutation, UndoMailChangesMutationVariables>;

/**
 * __useUndoMailChangesMutation__
 *
 * To run a mutation, you first call `useUndoMailChangesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUndoMailChangesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [undoMailChangesMutation, { data, loading, error }] = useUndoMailChangesMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUndoMailChangesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UndoMailChangesMutation, UndoMailChangesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UndoMailChangesMutation, UndoMailChangesMutationVariables>(UndoMailChangesDocument, options);
      }
export type UndoMailChangesMutationHookResult = ReturnType<typeof useUndoMailChangesMutation>;
export type UndoMailChangesMutationResult = Apollo.MutationResult<UndoMailChangesMutation>;
export type UndoMailChangesMutationOptions = Apollo.BaseMutationOptions<UndoMailChangesMutation, UndoMailChangesMutationVariables>;
export const RevertMessagesToServerDocument = gql`
    mutation RevertMessagesToServer($messages: [ID!]!) {
  revertMessagesToServer(messages: $messages) {
    ...MessageState
  }
}
    ${MessageStateFragmentDoc}`;
export type RevertMessagesToServerMutationFn = Apollo.MutationFunction<RevertMessagesToServerMutation, RevertMessagesToServerMutationVariables>;

/**
 * __useRevertMessagesToServerMutation__
 *
 * To run a mutation, you first call `useRevertMessagesToServerMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRevertMessagesToServerMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [revertMessagesToServerMutation, { data, loading, error }] = useRevertMessagesToServerMutation({
 *   variables: {
 *      messages: // value for 'messages'
 *   },
 * });
 */
export function useRevertMessagesToServerMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RevertMessagesToServerMutation, RevertMessagesToServerMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RevertMessagesToServerMutation, RevertMessagesToServerMutationVariables>(RevertMessagesToServerDocument, options);
      }
export type RevertMessagesToServerMutationHookResult = ReturnType<typeof useRevertMessagesToServerMutation>;
export type RevertMessagesToServerMutationResult = Apollo.MutationResult<RevertMessagesToServerMutation>;
export type RevertMessagesToServerMutationOptions = Apollo.BaseMutationOptions<RevertMessagesToServerMutation, RevertMessagesToServerMutationVariables>;
export const RequestBigfileUploadDocument = gql`
    mutation RequestBigfileUpload($input: RequestBigFileUploadInput!) {
  requestBigfileUpload(input: $input) {
    ...BigFileUploadGrant
  }
}
    ${BigFileUploadGrantFragmentDoc}`;
export type RequestBigfileUploadMutationFn = Apollo.MutationFunction<RequestBigfileUploadMutation, RequestBigfileUploadMutationVariables>;

/**
 * __useRequestBigfileUploadMutation__
 *
 * To run a mutation, you first call `useRequestBigfileUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRequestBigfileUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [requestBigfileUploadMutation, { data, loading, error }] = useRequestBigfileUploadMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useRequestBigfileUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RequestBigfileUploadMutation, RequestBigfileUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RequestBigfileUploadMutation, RequestBigfileUploadMutationVariables>(RequestBigfileUploadDocument, options);
      }
export type RequestBigfileUploadMutationHookResult = ReturnType<typeof useRequestBigfileUploadMutation>;
export type RequestBigfileUploadMutationResult = Apollo.MutationResult<RequestBigfileUploadMutation>;
export type RequestBigfileUploadMutationOptions = Apollo.BaseMutationOptions<RequestBigfileUploadMutation, RequestBigfileUploadMutationVariables>;
export const FinishBigfileUploadDocument = gql`
    mutation FinishBigfileUpload($input: FinishBigFileUploadInput!) {
  finishBigfileUpload(input: $input) {
    id
    originalFileName
    sizeBytes
  }
}
    `;
export type FinishBigfileUploadMutationFn = Apollo.MutationFunction<FinishBigfileUploadMutation, FinishBigfileUploadMutationVariables>;

/**
 * __useFinishBigfileUploadMutation__
 *
 * To run a mutation, you first call `useFinishBigfileUploadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useFinishBigfileUploadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [finishBigfileUploadMutation, { data, loading, error }] = useFinishBigfileUploadMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useFinishBigfileUploadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<FinishBigfileUploadMutation, FinishBigfileUploadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<FinishBigfileUploadMutation, FinishBigfileUploadMutationVariables>(FinishBigfileUploadDocument, options);
      }
export type FinishBigfileUploadMutationHookResult = ReturnType<typeof useFinishBigfileUploadMutation>;
export type FinishBigfileUploadMutationResult = Apollo.MutationResult<FinishBigfileUploadMutation>;
export type FinishBigfileUploadMutationOptions = Apollo.BaseMutationOptions<FinishBigfileUploadMutation, FinishBigfileUploadMutationVariables>;
export const RestoreKuvertTrashDocument = gql`
    mutation RestoreKuvertTrash($id: ID!) {
  restoreTrash(id: $id)
}
    `;
export type RestoreKuvertTrashMutationFn = Apollo.MutationFunction<RestoreKuvertTrashMutation, RestoreKuvertTrashMutationVariables>;

/**
 * __useRestoreKuvertTrashMutation__
 *
 * To run a mutation, you first call `useRestoreKuvertTrashMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRestoreKuvertTrashMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [restoreKuvertTrashMutation, { data, loading, error }] = useRestoreKuvertTrashMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useRestoreKuvertTrashMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RestoreKuvertTrashMutation, RestoreKuvertTrashMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RestoreKuvertTrashMutation, RestoreKuvertTrashMutationVariables>(RestoreKuvertTrashDocument, options);
      }
export type RestoreKuvertTrashMutationHookResult = ReturnType<typeof useRestoreKuvertTrashMutation>;
export type RestoreKuvertTrashMutationResult = Apollo.MutationResult<RestoreKuvertTrashMutation>;
export type RestoreKuvertTrashMutationOptions = Apollo.BaseMutationOptions<RestoreKuvertTrashMutation, RestoreKuvertTrashMutationVariables>;
export const PurgeKuvertTrashDocument = gql`
    mutation PurgeKuvertTrash($id: ID!) {
  purgeTrash(id: $id)
}
    `;
export type PurgeKuvertTrashMutationFn = Apollo.MutationFunction<PurgeKuvertTrashMutation, PurgeKuvertTrashMutationVariables>;

/**
 * __usePurgeKuvertTrashMutation__
 *
 * To run a mutation, you first call `usePurgeKuvertTrashMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `usePurgeKuvertTrashMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [purgeKuvertTrashMutation, { data, loading, error }] = usePurgeKuvertTrashMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function usePurgeKuvertTrashMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<PurgeKuvertTrashMutation, PurgeKuvertTrashMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<PurgeKuvertTrashMutation, PurgeKuvertTrashMutationVariables>(PurgeKuvertTrashDocument, options);
      }
export type PurgeKuvertTrashMutationHookResult = ReturnType<typeof usePurgeKuvertTrashMutation>;
export type PurgeKuvertTrashMutationResult = Apollo.MutationResult<PurgeKuvertTrashMutation>;
export type PurgeKuvertTrashMutationOptions = Apollo.BaseMutationOptions<PurgeKuvertTrashMutation, PurgeKuvertTrashMutationVariables>;
export const RetireMailAccountDocument = gql`
    mutation RetireMailAccount($id: ID!, $reason: String! = "") {
  retireMailAccount(id: $id, reason: $reason) {
    ...MailAccount
  }
}
    ${MailAccountFragmentDoc}`;
export type RetireMailAccountMutationFn = Apollo.MutationFunction<RetireMailAccountMutation, RetireMailAccountMutationVariables>;

/**
 * __useRetireMailAccountMutation__
 *
 * To run a mutation, you first call `useRetireMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useRetireMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [retireMailAccountMutation, { data, loading, error }] = useRetireMailAccountMutation({
 *   variables: {
 *      id: // value for 'id'
 *      reason: // value for 'reason'
 *   },
 * });
 */
export function useRetireMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<RetireMailAccountMutation, RetireMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<RetireMailAccountMutation, RetireMailAccountMutationVariables>(RetireMailAccountDocument, options);
      }
export type RetireMailAccountMutationHookResult = ReturnType<typeof useRetireMailAccountMutation>;
export type RetireMailAccountMutationResult = Apollo.MutationResult<RetireMailAccountMutation>;
export type RetireMailAccountMutationOptions = Apollo.BaseMutationOptions<RetireMailAccountMutation, RetireMailAccountMutationVariables>;
export const ReinstateMailAccountDocument = gql`
    mutation ReinstateMailAccount($id: ID!) {
  reinstateMailAccount(id: $id) {
    ...MailAccount
  }
}
    ${MailAccountFragmentDoc}`;
export type ReinstateMailAccountMutationFn = Apollo.MutationFunction<ReinstateMailAccountMutation, ReinstateMailAccountMutationVariables>;

/**
 * __useReinstateMailAccountMutation__
 *
 * To run a mutation, you first call `useReinstateMailAccountMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useReinstateMailAccountMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [reinstateMailAccountMutation, { data, loading, error }] = useReinstateMailAccountMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useReinstateMailAccountMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ReinstateMailAccountMutation, ReinstateMailAccountMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ReinstateMailAccountMutation, ReinstateMailAccountMutationVariables>(ReinstateMailAccountDocument, options);
      }
export type ReinstateMailAccountMutationHookResult = ReturnType<typeof useReinstateMailAccountMutation>;
export type ReinstateMailAccountMutationResult = Apollo.MutationResult<ReinstateMailAccountMutation>;
export type ReinstateMailAccountMutationOptions = Apollo.BaseMutationOptions<ReinstateMailAccountMutation, ReinstateMailAccountMutationVariables>;
export const SetMessageFlagsDocument = gql`
    mutation SetMessageFlags($input: SetMessageFlagsInput!) {
  setMessageFlags(input: $input) {
    ...MessageState
  }
}
    ${MessageStateFragmentDoc}`;
export type SetMessageFlagsMutationFn = Apollo.MutationFunction<SetMessageFlagsMutation, SetMessageFlagsMutationVariables>;

/**
 * __useSetMessageFlagsMutation__
 *
 * To run a mutation, you first call `useSetMessageFlagsMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSetMessageFlagsMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [setMessageFlagsMutation, { data, loading, error }] = useSetMessageFlagsMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useSetMessageFlagsMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SetMessageFlagsMutation, SetMessageFlagsMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SetMessageFlagsMutation, SetMessageFlagsMutationVariables>(SetMessageFlagsDocument, options);
      }
export type SetMessageFlagsMutationHookResult = ReturnType<typeof useSetMessageFlagsMutation>;
export type SetMessageFlagsMutationResult = Apollo.MutationResult<SetMessageFlagsMutation>;
export type SetMessageFlagsMutationOptions = Apollo.BaseMutationOptions<SetMessageFlagsMutation, SetMessageFlagsMutationVariables>;
export const MarkMessagesReadDocument = gql`
    mutation MarkMessagesRead($input: MarkMessagesInput!) {
  markMessagesRead(input: $input) {
    ...MessageState
  }
}
    ${MessageStateFragmentDoc}`;
export type MarkMessagesReadMutationFn = Apollo.MutationFunction<MarkMessagesReadMutation, MarkMessagesReadMutationVariables>;

/**
 * __useMarkMessagesReadMutation__
 *
 * To run a mutation, you first call `useMarkMessagesReadMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useMarkMessagesReadMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [markMessagesReadMutation, { data, loading, error }] = useMarkMessagesReadMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useMarkMessagesReadMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<MarkMessagesReadMutation, MarkMessagesReadMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<MarkMessagesReadMutation, MarkMessagesReadMutationVariables>(MarkMessagesReadDocument, options);
      }
export type MarkMessagesReadMutationHookResult = ReturnType<typeof useMarkMessagesReadMutation>;
export type MarkMessagesReadMutationResult = Apollo.MutationResult<MarkMessagesReadMutation>;
export type MarkMessagesReadMutationOptions = Apollo.BaseMutationOptions<MarkMessagesReadMutation, MarkMessagesReadMutationVariables>;
export const MoveMessagesDocument = gql`
    mutation MoveMessages($input: MoveMessagesInput!) {
  moveMessages(input: $input) {
    ...MessageState
  }
}
    ${MessageStateFragmentDoc}`;
export type MoveMessagesMutationFn = Apollo.MutationFunction<MoveMessagesMutation, MoveMessagesMutationVariables>;

/**
 * __useMoveMessagesMutation__
 *
 * To run a mutation, you first call `useMoveMessagesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useMoveMessagesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [moveMessagesMutation, { data, loading, error }] = useMoveMessagesMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useMoveMessagesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<MoveMessagesMutation, MoveMessagesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<MoveMessagesMutation, MoveMessagesMutationVariables>(MoveMessagesDocument, options);
      }
export type MoveMessagesMutationHookResult = ReturnType<typeof useMoveMessagesMutation>;
export type MoveMessagesMutationResult = Apollo.MutationResult<MoveMessagesMutation>;
export type MoveMessagesMutationOptions = Apollo.BaseMutationOptions<MoveMessagesMutation, MoveMessagesMutationVariables>;
export const DeleteMessagesDocument = gql`
    mutation DeleteMessages($input: DeleteMessagesInput!) {
  deleteMessages(input: $input) {
    deleted
  }
}
    `;
export type DeleteMessagesMutationFn = Apollo.MutationFunction<DeleteMessagesMutation, DeleteMessagesMutationVariables>;

/**
 * __useDeleteMessagesMutation__
 *
 * To run a mutation, you first call `useDeleteMessagesMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteMessagesMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteMessagesMutation, { data, loading, error }] = useDeleteMessagesMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useDeleteMessagesMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteMessagesMutation, DeleteMessagesMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteMessagesMutation, DeleteMessagesMutationVariables>(DeleteMessagesDocument, options);
      }
export type DeleteMessagesMutationHookResult = ReturnType<typeof useDeleteMessagesMutation>;
export type DeleteMessagesMutationResult = Apollo.MutationResult<DeleteMessagesMutation>;
export type DeleteMessagesMutationOptions = Apollo.BaseMutationOptions<DeleteMessagesMutation, DeleteMessagesMutationVariables>;
export const SendMessageDocument = gql`
    mutation SendMessage($input: SendMessageInput!) {
  sendMessage(input: $input) {
    ...OutgoingMessage
  }
}
    ${OutgoingMessageFragmentDoc}`;
export type SendMessageMutationFn = Apollo.MutationFunction<SendMessageMutation, SendMessageMutationVariables>;

/**
 * __useSendMessageMutation__
 *
 * To run a mutation, you first call `useSendMessageMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSendMessageMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [sendMessageMutation, { data, loading, error }] = useSendMessageMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useSendMessageMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SendMessageMutation, SendMessageMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SendMessageMutation, SendMessageMutationVariables>(SendMessageDocument, options);
      }
export type SendMessageMutationHookResult = ReturnType<typeof useSendMessageMutation>;
export type SendMessageMutationResult = Apollo.MutationResult<SendMessageMutation>;
export type SendMessageMutationOptions = Apollo.BaseMutationOptions<SendMessageMutation, SendMessageMutationVariables>;
export const StartOAuthLinkDocument = gql`
    mutation StartOAuthLink($input: StartOAuthLinkInput!) {
  startOAuthLink(input: $input) {
    ...AuthSession
  }
}
    ${AuthSessionFragmentDoc}`;
export type StartOAuthLinkMutationFn = Apollo.MutationFunction<StartOAuthLinkMutation, StartOAuthLinkMutationVariables>;

/**
 * __useStartOAuthLinkMutation__
 *
 * To run a mutation, you first call `useStartOAuthLinkMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useStartOAuthLinkMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [startOAuthLinkMutation, { data, loading, error }] = useStartOAuthLinkMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useStartOAuthLinkMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<StartOAuthLinkMutation, StartOAuthLinkMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<StartOAuthLinkMutation, StartOAuthLinkMutationVariables>(StartOAuthLinkDocument, options);
      }
export type StartOAuthLinkMutationHookResult = ReturnType<typeof useStartOAuthLinkMutation>;
export type StartOAuthLinkMutationResult = Apollo.MutationResult<StartOAuthLinkMutation>;
export type StartOAuthLinkMutationOptions = Apollo.BaseMutationOptions<StartOAuthLinkMutation, StartOAuthLinkMutationVariables>;
export const CompleteAuthDocument = gql`
    mutation CompleteAuth($input: CompleteAuthInput!) {
  completeAuth(input: $input) {
    ...AuthSession
  }
}
    ${AuthSessionFragmentDoc}`;
export type CompleteAuthMutationFn = Apollo.MutationFunction<CompleteAuthMutation, CompleteAuthMutationVariables>;

/**
 * __useCompleteAuthMutation__
 *
 * To run a mutation, you first call `useCompleteAuthMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCompleteAuthMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [completeAuthMutation, { data, loading, error }] = useCompleteAuthMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCompleteAuthMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CompleteAuthMutation, CompleteAuthMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CompleteAuthMutation, CompleteAuthMutationVariables>(CompleteAuthDocument, options);
      }
export type CompleteAuthMutationHookResult = ReturnType<typeof useCompleteAuthMutation>;
export type CompleteAuthMutationResult = Apollo.MutationResult<CompleteAuthMutation>;
export type CompleteAuthMutationOptions = Apollo.BaseMutationOptions<CompleteAuthMutation, CompleteAuthMutationVariables>;
export const ResumeAuthDocument = gql`
    mutation ResumeAuth($state: String!) {
  resumeAuth(state: $state) {
    ...AuthSession
  }
}
    ${AuthSessionFragmentDoc}`;
export type ResumeAuthMutationFn = Apollo.MutationFunction<ResumeAuthMutation, ResumeAuthMutationVariables>;

/**
 * __useResumeAuthMutation__
 *
 * To run a mutation, you first call `useResumeAuthMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useResumeAuthMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [resumeAuthMutation, { data, loading, error }] = useResumeAuthMutation({
 *   variables: {
 *      state: // value for 'state'
 *   },
 * });
 */
export function useResumeAuthMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<ResumeAuthMutation, ResumeAuthMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<ResumeAuthMutation, ResumeAuthMutationVariables>(ResumeAuthDocument, options);
      }
export type ResumeAuthMutationHookResult = ReturnType<typeof useResumeAuthMutation>;
export type ResumeAuthMutationResult = Apollo.MutationResult<ResumeAuthMutation>;
export type ResumeAuthMutationOptions = Apollo.BaseMutationOptions<ResumeAuthMutation, ResumeAuthMutationVariables>;
export const CancelAuthDocument = gql`
    mutation CancelAuth($state: String!) {
  cancelAuth(state: $state) {
    ...AuthSession
  }
}
    ${AuthSessionFragmentDoc}`;
export type CancelAuthMutationFn = Apollo.MutationFunction<CancelAuthMutation, CancelAuthMutationVariables>;

/**
 * __useCancelAuthMutation__
 *
 * To run a mutation, you first call `useCancelAuthMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCancelAuthMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [cancelAuthMutation, { data, loading, error }] = useCancelAuthMutation({
 *   variables: {
 *      state: // value for 'state'
 *   },
 * });
 */
export function useCancelAuthMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CancelAuthMutation, CancelAuthMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CancelAuthMutation, CancelAuthMutationVariables>(CancelAuthDocument, options);
      }
export type CancelAuthMutationHookResult = ReturnType<typeof useCancelAuthMutation>;
export type CancelAuthMutationResult = Apollo.MutationResult<CancelAuthMutation>;
export type CancelAuthMutationOptions = Apollo.BaseMutationOptions<CancelAuthMutation, CancelAuthMutationVariables>;
export const CreateOAuthProviderDocument = gql`
    mutation CreateOAuthProvider($input: CreateOAuthProviderInput!) {
  createOAuthProvider(input: $input) {
    ...MailProvider
  }
}
    ${MailProviderFragmentDoc}`;
export type CreateOAuthProviderMutationFn = Apollo.MutationFunction<CreateOAuthProviderMutation, CreateOAuthProviderMutationVariables>;

/**
 * __useCreateOAuthProviderMutation__
 *
 * To run a mutation, you first call `useCreateOAuthProviderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateOAuthProviderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createOAuthProviderMutation, { data, loading, error }] = useCreateOAuthProviderMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateOAuthProviderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateOAuthProviderMutation, CreateOAuthProviderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateOAuthProviderMutation, CreateOAuthProviderMutationVariables>(CreateOAuthProviderDocument, options);
      }
export type CreateOAuthProviderMutationHookResult = ReturnType<typeof useCreateOAuthProviderMutation>;
export type CreateOAuthProviderMutationResult = Apollo.MutationResult<CreateOAuthProviderMutation>;
export type CreateOAuthProviderMutationOptions = Apollo.BaseMutationOptions<CreateOAuthProviderMutation, CreateOAuthProviderMutationVariables>;
export const UpdateOAuthProviderDocument = gql`
    mutation UpdateOAuthProvider($input: UpdateOAuthProviderInput!) {
  updateOAuthProvider(input: $input) {
    ...MailProvider
  }
}
    ${MailProviderFragmentDoc}`;
export type UpdateOAuthProviderMutationFn = Apollo.MutationFunction<UpdateOAuthProviderMutation, UpdateOAuthProviderMutationVariables>;

/**
 * __useUpdateOAuthProviderMutation__
 *
 * To run a mutation, you first call `useUpdateOAuthProviderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateOAuthProviderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateOAuthProviderMutation, { data, loading, error }] = useUpdateOAuthProviderMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateOAuthProviderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateOAuthProviderMutation, UpdateOAuthProviderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateOAuthProviderMutation, UpdateOAuthProviderMutationVariables>(UpdateOAuthProviderDocument, options);
      }
export type UpdateOAuthProviderMutationHookResult = ReturnType<typeof useUpdateOAuthProviderMutation>;
export type UpdateOAuthProviderMutationResult = Apollo.MutationResult<UpdateOAuthProviderMutation>;
export type UpdateOAuthProviderMutationOptions = Apollo.BaseMutationOptions<UpdateOAuthProviderMutation, UpdateOAuthProviderMutationVariables>;
export const CreateServerProviderDocument = gql`
    mutation CreateServerProvider($input: CreateServerProviderInput!) {
  createServerProvider(input: $input) {
    ...MailProvider
  }
}
    ${MailProviderFragmentDoc}`;
export type CreateServerProviderMutationFn = Apollo.MutationFunction<CreateServerProviderMutation, CreateServerProviderMutationVariables>;

/**
 * __useCreateServerProviderMutation__
 *
 * To run a mutation, you first call `useCreateServerProviderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateServerProviderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createServerProviderMutation, { data, loading, error }] = useCreateServerProviderMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateServerProviderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateServerProviderMutation, CreateServerProviderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateServerProviderMutation, CreateServerProviderMutationVariables>(CreateServerProviderDocument, options);
      }
export type CreateServerProviderMutationHookResult = ReturnType<typeof useCreateServerProviderMutation>;
export type CreateServerProviderMutationResult = Apollo.MutationResult<CreateServerProviderMutation>;
export type CreateServerProviderMutationOptions = Apollo.BaseMutationOptions<CreateServerProviderMutation, CreateServerProviderMutationVariables>;
export const UpdateServerProviderDocument = gql`
    mutation UpdateServerProvider($input: UpdateServerProviderInput!) {
  updateServerProvider(input: $input) {
    ...MailProvider
  }
}
    ${MailProviderFragmentDoc}`;
export type UpdateServerProviderMutationFn = Apollo.MutationFunction<UpdateServerProviderMutation, UpdateServerProviderMutationVariables>;

/**
 * __useUpdateServerProviderMutation__
 *
 * To run a mutation, you first call `useUpdateServerProviderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateServerProviderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateServerProviderMutation, { data, loading, error }] = useUpdateServerProviderMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateServerProviderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateServerProviderMutation, UpdateServerProviderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateServerProviderMutation, UpdateServerProviderMutationVariables>(UpdateServerProviderDocument, options);
      }
export type UpdateServerProviderMutationHookResult = ReturnType<typeof useUpdateServerProviderMutation>;
export type UpdateServerProviderMutationResult = Apollo.MutationResult<UpdateServerProviderMutation>;
export type UpdateServerProviderMutationOptions = Apollo.BaseMutationOptions<UpdateServerProviderMutation, UpdateServerProviderMutationVariables>;
export const UpdateProviderDocument = gql`
    mutation UpdateProvider($input: UpdateProviderInput!) {
  updateProvider(input: $input) {
    ...MailProvider
  }
}
    ${MailProviderFragmentDoc}`;
export type UpdateProviderMutationFn = Apollo.MutationFunction<UpdateProviderMutation, UpdateProviderMutationVariables>;

/**
 * __useUpdateProviderMutation__
 *
 * To run a mutation, you first call `useUpdateProviderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateProviderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateProviderMutation, { data, loading, error }] = useUpdateProviderMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateProviderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateProviderMutation, UpdateProviderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateProviderMutation, UpdateProviderMutationVariables>(UpdateProviderDocument, options);
      }
export type UpdateProviderMutationHookResult = ReturnType<typeof useUpdateProviderMutation>;
export type UpdateProviderMutationResult = Apollo.MutationResult<UpdateProviderMutation>;
export type UpdateProviderMutationOptions = Apollo.BaseMutationOptions<UpdateProviderMutation, UpdateProviderMutationVariables>;
export const DeleteProviderDocument = gql`
    mutation DeleteProvider($id: ID!) {
  deleteProvider(id: $id)
}
    `;
export type DeleteProviderMutationFn = Apollo.MutationFunction<DeleteProviderMutation, DeleteProviderMutationVariables>;

/**
 * __useDeleteProviderMutation__
 *
 * To run a mutation, you first call `useDeleteProviderMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteProviderMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteProviderMutation, { data, loading, error }] = useDeleteProviderMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteProviderMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteProviderMutation, DeleteProviderMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteProviderMutation, DeleteProviderMutationVariables>(DeleteProviderDocument, options);
      }
export type DeleteProviderMutationHookResult = ReturnType<typeof useDeleteProviderMutation>;
export type DeleteProviderMutationResult = Apollo.MutationResult<DeleteProviderMutation>;
export type DeleteProviderMutationOptions = Apollo.BaseMutationOptions<DeleteProviderMutation, DeleteProviderMutationVariables>;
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
export const CreateTaskDocument = gql`
    mutation CreateTask($input: CreateTaskInput!) {
  createTask(input: $input) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export type CreateTaskMutationFn = Apollo.MutationFunction<CreateTaskMutation, CreateTaskMutationVariables>;

/**
 * __useCreateTaskMutation__
 *
 * To run a mutation, you first call `useCreateTaskMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateTaskMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createTaskMutation, { data, loading, error }] = useCreateTaskMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateTaskMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateTaskMutation, CreateTaskMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateTaskMutation, CreateTaskMutationVariables>(CreateTaskDocument, options);
      }
export type CreateTaskMutationHookResult = ReturnType<typeof useCreateTaskMutation>;
export type CreateTaskMutationResult = Apollo.MutationResult<CreateTaskMutation>;
export type CreateTaskMutationOptions = Apollo.BaseMutationOptions<CreateTaskMutation, CreateTaskMutationVariables>;
export const UpdateTaskDocument = gql`
    mutation UpdateTask($input: UpdateTaskInput!) {
  updateTask(input: $input) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export type UpdateTaskMutationFn = Apollo.MutationFunction<UpdateTaskMutation, UpdateTaskMutationVariables>;

/**
 * __useUpdateTaskMutation__
 *
 * To run a mutation, you first call `useUpdateTaskMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateTaskMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateTaskMutation, { data, loading, error }] = useUpdateTaskMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateTaskMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateTaskMutation, UpdateTaskMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateTaskMutation, UpdateTaskMutationVariables>(UpdateTaskDocument, options);
      }
export type UpdateTaskMutationHookResult = ReturnType<typeof useUpdateTaskMutation>;
export type UpdateTaskMutationResult = Apollo.MutationResult<UpdateTaskMutation>;
export type UpdateTaskMutationOptions = Apollo.BaseMutationOptions<UpdateTaskMutation, UpdateTaskMutationVariables>;
export const DeleteTaskDocument = gql`
    mutation DeleteTask($id: ID!) {
  deleteTask(id: $id)
}
    `;
export type DeleteTaskMutationFn = Apollo.MutationFunction<DeleteTaskMutation, DeleteTaskMutationVariables>;

/**
 * __useDeleteTaskMutation__
 *
 * To run a mutation, you first call `useDeleteTaskMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteTaskMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteTaskMutation, { data, loading, error }] = useDeleteTaskMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteTaskMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteTaskMutation, DeleteTaskMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteTaskMutation, DeleteTaskMutationVariables>(DeleteTaskDocument, options);
      }
export type DeleteTaskMutationHookResult = ReturnType<typeof useDeleteTaskMutation>;
export type DeleteTaskMutationResult = Apollo.MutationResult<DeleteTaskMutation>;
export type DeleteTaskMutationOptions = Apollo.BaseMutationOptions<DeleteTaskMutation, DeleteTaskMutationVariables>;
export const SetTaskStatusDocument = gql`
    mutation SetTaskStatus($input: SetTaskStatusInput!) {
  setTaskStatus(input: $input) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export type SetTaskStatusMutationFn = Apollo.MutationFunction<SetTaskStatusMutation, SetTaskStatusMutationVariables>;

/**
 * __useSetTaskStatusMutation__
 *
 * To run a mutation, you first call `useSetTaskStatusMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSetTaskStatusMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [setTaskStatusMutation, { data, loading, error }] = useSetTaskStatusMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useSetTaskStatusMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SetTaskStatusMutation, SetTaskStatusMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SetTaskStatusMutation, SetTaskStatusMutationVariables>(SetTaskStatusDocument, options);
      }
export type SetTaskStatusMutationHookResult = ReturnType<typeof useSetTaskStatusMutation>;
export type SetTaskStatusMutationResult = Apollo.MutationResult<SetTaskStatusMutation>;
export type SetTaskStatusMutationOptions = Apollo.BaseMutationOptions<SetTaskStatusMutation, SetTaskStatusMutationVariables>;
export const SnoozeTasksDocument = gql`
    mutation SnoozeTasks($input: SnoozeTasksInput!) {
  snoozeTasks(input: $input) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export type SnoozeTasksMutationFn = Apollo.MutationFunction<SnoozeTasksMutation, SnoozeTasksMutationVariables>;

/**
 * __useSnoozeTasksMutation__
 *
 * To run a mutation, you first call `useSnoozeTasksMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useSnoozeTasksMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [snoozeTasksMutation, { data, loading, error }] = useSnoozeTasksMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useSnoozeTasksMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<SnoozeTasksMutation, SnoozeTasksMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<SnoozeTasksMutation, SnoozeTasksMutationVariables>(SnoozeTasksDocument, options);
      }
export type SnoozeTasksMutationHookResult = ReturnType<typeof useSnoozeTasksMutation>;
export type SnoozeTasksMutationResult = Apollo.MutationResult<SnoozeTasksMutation>;
export type SnoozeTasksMutationOptions = Apollo.BaseMutationOptions<SnoozeTasksMutation, SnoozeTasksMutationVariables>;
export const LinkThreadsDocument = gql`
    mutation LinkThreads($input: LinkThreadsInput!) {
  linkThreads(input: $input) {
    id
    task {
      id
      threadCount
      unreadCount
    }
    thread {
      id
      tasks {
        ...TaskChip
      }
    }
  }
}
    ${TaskChipFragmentDoc}`;
export type LinkThreadsMutationFn = Apollo.MutationFunction<LinkThreadsMutation, LinkThreadsMutationVariables>;

/**
 * __useLinkThreadsMutation__
 *
 * To run a mutation, you first call `useLinkThreadsMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useLinkThreadsMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [linkThreadsMutation, { data, loading, error }] = useLinkThreadsMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useLinkThreadsMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<LinkThreadsMutation, LinkThreadsMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<LinkThreadsMutation, LinkThreadsMutationVariables>(LinkThreadsDocument, options);
      }
export type LinkThreadsMutationHookResult = ReturnType<typeof useLinkThreadsMutation>;
export type LinkThreadsMutationResult = Apollo.MutationResult<LinkThreadsMutation>;
export type LinkThreadsMutationOptions = Apollo.BaseMutationOptions<LinkThreadsMutation, LinkThreadsMutationVariables>;
export const UnlinkThreadsDocument = gql`
    mutation UnlinkThreads($input: UnlinkThreadsInput!) {
  unlinkThreads(input: $input) {
    ...ListTask
  }
}
    ${ListTaskFragmentDoc}`;
export type UnlinkThreadsMutationFn = Apollo.MutationFunction<UnlinkThreadsMutation, UnlinkThreadsMutationVariables>;

/**
 * __useUnlinkThreadsMutation__
 *
 * To run a mutation, you first call `useUnlinkThreadsMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUnlinkThreadsMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [unlinkThreadsMutation, { data, loading, error }] = useUnlinkThreadsMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUnlinkThreadsMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UnlinkThreadsMutation, UnlinkThreadsMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UnlinkThreadsMutation, UnlinkThreadsMutationVariables>(UnlinkThreadsDocument, options);
      }
export type UnlinkThreadsMutationHookResult = ReturnType<typeof useUnlinkThreadsMutation>;
export type UnlinkThreadsMutationResult = Apollo.MutationResult<UnlinkThreadsMutation>;
export type UnlinkThreadsMutationOptions = Apollo.BaseMutationOptions<UnlinkThreadsMutation, UnlinkThreadsMutationVariables>;
export const CreateTaskListDocument = gql`
    mutation CreateTaskList($input: CreateTaskListInput!) {
  createTaskList(input: $input) {
    ...ListTaskList
  }
}
    ${ListTaskListFragmentDoc}`;
export type CreateTaskListMutationFn = Apollo.MutationFunction<CreateTaskListMutation, CreateTaskListMutationVariables>;

/**
 * __useCreateTaskListMutation__
 *
 * To run a mutation, you first call `useCreateTaskListMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useCreateTaskListMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [createTaskListMutation, { data, loading, error }] = useCreateTaskListMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useCreateTaskListMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<CreateTaskListMutation, CreateTaskListMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<CreateTaskListMutation, CreateTaskListMutationVariables>(CreateTaskListDocument, options);
      }
export type CreateTaskListMutationHookResult = ReturnType<typeof useCreateTaskListMutation>;
export type CreateTaskListMutationResult = Apollo.MutationResult<CreateTaskListMutation>;
export type CreateTaskListMutationOptions = Apollo.BaseMutationOptions<CreateTaskListMutation, CreateTaskListMutationVariables>;
export const UpdateTaskListDocument = gql`
    mutation UpdateTaskList($input: UpdateTaskListInput!) {
  updateTaskList(input: $input) {
    ...ListTaskList
  }
}
    ${ListTaskListFragmentDoc}`;
export type UpdateTaskListMutationFn = Apollo.MutationFunction<UpdateTaskListMutation, UpdateTaskListMutationVariables>;

/**
 * __useUpdateTaskListMutation__
 *
 * To run a mutation, you first call `useUpdateTaskListMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useUpdateTaskListMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [updateTaskListMutation, { data, loading, error }] = useUpdateTaskListMutation({
 *   variables: {
 *      input: // value for 'input'
 *   },
 * });
 */
export function useUpdateTaskListMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<UpdateTaskListMutation, UpdateTaskListMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<UpdateTaskListMutation, UpdateTaskListMutationVariables>(UpdateTaskListDocument, options);
      }
export type UpdateTaskListMutationHookResult = ReturnType<typeof useUpdateTaskListMutation>;
export type UpdateTaskListMutationResult = Apollo.MutationResult<UpdateTaskListMutation>;
export type UpdateTaskListMutationOptions = Apollo.BaseMutationOptions<UpdateTaskListMutation, UpdateTaskListMutationVariables>;
export const DeleteTaskListDocument = gql`
    mutation DeleteTaskList($id: ID!) {
  deleteTaskList(id: $id)
}
    `;
export type DeleteTaskListMutationFn = Apollo.MutationFunction<DeleteTaskListMutation, DeleteTaskListMutationVariables>;

/**
 * __useDeleteTaskListMutation__
 *
 * To run a mutation, you first call `useDeleteTaskListMutation` within a React component and pass it any options that fit your needs.
 * When your component renders, `useDeleteTaskListMutation` returns a tuple that includes:
 * - A mutate function that you can call at any time to execute the mutation
 * - An object with fields that represent the current status of the mutation's execution
 *
 * @param baseOptions options that will be passed into the mutation, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options-2;
 *
 * @example
 * const [deleteTaskListMutation, { data, loading, error }] = useDeleteTaskListMutation({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDeleteTaskListMutation(baseOptions?: ApolloReactHooks.MutationHookOptions<DeleteTaskListMutation, DeleteTaskListMutationVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useMutation<DeleteTaskListMutation, DeleteTaskListMutationVariables>(DeleteTaskListDocument, options);
      }
export type DeleteTaskListMutationHookResult = ReturnType<typeof useDeleteTaskListMutation>;
export type DeleteTaskListMutationResult = Apollo.MutationResult<DeleteTaskListMutation>;
export type DeleteTaskListMutationOptions = Apollo.BaseMutationOptions<DeleteTaskListMutation, DeleteTaskListMutationVariables>;
export const ListMailAccountsDocument = gql`
    query ListMailAccounts($filters: MailAccountFilter, $pagination: OffsetPaginationInput) {
  mailAccounts(filters: $filters, pagination: $pagination) {
    ...ListMailAccount
  }
}
    ${ListMailAccountFragmentDoc}`;

/**
 * __useListMailAccountsQuery__
 *
 * To run a query within a React component, call `useListMailAccountsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListMailAccountsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListMailAccountsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListMailAccountsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListMailAccountsQuery, ListMailAccountsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListMailAccountsQuery, ListMailAccountsQueryVariables>(ListMailAccountsDocument, options);
      }
export function useListMailAccountsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListMailAccountsQuery, ListMailAccountsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListMailAccountsQuery, ListMailAccountsQueryVariables>(ListMailAccountsDocument, options);
        }
export type ListMailAccountsQueryHookResult = ReturnType<typeof useListMailAccountsQuery>;
export type ListMailAccountsLazyQueryHookResult = ReturnType<typeof useListMailAccountsLazyQuery>;
export type ListMailAccountsQueryResult = Apollo.QueryResult<ListMailAccountsQuery, ListMailAccountsQueryVariables>;
export const GetMailAccountDocument = gql`
    query GetMailAccount($id: ID!) {
  mailAccount(id: $id) {
    ...MailAccount
  }
}
    ${MailAccountFragmentDoc}`;

/**
 * __useGetMailAccountQuery__
 *
 * To run a query within a React component, call `useGetMailAccountQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMailAccountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMailAccountQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetMailAccountQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMailAccountQuery, GetMailAccountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMailAccountQuery, GetMailAccountQueryVariables>(GetMailAccountDocument, options);
      }
export function useGetMailAccountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMailAccountQuery, GetMailAccountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMailAccountQuery, GetMailAccountQueryVariables>(GetMailAccountDocument, options);
        }
export type GetMailAccountQueryHookResult = ReturnType<typeof useGetMailAccountQuery>;
export type GetMailAccountLazyQueryHookResult = ReturnType<typeof useGetMailAccountLazyQuery>;
export type GetMailAccountQueryResult = Apollo.QueryResult<GetMailAccountQuery, GetMailAccountQueryVariables>;
export const MailboxTreeDocument = gql`
    query MailboxTree {
  mailAccounts {
    ...ListMailAccount
    folders(filters: {syncEnabled: true}) {
      ...MailFolder
    }
  }
}
    ${ListMailAccountFragmentDoc}
${MailFolderFragmentDoc}`;

/**
 * __useMailboxTreeQuery__
 *
 * To run a query within a React component, call `useMailboxTreeQuery` and pass it any options that fit your needs.
 * When your component renders, `useMailboxTreeQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMailboxTreeQuery({
 *   variables: {
 *   },
 * });
 */
export function useMailboxTreeQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MailboxTreeQuery, MailboxTreeQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MailboxTreeQuery, MailboxTreeQueryVariables>(MailboxTreeDocument, options);
      }
export function useMailboxTreeLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MailboxTreeQuery, MailboxTreeQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MailboxTreeQuery, MailboxTreeQueryVariables>(MailboxTreeDocument, options);
        }
export type MailboxTreeQueryHookResult = ReturnType<typeof useMailboxTreeQuery>;
export type MailboxTreeLazyQueryHookResult = ReturnType<typeof useMailboxTreeLazyQuery>;
export type MailboxTreeQueryResult = Apollo.QueryResult<MailboxTreeQuery, MailboxTreeQueryVariables>;
export const SenderAccountsDocument = gql`
    query SenderAccounts {
  mailAccounts(filters: {status: ACTIVE}) {
    ...SenderAccount
  }
}
    ${SenderAccountFragmentDoc}`;

/**
 * __useSenderAccountsQuery__
 *
 * To run a query within a React component, call `useSenderAccountsQuery` and pass it any options that fit your needs.
 * When your component renders, `useSenderAccountsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useSenderAccountsQuery({
 *   variables: {
 *   },
 * });
 */
export function useSenderAccountsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<SenderAccountsQuery, SenderAccountsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<SenderAccountsQuery, SenderAccountsQueryVariables>(SenderAccountsDocument, options);
      }
export function useSenderAccountsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<SenderAccountsQuery, SenderAccountsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<SenderAccountsQuery, SenderAccountsQueryVariables>(SenderAccountsDocument, options);
        }
export type SenderAccountsQueryHookResult = ReturnType<typeof useSenderAccountsQuery>;
export type SenderAccountsLazyQueryHookResult = ReturnType<typeof useSenderAccountsLazyQuery>;
export type SenderAccountsQueryResult = Apollo.QueryResult<SenderAccountsQuery, SenderAccountsQueryVariables>;
export const DisplayMailAccountDocument = gql`
    query DisplayMailAccount($id: ID!) {
  mailAccount(id: $id) {
    ...ListMailAccount
  }
}
    ${ListMailAccountFragmentDoc}`;

/**
 * __useDisplayMailAccountQuery__
 *
 * To run a query within a React component, call `useDisplayMailAccountQuery` and pass it any options that fit your needs.
 * When your component renders, `useDisplayMailAccountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDisplayMailAccountQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDisplayMailAccountQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DisplayMailAccountQuery, DisplayMailAccountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DisplayMailAccountQuery, DisplayMailAccountQueryVariables>(DisplayMailAccountDocument, options);
      }
export function useDisplayMailAccountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DisplayMailAccountQuery, DisplayMailAccountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DisplayMailAccountQuery, DisplayMailAccountQueryVariables>(DisplayMailAccountDocument, options);
        }
export type DisplayMailAccountQueryHookResult = ReturnType<typeof useDisplayMailAccountQuery>;
export type DisplayMailAccountLazyQueryHookResult = ReturnType<typeof useDisplayMailAccountLazyQuery>;
export type DisplayMailAccountQueryResult = Apollo.QueryResult<DisplayMailAccountQuery, DisplayMailAccountQueryVariables>;
export const MailPresetsDocument = gql`
    query MailPresets($address: String) {
  mailPresets(address: $address) {
    ...MailPreset
  }
}
    ${MailPresetFragmentDoc}`;

/**
 * __useMailPresetsQuery__
 *
 * To run a query within a React component, call `useMailPresetsQuery` and pass it any options that fit your needs.
 * When your component renders, `useMailPresetsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMailPresetsQuery({
 *   variables: {
 *      address: // value for 'address'
 *   },
 * });
 */
export function useMailPresetsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MailPresetsQuery, MailPresetsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MailPresetsQuery, MailPresetsQueryVariables>(MailPresetsDocument, options);
      }
export function useMailPresetsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MailPresetsQuery, MailPresetsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MailPresetsQuery, MailPresetsQueryVariables>(MailPresetsDocument, options);
        }
export type MailPresetsQueryHookResult = ReturnType<typeof useMailPresetsQuery>;
export type MailPresetsLazyQueryHookResult = ReturnType<typeof useMailPresetsLazyQuery>;
export type MailPresetsQueryResult = Apollo.QueryResult<MailPresetsQuery, MailPresetsQueryVariables>;
export const AuthSessionDocument = gql`
    query AuthSession($state: String!) {
  authSession(state: $state) {
    ...AuthSession
  }
}
    ${AuthSessionFragmentDoc}`;

/**
 * __useAuthSessionQuery__
 *
 * To run a query within a React component, call `useAuthSessionQuery` and pass it any options that fit your needs.
 * When your component renders, `useAuthSessionQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useAuthSessionQuery({
 *   variables: {
 *      state: // value for 'state'
 *   },
 * });
 */
export function useAuthSessionQuery(baseOptions: ApolloReactHooks.QueryHookOptions<AuthSessionQuery, AuthSessionQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<AuthSessionQuery, AuthSessionQueryVariables>(AuthSessionDocument, options);
      }
export function useAuthSessionLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<AuthSessionQuery, AuthSessionQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<AuthSessionQuery, AuthSessionQueryVariables>(AuthSessionDocument, options);
        }
export type AuthSessionQueryHookResult = ReturnType<typeof useAuthSessionQuery>;
export type AuthSessionLazyQueryHookResult = ReturnType<typeof useAuthSessionLazyQuery>;
export type AuthSessionQueryResult = Apollo.QueryResult<AuthSessionQuery, AuthSessionQueryVariables>;
export const ListCategoriesDocument = gql`
    query ListCategories($filters: CategoryFilter, $pagination: OffsetPaginationInput) {
  categories(filters: $filters, pagination: $pagination) {
    ...Category
  }
}
    ${CategoryFragmentDoc}`;

/**
 * __useListCategoriesQuery__
 *
 * To run a query within a React component, call `useListCategoriesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListCategoriesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListCategoriesQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListCategoriesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListCategoriesQuery, ListCategoriesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListCategoriesQuery, ListCategoriesQueryVariables>(ListCategoriesDocument, options);
      }
export function useListCategoriesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListCategoriesQuery, ListCategoriesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListCategoriesQuery, ListCategoriesQueryVariables>(ListCategoriesDocument, options);
        }
export type ListCategoriesQueryHookResult = ReturnType<typeof useListCategoriesQuery>;
export type ListCategoriesLazyQueryHookResult = ReturnType<typeof useListCategoriesLazyQuery>;
export type ListCategoriesQueryResult = Apollo.QueryResult<ListCategoriesQuery, ListCategoriesQueryVariables>;
export const GetCategoryDocument = gql`
    query GetCategory($id: ID!) {
  category(id: $id) {
    ...Category
  }
}
    ${CategoryFragmentDoc}`;

/**
 * __useGetCategoryQuery__
 *
 * To run a query within a React component, call `useGetCategoryQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetCategoryQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetCategoryQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetCategoryQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetCategoryQuery, GetCategoryQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetCategoryQuery, GetCategoryQueryVariables>(GetCategoryDocument, options);
      }
export function useGetCategoryLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetCategoryQuery, GetCategoryQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetCategoryQuery, GetCategoryQueryVariables>(GetCategoryDocument, options);
        }
export type GetCategoryQueryHookResult = ReturnType<typeof useGetCategoryQuery>;
export type GetCategoryLazyQueryHookResult = ReturnType<typeof useGetCategoryLazyQuery>;
export type GetCategoryQueryResult = Apollo.QueryResult<GetCategoryQuery, GetCategoryQueryVariables>;
export const ListMailChangesDocument = gql`
    query ListMailChanges($filters: MailChangeFilter, $pagination: OffsetPaginationInput) {
  mailChanges(filters: $filters, pagination: $pagination) {
    ...MailChange
  }
}
    ${MailChangeFragmentDoc}`;

/**
 * __useListMailChangesQuery__
 *
 * To run a query within a React component, call `useListMailChangesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListMailChangesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListMailChangesQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListMailChangesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListMailChangesQuery, ListMailChangesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListMailChangesQuery, ListMailChangesQueryVariables>(ListMailChangesDocument, options);
      }
export function useListMailChangesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListMailChangesQuery, ListMailChangesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListMailChangesQuery, ListMailChangesQueryVariables>(ListMailChangesDocument, options);
        }
export type ListMailChangesQueryHookResult = ReturnType<typeof useListMailChangesQuery>;
export type ListMailChangesLazyQueryHookResult = ReturnType<typeof useListMailChangesLazyQuery>;
export type ListMailChangesQueryResult = Apollo.QueryResult<ListMailChangesQuery, ListMailChangesQueryVariables>;
export const MailChangesCountDocument = gql`
    query MailChangesCount($filters: MailChangeFilter) {
  mailChangesCount(filters: $filters)
}
    `;

/**
 * __useMailChangesCountQuery__
 *
 * To run a query within a React component, call `useMailChangesCountQuery` and pass it any options that fit your needs.
 * When your component renders, `useMailChangesCountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMailChangesCountQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *   },
 * });
 */
export function useMailChangesCountQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<MailChangesCountQuery, MailChangesCountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MailChangesCountQuery, MailChangesCountQueryVariables>(MailChangesCountDocument, options);
      }
export function useMailChangesCountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MailChangesCountQuery, MailChangesCountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MailChangesCountQuery, MailChangesCountQueryVariables>(MailChangesCountDocument, options);
        }
export type MailChangesCountQueryHookResult = ReturnType<typeof useMailChangesCountQuery>;
export type MailChangesCountLazyQueryHookResult = ReturnType<typeof useMailChangesCountLazyQuery>;
export type MailChangesCountQueryResult = Apollo.QueryResult<MailChangesCountQuery, MailChangesCountQueryVariables>;
export const MessageAttachmentAccessDocument = gql`
    query MessageAttachmentAccess($message: ID!) {
  message(id: $message) {
    id
    attachments {
      id
      contentId
      filename
      store {
        id
        accessGrant {
          ...BigFileAccessGrant
        }
      }
    }
  }
}
    ${BigFileAccessGrantFragmentDoc}`;

/**
 * __useMessageAttachmentAccessQuery__
 *
 * To run a query within a React component, call `useMessageAttachmentAccessQuery` and pass it any options that fit your needs.
 * When your component renders, `useMessageAttachmentAccessQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMessageAttachmentAccessQuery({
 *   variables: {
 *      message: // value for 'message'
 *   },
 * });
 */
export function useMessageAttachmentAccessQuery(baseOptions: ApolloReactHooks.QueryHookOptions<MessageAttachmentAccessQuery, MessageAttachmentAccessQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<MessageAttachmentAccessQuery, MessageAttachmentAccessQueryVariables>(MessageAttachmentAccessDocument, options);
      }
export function useMessageAttachmentAccessLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<MessageAttachmentAccessQuery, MessageAttachmentAccessQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<MessageAttachmentAccessQuery, MessageAttachmentAccessQueryVariables>(MessageAttachmentAccessDocument, options);
        }
export type MessageAttachmentAccessQueryHookResult = ReturnType<typeof useMessageAttachmentAccessQuery>;
export type MessageAttachmentAccessLazyQueryHookResult = ReturnType<typeof useMessageAttachmentAccessLazyQuery>;
export type MessageAttachmentAccessQueryResult = Apollo.QueryResult<MessageAttachmentAccessQuery, MessageAttachmentAccessQueryVariables>;
export const ListMailFoldersDocument = gql`
    query ListMailFolders($filters: MailFolderFilter, $pagination: OffsetPaginationInput) {
  mailFolders(filters: $filters, pagination: $pagination) {
    ...MailFolder
  }
}
    ${MailFolderFragmentDoc}`;

/**
 * __useListMailFoldersQuery__
 *
 * To run a query within a React component, call `useListMailFoldersQuery` and pass it any options that fit your needs.
 * When your component renders, `useListMailFoldersQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListMailFoldersQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListMailFoldersQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListMailFoldersQuery, ListMailFoldersQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListMailFoldersQuery, ListMailFoldersQueryVariables>(ListMailFoldersDocument, options);
      }
export function useListMailFoldersLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListMailFoldersQuery, ListMailFoldersQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListMailFoldersQuery, ListMailFoldersQueryVariables>(ListMailFoldersDocument, options);
        }
export type ListMailFoldersQueryHookResult = ReturnType<typeof useListMailFoldersQuery>;
export type ListMailFoldersLazyQueryHookResult = ReturnType<typeof useListMailFoldersLazyQuery>;
export type ListMailFoldersQueryResult = Apollo.QueryResult<ListMailFoldersQuery, ListMailFoldersQueryVariables>;
export const GetMailFolderDocument = gql`
    query GetMailFolder($id: ID!) {
  mailFolder(id: $id) {
    ...DetailMailFolder
  }
}
    ${DetailMailFolderFragmentDoc}`;

/**
 * __useGetMailFolderQuery__
 *
 * To run a query within a React component, call `useGetMailFolderQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMailFolderQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMailFolderQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetMailFolderQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMailFolderQuery, GetMailFolderQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMailFolderQuery, GetMailFolderQueryVariables>(GetMailFolderDocument, options);
      }
export function useGetMailFolderLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMailFolderQuery, GetMailFolderQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMailFolderQuery, GetMailFolderQueryVariables>(GetMailFolderDocument, options);
        }
export type GetMailFolderQueryHookResult = ReturnType<typeof useGetMailFolderQuery>;
export type GetMailFolderLazyQueryHookResult = ReturnType<typeof useGetMailFolderLazyQuery>;
export type GetMailFolderQueryResult = Apollo.QueryResult<GetMailFolderQuery, GetMailFolderQueryVariables>;
export const ListKuvertTrashDocument = gql`
    query ListKuvertTrash {
  trash {
    ...KuvertTrash
  }
}
    ${KuvertTrashFragmentDoc}`;

/**
 * __useListKuvertTrashQuery__
 *
 * To run a query within a React component, call `useListKuvertTrashQuery` and pass it any options that fit your needs.
 * When your component renders, `useListKuvertTrashQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListKuvertTrashQuery({
 *   variables: {
 *   },
 * });
 */
export function useListKuvertTrashQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListKuvertTrashQuery, ListKuvertTrashQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListKuvertTrashQuery, ListKuvertTrashQueryVariables>(ListKuvertTrashDocument, options);
      }
export function useListKuvertTrashLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListKuvertTrashQuery, ListKuvertTrashQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListKuvertTrashQuery, ListKuvertTrashQueryVariables>(ListKuvertTrashDocument, options);
        }
export type ListKuvertTrashQueryHookResult = ReturnType<typeof useListKuvertTrashQuery>;
export type ListKuvertTrashLazyQueryHookResult = ReturnType<typeof useListKuvertTrashLazyQuery>;
export type ListKuvertTrashQueryResult = Apollo.QueryResult<ListKuvertTrashQuery, ListKuvertTrashQueryVariables>;
export const ListMessagesDocument = gql`
    query ListMessages($filters: MessageFilter, $ordering: [MessageOrder!]! = [], $pagination: OffsetPaginationInput) {
  messages(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListMessage
  }
}
    ${ListMessageFragmentDoc}`;

/**
 * __useListMessagesQuery__
 *
 * To run a query within a React component, call `useListMessagesQuery` and pass it any options that fit your needs.
 * When your component renders, `useListMessagesQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListMessagesQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListMessagesQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListMessagesQuery, ListMessagesQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListMessagesQuery, ListMessagesQueryVariables>(ListMessagesDocument, options);
      }
export function useListMessagesLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListMessagesQuery, ListMessagesQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListMessagesQuery, ListMessagesQueryVariables>(ListMessagesDocument, options);
        }
export type ListMessagesQueryHookResult = ReturnType<typeof useListMessagesQuery>;
export type ListMessagesLazyQueryHookResult = ReturnType<typeof useListMessagesLazyQuery>;
export type ListMessagesQueryResult = Apollo.QueryResult<ListMessagesQuery, ListMessagesQueryVariables>;
export const GetMessageDocument = gql`
    query GetMessage($id: ID!, $allowRemote: Boolean! = false) {
  message(id: $id) {
    ...Message
  }
}
    ${MessageFragmentDoc}`;

/**
 * __useGetMessageQuery__
 *
 * To run a query within a React component, call `useGetMessageQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMessageQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMessageQuery({
 *   variables: {
 *      id: // value for 'id'
 *      allowRemote: // value for 'allowRemote'
 *   },
 * });
 */
export function useGetMessageQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMessageQuery, GetMessageQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMessageQuery, GetMessageQueryVariables>(GetMessageDocument, options);
      }
export function useGetMessageLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMessageQuery, GetMessageQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMessageQuery, GetMessageQueryVariables>(GetMessageDocument, options);
        }
export type GetMessageQueryHookResult = ReturnType<typeof useGetMessageQuery>;
export type GetMessageLazyQueryHookResult = ReturnType<typeof useGetMessageLazyQuery>;
export type GetMessageQueryResult = Apollo.QueryResult<GetMessageQuery, GetMessageQueryVariables>;
export const GetMessageBodyDocument = gql`
    query GetMessageBody($id: ID!, $allowRemote: Boolean! = false) {
  message(id: $id) {
    ...MessageBody
  }
}
    ${MessageBodyFragmentDoc}`;

/**
 * __useGetMessageBodyQuery__
 *
 * To run a query within a React component, call `useGetMessageBodyQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMessageBodyQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMessageBodyQuery({
 *   variables: {
 *      id: // value for 'id'
 *      allowRemote: // value for 'allowRemote'
 *   },
 * });
 */
export function useGetMessageBodyQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMessageBodyQuery, GetMessageBodyQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMessageBodyQuery, GetMessageBodyQueryVariables>(GetMessageBodyDocument, options);
      }
export function useGetMessageBodyLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMessageBodyQuery, GetMessageBodyQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMessageBodyQuery, GetMessageBodyQueryVariables>(GetMessageBodyDocument, options);
        }
export type GetMessageBodyQueryHookResult = ReturnType<typeof useGetMessageBodyQuery>;
export type GetMessageBodyLazyQueryHookResult = ReturnType<typeof useGetMessageBodyLazyQuery>;
export type GetMessageBodyQueryResult = Apollo.QueryResult<GetMessageBodyQuery, GetMessageBodyQueryVariables>;
export const GetMessageAnchorsDocument = gql`
    query GetMessageAnchors($id: ID!) {
  message(id: $id) {
    id
    anchors {
      ...Anchor
    }
  }
}
    ${AnchorFragmentDoc}`;

/**
 * __useGetMessageAnchorsQuery__
 *
 * To run a query within a React component, call `useGetMessageAnchorsQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMessageAnchorsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMessageAnchorsQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetMessageAnchorsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMessageAnchorsQuery, GetMessageAnchorsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMessageAnchorsQuery, GetMessageAnchorsQueryVariables>(GetMessageAnchorsDocument, options);
      }
export function useGetMessageAnchorsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMessageAnchorsQuery, GetMessageAnchorsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMessageAnchorsQuery, GetMessageAnchorsQueryVariables>(GetMessageAnchorsDocument, options);
        }
export type GetMessageAnchorsQueryHookResult = ReturnType<typeof useGetMessageAnchorsQuery>;
export type GetMessageAnchorsLazyQueryHookResult = ReturnType<typeof useGetMessageAnchorsLazyQuery>;
export type GetMessageAnchorsQueryResult = Apollo.QueryResult<GetMessageAnchorsQuery, GetMessageAnchorsQueryVariables>;
export const DisplayMessageDocument = gql`
    query DisplayMessage($id: ID!) {
  message(id: $id) {
    ...ListMessage
  }
}
    ${ListMessageFragmentDoc}`;

/**
 * __useDisplayMessageQuery__
 *
 * To run a query within a React component, call `useDisplayMessageQuery` and pass it any options that fit your needs.
 * When your component renders, `useDisplayMessageQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDisplayMessageQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDisplayMessageQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DisplayMessageQuery, DisplayMessageQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DisplayMessageQuery, DisplayMessageQueryVariables>(DisplayMessageDocument, options);
      }
export function useDisplayMessageLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DisplayMessageQuery, DisplayMessageQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DisplayMessageQuery, DisplayMessageQueryVariables>(DisplayMessageDocument, options);
        }
export type DisplayMessageQueryHookResult = ReturnType<typeof useDisplayMessageQuery>;
export type DisplayMessageLazyQueryHookResult = ReturnType<typeof useDisplayMessageLazyQuery>;
export type DisplayMessageQueryResult = Apollo.QueryResult<DisplayMessageQuery, DisplayMessageQueryVariables>;
export const ThreadsMessageIdsDocument = gql`
    query ThreadsMessageIds($threads: [ID!]!) {
  messages(filters: {threads: $threads}) {
    id
  }
}
    `;

/**
 * __useThreadsMessageIdsQuery__
 *
 * To run a query within a React component, call `useThreadsMessageIdsQuery` and pass it any options that fit your needs.
 * When your component renders, `useThreadsMessageIdsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useThreadsMessageIdsQuery({
 *   variables: {
 *      threads: // value for 'threads'
 *   },
 * });
 */
export function useThreadsMessageIdsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ThreadsMessageIdsQuery, ThreadsMessageIdsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ThreadsMessageIdsQuery, ThreadsMessageIdsQueryVariables>(ThreadsMessageIdsDocument, options);
      }
export function useThreadsMessageIdsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ThreadsMessageIdsQuery, ThreadsMessageIdsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ThreadsMessageIdsQuery, ThreadsMessageIdsQueryVariables>(ThreadsMessageIdsDocument, options);
        }
export type ThreadsMessageIdsQueryHookResult = ReturnType<typeof useThreadsMessageIdsQuery>;
export type ThreadsMessageIdsLazyQueryHookResult = ReturnType<typeof useThreadsMessageIdsLazyQuery>;
export type ThreadsMessageIdsQueryResult = Apollo.QueryResult<ThreadsMessageIdsQuery, ThreadsMessageIdsQueryVariables>;
export const ListOutboxDocument = gql`
    query ListOutbox($filters: OutgoingMessageFilter, $pagination: OffsetPaginationInput) {
  outbox(filters: $filters, pagination: $pagination) {
    ...ListOutgoingMessage
  }
}
    ${ListOutgoingMessageFragmentDoc}`;

/**
 * __useListOutboxQuery__
 *
 * To run a query within a React component, call `useListOutboxQuery` and pass it any options that fit your needs.
 * When your component renders, `useListOutboxQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListOutboxQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListOutboxQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListOutboxQuery, ListOutboxQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListOutboxQuery, ListOutboxQueryVariables>(ListOutboxDocument, options);
      }
export function useListOutboxLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListOutboxQuery, ListOutboxQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListOutboxQuery, ListOutboxQueryVariables>(ListOutboxDocument, options);
        }
export type ListOutboxQueryHookResult = ReturnType<typeof useListOutboxQuery>;
export type ListOutboxLazyQueryHookResult = ReturnType<typeof useListOutboxLazyQuery>;
export type ListOutboxQueryResult = Apollo.QueryResult<ListOutboxQuery, ListOutboxQueryVariables>;
export const GetOutgoingMessageDocument = gql`
    query GetOutgoingMessage($id: ID!) {
  outgoingMessage(id: $id) {
    ...OutgoingMessage
  }
}
    ${OutgoingMessageFragmentDoc}`;

/**
 * __useGetOutgoingMessageQuery__
 *
 * To run a query within a React component, call `useGetOutgoingMessageQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetOutgoingMessageQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetOutgoingMessageQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetOutgoingMessageQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetOutgoingMessageQuery, GetOutgoingMessageQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetOutgoingMessageQuery, GetOutgoingMessageQueryVariables>(GetOutgoingMessageDocument, options);
      }
export function useGetOutgoingMessageLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetOutgoingMessageQuery, GetOutgoingMessageQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetOutgoingMessageQuery, GetOutgoingMessageQueryVariables>(GetOutgoingMessageDocument, options);
        }
export type GetOutgoingMessageQueryHookResult = ReturnType<typeof useGetOutgoingMessageQuery>;
export type GetOutgoingMessageLazyQueryHookResult = ReturnType<typeof useGetOutgoingMessageLazyQuery>;
export type GetOutgoingMessageQueryResult = Apollo.QueryResult<GetOutgoingMessageQuery, GetOutgoingMessageQueryVariables>;
export const KuvertPaletteSearchDocument = gql`
    query KuvertPaletteSearch($search: String!, $limit: Int!) {
  messages(filters: {search: $search}, pagination: {limit: $limit}) {
    id
    subject
    senderName
    senderAddress
    date
  }
}
    `;

/**
 * __useKuvertPaletteSearchQuery__
 *
 * To run a query within a React component, call `useKuvertPaletteSearchQuery` and pass it any options that fit your needs.
 * When your component renders, `useKuvertPaletteSearchQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useKuvertPaletteSearchQuery({
 *   variables: {
 *      search: // value for 'search'
 *      limit: // value for 'limit'
 *   },
 * });
 */
export function useKuvertPaletteSearchQuery(baseOptions: ApolloReactHooks.QueryHookOptions<KuvertPaletteSearchQuery, KuvertPaletteSearchQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<KuvertPaletteSearchQuery, KuvertPaletteSearchQueryVariables>(KuvertPaletteSearchDocument, options);
      }
export function useKuvertPaletteSearchLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<KuvertPaletteSearchQuery, KuvertPaletteSearchQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<KuvertPaletteSearchQuery, KuvertPaletteSearchQueryVariables>(KuvertPaletteSearchDocument, options);
        }
export type KuvertPaletteSearchQueryHookResult = ReturnType<typeof useKuvertPaletteSearchQuery>;
export type KuvertPaletteSearchLazyQueryHookResult = ReturnType<typeof useKuvertPaletteSearchLazyQuery>;
export type KuvertPaletteSearchQueryResult = Apollo.QueryResult<KuvertPaletteSearchQuery, KuvertPaletteSearchQueryVariables>;
export const ListMailProvidersDocument = gql`
    query ListMailProviders($filters: MailProviderFilter, $pagination: OffsetPaginationInput) {
  mailProviders(filters: $filters, pagination: $pagination) {
    ...ListMailProvider
  }
}
    ${ListMailProviderFragmentDoc}`;

/**
 * __useListMailProvidersQuery__
 *
 * To run a query within a React component, call `useListMailProvidersQuery` and pass it any options that fit your needs.
 * When your component renders, `useListMailProvidersQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListMailProvidersQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListMailProvidersQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListMailProvidersQuery, ListMailProvidersQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListMailProvidersQuery, ListMailProvidersQueryVariables>(ListMailProvidersDocument, options);
      }
export function useListMailProvidersLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListMailProvidersQuery, ListMailProvidersQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListMailProvidersQuery, ListMailProvidersQueryVariables>(ListMailProvidersDocument, options);
        }
export type ListMailProvidersQueryHookResult = ReturnType<typeof useListMailProvidersQuery>;
export type ListMailProvidersLazyQueryHookResult = ReturnType<typeof useListMailProvidersLazyQuery>;
export type ListMailProvidersQueryResult = Apollo.QueryResult<ListMailProvidersQuery, ListMailProvidersQueryVariables>;
export const GetMailProviderDocument = gql`
    query GetMailProvider($id: ID!) {
  mailProvider(id: $id) {
    ...MailProvider
  }
}
    ${MailProviderFragmentDoc}`;

/**
 * __useGetMailProviderQuery__
 *
 * To run a query within a React component, call `useGetMailProviderQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetMailProviderQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetMailProviderQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetMailProviderQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetMailProviderQuery, GetMailProviderQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetMailProviderQuery, GetMailProviderQueryVariables>(GetMailProviderDocument, options);
      }
export function useGetMailProviderLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetMailProviderQuery, GetMailProviderQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetMailProviderQuery, GetMailProviderQueryVariables>(GetMailProviderDocument, options);
        }
export type GetMailProviderQueryHookResult = ReturnType<typeof useGetMailProviderQuery>;
export type GetMailProviderLazyQueryHookResult = ReturnType<typeof useGetMailProviderLazyQuery>;
export type GetMailProviderQueryResult = Apollo.QueryResult<GetMailProviderQuery, GetMailProviderQueryVariables>;
export const ProviderKindsDocument = gql`
    query ProviderKinds {
  providerKinds {
    ...ProviderKind
  }
}
    ${ProviderKindFragmentDoc}`;

/**
 * __useProviderKindsQuery__
 *
 * To run a query within a React component, call `useProviderKindsQuery` and pass it any options that fit your needs.
 * When your component renders, `useProviderKindsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useProviderKindsQuery({
 *   variables: {
 *   },
 * });
 */
export function useProviderKindsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ProviderKindsQuery, ProviderKindsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ProviderKindsQuery, ProviderKindsQueryVariables>(ProviderKindsDocument, options);
      }
export function useProviderKindsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ProviderKindsQuery, ProviderKindsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ProviderKindsQuery, ProviderKindsQueryVariables>(ProviderKindsDocument, options);
        }
export type ProviderKindsQueryHookResult = ReturnType<typeof useProviderKindsQuery>;
export type ProviderKindsLazyQueryHookResult = ReturnType<typeof useProviderKindsLazyQuery>;
export type ProviderKindsQueryResult = Apollo.QueryResult<ProviderKindsQuery, ProviderKindsQueryVariables>;
export const ListTasksDocument = gql`
    query ListTasks($filters: TaskFilter, $ordering: [TaskOrder!]! = [{pinned: DESC}, {position: ASC}], $pagination: OffsetPaginationInput) {
  tasks(filters: $filters, ordering: $ordering, pagination: $pagination) {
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
 *      filters: // value for 'filters'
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
export const TasksCountDocument = gql`
    query TasksCount($filters: TaskFilter) {
  tasksCount(filters: $filters)
}
    `;

/**
 * __useTasksCountQuery__
 *
 * To run a query within a React component, call `useTasksCountQuery` and pass it any options that fit your needs.
 * When your component renders, `useTasksCountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useTasksCountQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *   },
 * });
 */
export function useTasksCountQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<TasksCountQuery, TasksCountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<TasksCountQuery, TasksCountQueryVariables>(TasksCountDocument, options);
      }
export function useTasksCountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<TasksCountQuery, TasksCountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<TasksCountQuery, TasksCountQueryVariables>(TasksCountDocument, options);
        }
export type TasksCountQueryHookResult = ReturnType<typeof useTasksCountQuery>;
export type TasksCountLazyQueryHookResult = ReturnType<typeof useTasksCountLazyQuery>;
export type TasksCountQueryResult = Apollo.QueryResult<TasksCountQuery, TasksCountQueryVariables>;
export const GetTaskDocument = gql`
    query GetTask($id: ID!, $inFolder: ID, $inRole: FolderRole) {
  task(id: $id) {
    ...Task
  }
}
    ${TaskFragmentDoc}`;

/**
 * __useGetTaskQuery__
 *
 * To run a query within a React component, call `useGetTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *      inFolder: // value for 'inFolder'
 *      inRole: // value for 'inRole'
 *   },
 * });
 */
export function useGetTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetTaskQuery, GetTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetTaskQuery, GetTaskQueryVariables>(GetTaskDocument, options);
      }
export function useGetTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetTaskQuery, GetTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetTaskQuery, GetTaskQueryVariables>(GetTaskDocument, options);
        }
export type GetTaskQueryHookResult = ReturnType<typeof useGetTaskQuery>;
export type GetTaskLazyQueryHookResult = ReturnType<typeof useGetTaskLazyQuery>;
export type GetTaskQueryResult = Apollo.QueryResult<GetTaskQuery, GetTaskQueryVariables>;
export const ListTaskListsDocument = gql`
    query ListTaskLists($filters: TaskListFilter, $pagination: OffsetPaginationInput) {
  taskLists(filters: $filters, pagination: $pagination) {
    ...ListTaskList
  }
}
    ${ListTaskListFragmentDoc}`;

/**
 * __useListTaskListsQuery__
 *
 * To run a query within a React component, call `useListTaskListsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListTaskListsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListTaskListsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      pagination: // value for 'pagination'
 *   },
 * });
 */
export function useListTaskListsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListTaskListsQuery, ListTaskListsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListTaskListsQuery, ListTaskListsQueryVariables>(ListTaskListsDocument, options);
      }
export function useListTaskListsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListTaskListsQuery, ListTaskListsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListTaskListsQuery, ListTaskListsQueryVariables>(ListTaskListsDocument, options);
        }
export type ListTaskListsQueryHookResult = ReturnType<typeof useListTaskListsQuery>;
export type ListTaskListsLazyQueryHookResult = ReturnType<typeof useListTaskListsLazyQuery>;
export type ListTaskListsQueryResult = Apollo.QueryResult<ListTaskListsQuery, ListTaskListsQueryVariables>;
export const GetTaskListDocument = gql`
    query GetTaskList($id: ID!) {
  taskList(id: $id) {
    ...ListTaskList
  }
}
    ${ListTaskListFragmentDoc}`;

/**
 * __useGetTaskListQuery__
 *
 * To run a query within a React component, call `useGetTaskListQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetTaskListQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetTaskListQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetTaskListQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetTaskListQuery, GetTaskListQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetTaskListQuery, GetTaskListQueryVariables>(GetTaskListDocument, options);
      }
export function useGetTaskListLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetTaskListQuery, GetTaskListQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetTaskListQuery, GetTaskListQueryVariables>(GetTaskListDocument, options);
        }
export type GetTaskListQueryHookResult = ReturnType<typeof useGetTaskListQuery>;
export type GetTaskListLazyQueryHookResult = ReturnType<typeof useGetTaskListLazyQuery>;
export type GetTaskListQueryResult = Apollo.QueryResult<GetTaskListQuery, GetTaskListQueryVariables>;
export const DisplayTaskDocument = gql`
    query DisplayTask($id: ID!) {
  task(id: $id) {
    ...TaskChip
    dueAt
    threadCount
  }
}
    ${TaskChipFragmentDoc}`;

/**
 * __useDisplayTaskQuery__
 *
 * To run a query within a React component, call `useDisplayTaskQuery` and pass it any options that fit your needs.
 * When your component renders, `useDisplayTaskQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useDisplayTaskQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useDisplayTaskQuery(baseOptions: ApolloReactHooks.QueryHookOptions<DisplayTaskQuery, DisplayTaskQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<DisplayTaskQuery, DisplayTaskQueryVariables>(DisplayTaskDocument, options);
      }
export function useDisplayTaskLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<DisplayTaskQuery, DisplayTaskQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<DisplayTaskQuery, DisplayTaskQueryVariables>(DisplayTaskDocument, options);
        }
export type DisplayTaskQueryHookResult = ReturnType<typeof useDisplayTaskQuery>;
export type DisplayTaskLazyQueryHookResult = ReturnType<typeof useDisplayTaskLazyQuery>;
export type DisplayTaskQueryResult = Apollo.QueryResult<DisplayTaskQuery, DisplayTaskQueryVariables>;
export const ListThreadsDocument = gql`
    query ListThreads($filters: ThreadFilter, $ordering: [ThreadOrder!]! = [{lastMessageAt: DESC}], $pagination: OffsetPaginationInput, $inFolder: ID, $inRole: FolderRole) {
  threads(filters: $filters, ordering: $ordering, pagination: $pagination) {
    ...ListThread
  }
}
    ${ListThreadFragmentDoc}`;

/**
 * __useListThreadsQuery__
 *
 * To run a query within a React component, call `useListThreadsQuery` and pass it any options that fit your needs.
 * When your component renders, `useListThreadsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useListThreadsQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *      ordering: // value for 'ordering'
 *      pagination: // value for 'pagination'
 *      inFolder: // value for 'inFolder'
 *      inRole: // value for 'inRole'
 *   },
 * });
 */
export function useListThreadsQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ListThreadsQuery, ListThreadsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ListThreadsQuery, ListThreadsQueryVariables>(ListThreadsDocument, options);
      }
export function useListThreadsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ListThreadsQuery, ListThreadsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ListThreadsQuery, ListThreadsQueryVariables>(ListThreadsDocument, options);
        }
export type ListThreadsQueryHookResult = ReturnType<typeof useListThreadsQuery>;
export type ListThreadsLazyQueryHookResult = ReturnType<typeof useListThreadsLazyQuery>;
export type ListThreadsQueryResult = Apollo.QueryResult<ListThreadsQuery, ListThreadsQueryVariables>;
export const GetThreadDocument = gql`
    query GetThread($id: ID!) {
  thread(id: $id) {
    ...Thread
  }
}
    ${ThreadFragmentDoc}`;

/**
 * __useGetThreadQuery__
 *
 * To run a query within a React component, call `useGetThreadQuery` and pass it any options that fit your needs.
 * When your component renders, `useGetThreadQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useGetThreadQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useGetThreadQuery(baseOptions: ApolloReactHooks.QueryHookOptions<GetThreadQuery, GetThreadQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<GetThreadQuery, GetThreadQueryVariables>(GetThreadDocument, options);
      }
export function useGetThreadLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<GetThreadQuery, GetThreadQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<GetThreadQuery, GetThreadQueryVariables>(GetThreadDocument, options);
        }
export type GetThreadQueryHookResult = ReturnType<typeof useGetThreadQuery>;
export type GetThreadLazyQueryHookResult = ReturnType<typeof useGetThreadLazyQuery>;
export type GetThreadQueryResult = Apollo.QueryResult<GetThreadQuery, GetThreadQueryVariables>;
export const ThreadMessageIdsDocument = gql`
    query ThreadMessageIds($id: ID!) {
  thread(id: $id) {
    id
    account {
      id
    }
    messages {
      id
    }
  }
}
    `;

/**
 * __useThreadMessageIdsQuery__
 *
 * To run a query within a React component, call `useThreadMessageIdsQuery` and pass it any options that fit your needs.
 * When your component renders, `useThreadMessageIdsQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useThreadMessageIdsQuery({
 *   variables: {
 *      id: // value for 'id'
 *   },
 * });
 */
export function useThreadMessageIdsQuery(baseOptions: ApolloReactHooks.QueryHookOptions<ThreadMessageIdsQuery, ThreadMessageIdsQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ThreadMessageIdsQuery, ThreadMessageIdsQueryVariables>(ThreadMessageIdsDocument, options);
      }
export function useThreadMessageIdsLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ThreadMessageIdsQuery, ThreadMessageIdsQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ThreadMessageIdsQuery, ThreadMessageIdsQueryVariables>(ThreadMessageIdsDocument, options);
        }
export type ThreadMessageIdsQueryHookResult = ReturnType<typeof useThreadMessageIdsQuery>;
export type ThreadMessageIdsLazyQueryHookResult = ReturnType<typeof useThreadMessageIdsLazyQuery>;
export type ThreadMessageIdsQueryResult = Apollo.QueryResult<ThreadMessageIdsQuery, ThreadMessageIdsQueryVariables>;
export const ThreadsCountDocument = gql`
    query ThreadsCount($filters: ThreadFilter) {
  threadsCount(filters: $filters)
}
    `;

/**
 * __useThreadsCountQuery__
 *
 * To run a query within a React component, call `useThreadsCountQuery` and pass it any options that fit your needs.
 * When your component renders, `useThreadsCountQuery` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the query, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useThreadsCountQuery({
 *   variables: {
 *      filters: // value for 'filters'
 *   },
 * });
 */
export function useThreadsCountQuery(baseOptions?: ApolloReactHooks.QueryHookOptions<ThreadsCountQuery, ThreadsCountQueryVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useQuery<ThreadsCountQuery, ThreadsCountQueryVariables>(ThreadsCountDocument, options);
      }
export function useThreadsCountLazyQuery(baseOptions?: ApolloReactHooks.LazyQueryHookOptions<ThreadsCountQuery, ThreadsCountQueryVariables>) {
          const options = {...defaultOptions, ...baseOptions}
          return ApolloReactHooks.useLazyQuery<ThreadsCountQuery, ThreadsCountQueryVariables>(ThreadsCountDocument, options);
        }
export type ThreadsCountQueryHookResult = ReturnType<typeof useThreadsCountQuery>;
export type ThreadsCountLazyQueryHookResult = ReturnType<typeof useThreadsCountLazyQuery>;
export type ThreadsCountQueryResult = Apollo.QueryResult<ThreadsCountQuery, ThreadsCountQueryVariables>;
export const WatchAuthSessionDocument = gql`
    subscription WatchAuthSession($state: String!) {
  authSession(state: $state) {
    ...AuthSession
  }
}
    ${AuthSessionFragmentDoc}`;

/**
 * __useWatchAuthSessionSubscription__
 *
 * To run a query within a React component, call `useWatchAuthSessionSubscription` and pass it any options that fit your needs.
 * When your component renders, `useWatchAuthSessionSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useWatchAuthSessionSubscription({
 *   variables: {
 *      state: // value for 'state'
 *   },
 * });
 */
export function useWatchAuthSessionSubscription(baseOptions: ApolloReactHooks.SubscriptionHookOptions<WatchAuthSessionSubscription, WatchAuthSessionSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<WatchAuthSessionSubscription, WatchAuthSessionSubscriptionVariables>(WatchAuthSessionDocument, options);
      }
export type WatchAuthSessionSubscriptionHookResult = ReturnType<typeof useWatchAuthSessionSubscription>;
export type WatchAuthSessionSubscriptionResult = Apollo.SubscriptionResult<WatchAuthSessionSubscription>;
export const MailChangesDocument = gql`
    subscription MailChanges($account: ID) {
  mailChanges(account: $account) {
    accountId
    pending
    failed
    pushed
  }
}
    `;

/**
 * __useMailChangesSubscription__
 *
 * To run a query within a React component, call `useMailChangesSubscription` and pass it any options that fit your needs.
 * When your component renders, `useMailChangesSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMailChangesSubscription({
 *   variables: {
 *      account: // value for 'account'
 *   },
 * });
 */
export function useMailChangesSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<MailChangesSubscription, MailChangesSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<MailChangesSubscription, MailChangesSubscriptionVariables>(MailChangesDocument, options);
      }
export type MailChangesSubscriptionHookResult = ReturnType<typeof useMailChangesSubscription>;
export type MailChangesSubscriptionResult = Apollo.SubscriptionResult<MailChangesSubscription>;
export const MailboxSyncsDocument = gql`
    subscription MailboxSyncs {
  mailboxSyncs {
    accountId
    created
    updated
    deleted
    more
    folders
  }
}
    `;

/**
 * __useMailboxSyncsSubscription__
 *
 * To run a query within a React component, call `useMailboxSyncsSubscription` and pass it any options that fit your needs.
 * When your component renders, `useMailboxSyncsSubscription` returns an object from Apollo Client that contains loading, error, and data properties
 * you can use to render your UI.
 *
 * @param baseOptions options that will be passed into the subscription, supported options are listed on: https://www.apollographql.com/docs/react/api/react-hooks/#options;
 *
 * @example
 * const { data, loading, error } = useMailboxSyncsSubscription({
 *   variables: {
 *   },
 * });
 */
export function useMailboxSyncsSubscription(baseOptions?: ApolloReactHooks.SubscriptionHookOptions<MailboxSyncsSubscription, MailboxSyncsSubscriptionVariables>) {
        const options = {...defaultOptions, ...baseOptions}
        return ApolloReactHooks.useSubscription<MailboxSyncsSubscription, MailboxSyncsSubscriptionVariables>(MailboxSyncsDocument, options);
      }
export type MailboxSyncsSubscriptionHookResult = ReturnType<typeof useMailboxSyncsSubscription>;
export type MailboxSyncsSubscriptionResult = Apollo.SubscriptionResult<MailboxSyncsSubscription>;