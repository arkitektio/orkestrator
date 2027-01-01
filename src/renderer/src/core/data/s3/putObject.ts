import { AwsClient } from "aws4fetch";

/**
 * Writing a blob to the datalayer with an upload grant, whichever service issued it.
 *
 * Signed with `aws4fetch`, the same signer the viewer already uses for reads
 * (the zarr read path in `lib/zarr/store`). The main process has
 * an `@aws-sdk` uploader (`main/modules/BigFileUploadService.ts`) but it streams
 * from a FILE PATH — a canvas blob never touches disk, so it cannot be reused.
 * Its grant handling is what this mirrors: path-style addressing against the
 * datalayer endpoint, and `bucket`/`key` from the grant.
 */

export class MediaUploadError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "MediaUploadError";
  }
}

/** Path-style S3 object URL: MinIO (the usual datalayer) is not virtual-hosted. */
const objectUrl = (datalayer: string, bucket: string, key: string): string =>
  `${datalayer.replace(/\/+$/, "")}/${bucket}/${key.replace(/^\/+/, "")}`;

/** The grant fields a PUT needs, whatever kind of store it writes. */
export type PutGrant = {
  accessKey: string;
  secretKey: string;
  sessionToken: string;
  region: string;
  bucket: string;
  key: string;
  maxBytes?: number | null;
};

/** PUT `blob` with `grant`, refusing up front what the grant's byte cap would. */
export const putWithGrant = async (datalayer: string, grant: PutGrant, blob: Blob, contentType: string): Promise<void> => {
  // The grant caps the object size; a PUT over it fails at S3 with an opaque
  // 403, so check it here where the number is still in hand.
  if (grant.maxBytes && blob.size > grant.maxBytes) {
    throw new MediaUploadError(
      `Upload is ${blob.size} bytes, over the datalayer's ${grant.maxBytes}-byte limit`,
    );
  }

  const aws = new AwsClient({
    accessKeyId: grant.accessKey,
    secretAccessKey: grant.secretKey,
    sessionToken: grant.sessionToken,
    service: "s3",
    region: grant.region,
  });

  const response = await aws.fetch(objectUrl(datalayer, grant.bucket, grant.key), {
    method: "PUT",
    body: blob,
    headers: { "Content-Type": contentType },
  });

  if (!response.ok) {
    // Leave the store row invalid: finishing is what promotes it, so simply
    // not calling it is how a failed upload is abandoned.
    throw new MediaUploadError(
      `Upload failed: ${response.status} ${response.statusText}`,
    );
  }
};
