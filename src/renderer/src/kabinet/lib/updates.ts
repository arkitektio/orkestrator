import { describeCapability } from "./capabilities";
import type { MandateStatus } from "./mandates";

type UpdateLike = {
  asksForMore: boolean;
  scopes: readonly string[];
  requirements: readonly { service: string }[];
  settings: readonly { key: string }[];
  capabilities: readonly Parameters<typeof describeCapability>[0][];
  release: { settings: readonly unknown[] };
};

/**
 * Whether updating needs the user to review it. Not when it asks for nothing
 * the running release did not, and nothing they chose for that one would be
 * lost: limits on its mandate, or the values its settings read.
 */
export const needsReview = (update: UpdateLike, mandate: MandateStatus | undefined): boolean =>
  update.asksForMore || update.release.settings.length > 0 || !mandate?.live || mandate.limited !== false;

/** What the update asks for besides, in words; none when only the images change. */
export const additions = (update: UpdateLike): string[] => [
  ...update.scopes,
  ...update.requirements.map((requirement) => requirement.service),
  ...update.settings.map((setting) => `setting ${setting.key}`),
  ...update.capabilities.map(describeCapability),
];

/** An engine that heartbeats does so about once a minute. */
const SILENT_AFTER_MS = 5 * 60 * 1000;

/** Whether the engine stopped reporting: the statuses of its pods are then what it last said. */
export const isSilent = (backend: { instanceId?: string | null; lastHeartbeat: string }, now = Date.now()): boolean =>
  Boolean(backend.instanceId) && now - new Date(backend.lastHeartbeat).getTime() > SILENT_AFTER_MS;
