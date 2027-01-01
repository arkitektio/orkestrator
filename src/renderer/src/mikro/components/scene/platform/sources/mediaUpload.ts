import { MediaUploadError, putWithGrant } from "@/core/data/s3/putObject";
import {
  FinishKulisseUploadDocument,
  FinishMediaUploadDocument,
  RequestKulisseUploadDocument,
  RequestMediaUploadDocument,
  type FinishKulisseUploadMutation,
  type FinishMediaUploadMutation,
  type MediaUploadGrantFragment,
  type RequestKulisseUploadMutation,
  type RequestMediaUploadMutation,
} from "@/mikro/api/graphql";
import type { MikroClient } from "@/core/data/zarr/store/types";

export { MediaUploadError };

/**
 * Uploading a blob to the datalayer as a media file.
 *
 * Three steps, and the middle one is the reason this exists at all:
 *
 *  1. `requestMediaUpload` mints a store row and temporary S3 credentials.
 *  2. The client PUTs the bytes straight to S3 — the server never sees them.
 *  3. `finishMediaUpload` marks the store valid, and its id is what the
 *     `ImageFileLike` scalar wants (`createSceneSnapshot`, `createSnapshot`).
 *
 * The PUT itself is `core/data/s3/putObject`.
 */

const requestGrant = async (
  client: MikroClient,
  input: { originalFileName: string; contentType: string; fileSize: number },
): Promise<MediaUploadGrantFragment> => {
  const result = (await client.mutate({
    mutation: RequestMediaUploadDocument,
    variables: { input },
  })) as { data?: RequestMediaUploadMutation };

  const grant = result.data?.requestMediaUpload;
  if (!grant) throw new MediaUploadError("The datalayer refused an upload grant");
  return grant;
};

/**
 * Upload `blob` and return the media store's id — the `ImageFileLike` value.
 *
 * Throws rather than returning null: every caller so far treats a snapshot as
 * best-effort and swallows this, but which step failed is worth saying out
 * loud, and a null would throw that away.
 */
export const uploadMediaBlob = async (
  client: MikroClient,
  datalayer: string,
  blob: Blob,
  fileName: string,
): Promise<string> => {
  const contentType = blob.type || "application/octet-stream";
  const grant = await requestGrant(client, {
    originalFileName: fileName,
    contentType,
    fileSize: blob.size,
  });

  await putWithGrant(datalayer, grant, blob, contentType);

  const finished = (await client.mutate({
    mutation: FinishMediaUploadDocument,
    variables: { input: { storeId: grant.store, valid: true } },
  })) as { data?: FinishMediaUploadMutation };

  const store = finished.data?.finishMediaUpload;
  if (!store) throw new MediaUploadError("The datalayer would not finalize the upload");
  return store.id;
};

/**
 * Upload a binary glTF as a kulisse store and return its id — the
 * `KulisseLike` value `createFixture` takes. Finishing is where the server
 * reads the file: one that is not a self-contained glTF 2.0 model is refused
 * there, with the reason in the error.
 */
export const uploadKulisseBlob = async (
  client: MikroClient,
  datalayer: string,
  blob: Blob,
  fileName: string,
): Promise<string> => {
  const requested = (await client.mutate({
    mutation: RequestKulisseUploadDocument,
    variables: { input: { originalFileName: fileName, fileSize: blob.size } },
  })) as { data?: RequestKulisseUploadMutation };
  const grant = requested.data?.requestKulisseUpload;
  if (!grant) throw new MediaUploadError("The datalayer refused a model upload grant");

  await putWithGrant(datalayer, grant, blob, "model/gltf-binary");

  const finished = (await client.mutate({
    mutation: FinishKulisseUploadDocument,
    variables: { input: { storeId: grant.store, valid: true } },
  })) as { data?: FinishKulisseUploadMutation };

  const store = finished.data?.finishKulisseUpload;
  if (!store) throw new MediaUploadError("The datalayer would not finalize the model upload");
  return store.id;
};
