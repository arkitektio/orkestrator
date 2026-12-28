import { useOperation } from "@/core/modules/hooks/useOperation";
import type { JSONObject } from "@/core/types";
import {
  type ApprovableReleaseFragment,
  GetApprovableReleaseDocument,
  ListReleaseApprovalsDocument,
  useApproveReleaseMutation,
} from "../api/graphql";

/** What the user limits a mandate to; nothing by default. */
export type MandateLimits = {
  agentDeviceId?: string | null;
  maxClients?: number | null;
  expiresInDays?: number | null;
  settingPicks?: { key: string; value: string }[];
};

/**
 * Authorize a release: a lok mandate lets the deployer app `agent` start it
 * signed in as you, recorded as a kabinet approval pinned to the release's
 * digest. Answers with the approval's id.
 */
export const useAuthorizeRelease = () => {
  const createMandate = useOperation<{ id: string }>("lok.createMandate");
  const revokeMandate = useOperation("lok.revokeMandate");
  const [approve] = useApproveReleaseMutation();

  return async (release: ApprovableReleaseFragment, agent: string, limits: MandateLimits = {}): Promise<string> => {
    const mandate = await createMandate({
      agent,
      manifest: release.mandateManifest as JSONObject,
      attestation: release.approvalDigest,
      agentDeviceId: limits.agentDeviceId ?? null,
      maxClients: limits.maxClients ?? null,
      expiresInDays: limits.expiresInDays ?? null,
      settingPicks: limits.settingPicks ?? [],
    });
    try {
      const result = await approve({
        variables: { input: { release: release.id, mandate: mandate.id, agent, digest: release.approvalDigest } },
        // Awaited: the deploy step reads the new approval from the refetched release.
        awaitRefetchQueries: true,
        refetchQueries: [
          { query: GetApprovableReleaseDocument, variables: { id: release.id } },
          ListReleaseApprovalsDocument,
        ],
      });
      const id = result.data?.approveRelease.id;
      if (!id) throw new Error("Kabinet did not record the approval");
      return id;
    } catch (cause) {
      // A mandate with no approval is a standing grant nothing tracks: take
      // it back rather than leave it live in lok.
      await revokeMandate({ id: mandate.id }).catch(() => undefined);
      throw cause;
    }
  };
};
