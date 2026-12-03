import { AwsClient } from "aws4fetch";

import {
  FinishZarrUploadDocument,
  RequestZarrUploadDocument,
  type FinishZarrUploadMutation,
  type RequestZarrUploadMutation,
  type ZarrUploadGrantFragment,
} from "@/mikro/api/graphql";
import type { MikroClient } from "@/core/data/zarr/store/types";
import { ZARR_JSON } from "../zarr/maskZarr";

/**
 * Ship one baked level (an in-memory zarr v3 array) to the datalayer:
 * grant → signed PUTs → finish. The same shape as the fabriks writer
 * (`features/meshes/fabriks/writer/fabriksUpload.ts`, which this feature may
 * not import): the grant scopes a PREFIX, every file lands under
 * `<datalayer>/<bucket>/<grant.key>/<path>`, and **`zarr.json` goes last,
 * alone** — it is what makes the prefix an array, so a failure before it
 * leaves nothing a reader would open.
 *
 * Only the files given are written; a mask's background chunks are simply
 * not among them (see `bakeMask.ts`).
 */

export class ZarrUploadError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ZarrUploadError";
  }
}

export type ZarrUploadProgress = { done: number; total: number; bytesDone: number; bytesTotal: number };

const DEFAULT_PARALLELISM = 4;

const objectUrl = (datalayer: string, bucket: string, key: string, relative: string): string =>
  `${datalayer.replace(/\/+$/, "")}/${bucket}/${key.replace(/^\/+|\/+$/g, "")}/${relative}`;

/**
 * SigV4 signs the region into its credential scope, so the PUT cannot be
 * signed without it. The grant names it (arkitekt-datalayer ≥ 3.2.0); an
 * empty one is refused before anything is written.
 */
const regionOf = (grant: ZarrUploadGrantFragment): string => {
  const region = grant.region;
  if (!region) {
    throw new ZarrUploadError(
      "The datalayer's zarr upload grant does not say which region to sign for, so the mask cannot be uploaded.",
    );
  }
  return region;
};

export const uploadZarrArray = async (
  client: MikroClient,
  datalayer: string,
  files: ReadonlyMap<string, Uint8Array>,
  options: {
    shape: readonly number[];
    chunks: readonly number[];
    parallelism?: number;
    onProgress?: (progress: ZarrUploadProgress) => void;
    signal?: AbortSignal;
  },
): Promise<string> => {
  const metadata = files.get(ZARR_JSON);
  if (!metadata) throw new ZarrUploadError(`The array has no ${ZARR_JSON}; nothing to register.`);

  let bytesTotal = 0;
  for (const bytes of files.values()) bytesTotal += bytes.byteLength;

  const requested = (await client.mutate({
    mutation: RequestZarrUploadDocument,
    variables: { input: { shape: [...options.shape], chunks: [...options.chunks], version: "3" } },
  })) as { data?: RequestZarrUploadMutation };
  const grant = requested.data?.requestZarrUpload;
  if (!grant) throw new ZarrUploadError("The datalayer refused a zarr upload grant.");

  const aws = new AwsClient({
    accessKeyId: grant.accessKey,
    secretAccessKey: grant.secretKey,
    sessionToken: grant.sessionToken,
    service: "s3",
    region: regionOf(grant),
  });

  const progress: ZarrUploadProgress = { done: 0, total: files.size, bytesDone: 0, bytesTotal };
  const put = async (relative: string, bytes: Uint8Array, contentType: string): Promise<void> => {
    if (options.signal?.aborted) throw new DOMException("The upload was cancelled.", "AbortError");
    const response = await aws.fetch(objectUrl(datalayer, grant.bucket, grant.key, relative), {
      method: "PUT",
      body: bytes as unknown as BodyInit,
      headers: { "Content-Type": contentType },
      signal: options.signal,
    });
    if (!response.ok) {
      throw new ZarrUploadError(`Uploading ${relative} failed: ${response.status} ${response.statusText}`);
    }
    progress.done += 1;
    progress.bytesDone += bytes.byteLength;
    options.onProgress?.({ ...progress });
  };

  const queue = [...files].filter(([path]) => path !== ZARR_JSON);
  const workers = Array.from({ length: Math.max(1, options.parallelism ?? DEFAULT_PARALLELISM) }, async () => {
    while (queue.length > 0) {
      const [path, bytes] = queue.shift()!;
      await put(path, bytes, "application/octet-stream");
    }
  });
  await Promise.all(workers);

  await put(ZARR_JSON, metadata, "application/json");

  const finished = (await client.mutate({
    mutation: FinishZarrUploadDocument,
    variables: { input: { storeId: grant.store, valid: true } },
  })) as { data?: FinishZarrUploadMutation };
  const store = finished.data?.finishZarrUpload;
  if (!store) throw new ZarrUploadError("The datalayer would not finish the zarr upload.");
  return store.id;
};
