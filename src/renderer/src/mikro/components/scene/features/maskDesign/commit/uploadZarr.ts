import { AwsClient } from "aws4fetch";

import {
  FinishZarrUploadDocument,
  RefreshMaskZarrUploadDocument,
  RequestZarrUploadDocument,
  type FinishZarrUploadMutation,
  type RefreshMaskZarrUploadMutation,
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

type Grant = ZarrUploadGrantFragment;

/** Renew credentials this long before they lapse. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

/**
 * One level's upload, opened when its first file arrives: a grant, PUTs kept
 * `parallelism` deep (a `put` returns once its PUT has STARTED, so the bake
 * keeps reading while files fly), the grant renewed for the same key before
 * it lapses (`refreshZarrUpload`: a large base can take longer to read than
 * an hour), and `finish` — every PUT landed, then `zarr.json`, then
 * `finishZarrUpload` — answering the store's id.
 */
export class ZarrLevelUpload {
  private grant: Grant | null = null;
  private aws: AwsClient | null = null;
  private expiresAt = 0;
  private opening: Promise<void> | null = null;
  private readonly inFlight = new Set<Promise<void>>();
  private failure: unknown = null;
  readonly progress: ZarrUploadProgress = { done: 0, total: 0, bytesDone: 0, bytesTotal: 0 };

  constructor(
    private readonly client: MikroClient,
    private readonly datalayer: string,
    private readonly options: {
      shape: readonly number[];
      chunks: readonly number[];
      parallelism?: number;
      onProgress?: (progress: ZarrUploadProgress) => void;
      signal?: AbortSignal;
    },
  ) {}

  async put(relative: string, bytes: Uint8Array): Promise<void> {
    this.check();
    await this.ready();
    while (this.inFlight.size >= Math.max(1, this.options.parallelism ?? DEFAULT_PARALLELISM)) {
      await Promise.race(this.inFlight);
      this.check();
    }
    this.progress.total += 1;
    this.progress.bytesTotal += bytes.byteLength;
    const flight: Promise<void> = this.send(relative, bytes, "application/octet-stream")
      .catch((reason) => {
        this.failure ??= reason;
      })
      .finally(() => this.inFlight.delete(flight));
    this.inFlight.add(flight);
  }

  /** Every PUT landed, then `zarr.json`, then the store is finished. Answers its id. */
  async finish(metadata: Uint8Array): Promise<string> {
    await this.ready();
    await Promise.all(this.inFlight);
    this.check();
    this.progress.total += 1;
    this.progress.bytesTotal += metadata.byteLength;
    await this.send(ZARR_JSON, metadata, "application/json");
    const finished = (await this.client.mutate({
      mutation: FinishZarrUploadDocument,
      variables: { input: { storeId: this.grant!.store, valid: true } },
    })) as { data?: FinishZarrUploadMutation };
    const store = finished.data?.finishZarrUpload;
    if (!store) throw new ZarrUploadError("The datalayer would not finish the zarr upload.");
    return store.id;
  }

  private check(): void {
    if (this.options.signal?.aborted) throw new DOMException("The upload was cancelled.", "AbortError");
    if (this.failure) throw this.failure;
  }

  private ready(): Promise<void> {
    this.opening ??= this.open();
    return this.opening;
  }

  private async open(): Promise<void> {
    const requested = (await this.client.mutate({
      mutation: RequestZarrUploadDocument,
      variables: { input: { shape: [...this.options.shape], chunks: [...this.options.chunks], version: "3" } },
    })) as { data?: RequestZarrUploadMutation };
    const grant = requested.data?.requestZarrUpload;
    if (!grant) throw new ZarrUploadError("The datalayer refused a zarr upload grant.");
    this.adopt(grant);
  }

  private adopt(grant: Grant): void {
    this.grant = grant;
    this.expiresAt = Date.now() + Math.max(0, grant.expiresIn) * 1000;
    this.aws = new AwsClient({
      accessKeyId: grant.accessKey,
      secretAccessKey: grant.secretKey,
      sessionToken: grant.sessionToken,
      service: "s3",
      region: regionOf(grant),
    });
  }

  private async fresh(): Promise<AwsClient> {
    if (Date.now() > this.expiresAt - REFRESH_MARGIN_MS) {
      this.opening = (async () => {
        const refreshed = (await this.client.mutate({
          mutation: RefreshMaskZarrUploadDocument,
          variables: { input: { storeId: this.grant!.store } },
        })) as { data?: RefreshMaskZarrUploadMutation };
        const grant = refreshed.data?.refreshZarrUpload;
        if (!grant) throw new ZarrUploadError("The datalayer would not renew the upload's credentials.");
        this.adopt(grant);
      })();
      await this.opening;
    }
    return this.aws!;
  }

  private async send(relative: string, bytes: Uint8Array, contentType: string): Promise<void> {
    this.check();
    const aws = await this.fresh();
    const grant = this.grant!;
    const response = await aws.fetch(objectUrl(this.datalayer, grant.bucket, grant.key, relative), {
      method: "PUT",
      body: bytes as unknown as BodyInit,
      headers: { "Content-Type": contentType },
      signal: this.options.signal,
    });
    if (!response.ok) {
      throw new ZarrUploadError(`Uploading ${relative} failed: ${response.status} ${response.statusText}`);
    }
    this.progress.done += 1;
    this.progress.bytesDone += bytes.byteLength;
    this.options.onProgress?.({ ...this.progress });
  }
}

/** Ship one in-memory array: every file, `zarr.json` last. Answers the store's id. */
export const uploadZarrArray = async (
  client: MikroClient,
  datalayer: string,
  files: ReadonlyMap<string, Uint8Array>,
  options: ConstructorParameters<typeof ZarrLevelUpload>[2],
): Promise<string> => {
  const metadata = files.get(ZARR_JSON);
  if (!metadata) throw new ZarrUploadError(`The array has no ${ZARR_JSON}; nothing to register.`);
  const upload = new ZarrLevelUpload(client, datalayer, options);
  for (const [path, bytes] of files) if (path !== ZARR_JSON) await upload.put(path, bytes);
  return upload.finish(metadata);
};
