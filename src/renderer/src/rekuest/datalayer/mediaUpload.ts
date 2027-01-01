import type { ApolloClient } from "@apollo/client";
import { MediaUploadError, putWithGrant } from "@/core/data/s3/putObject";
import {
  FinishMediaUploadDocument,
  RequestMediaUploadDocument,
  type FinishMediaUploadMutation,
  type FinishMediaUploadMutationVariables,
  type RequestMediaUploadMutation,
  type RequestMediaUploadMutationVariables,
} from "@/rekuest/api/graphql";

/** Upload a picture to rekuest's own media store and return its id: an `@rekuest/mediastore`. */
export const uploadRekuestMedia = async (
  client: ApolloClient<unknown>,
  datalayer: string,
  blob: Blob,
  fileName: string,
): Promise<string> => {
  const contentType = blob.type || "application/octet-stream";
  const requested = await client.mutate<RequestMediaUploadMutation, RequestMediaUploadMutationVariables>({
    mutation: RequestMediaUploadDocument,
    variables: { input: { originalFileName: fileName, contentType, fileSize: blob.size } },
  });
  const grant = requested.data?.requestMediaUpload;
  if (!grant) throw new MediaUploadError("The datalayer refused an upload grant");

  await putWithGrant(datalayer, grant, blob, contentType);

  const finished = await client.mutate<FinishMediaUploadMutation, FinishMediaUploadMutationVariables>({
    mutation: FinishMediaUploadDocument,
    variables: { input: { storeId: grant.store, valid: true } },
  });
  const store = finished.data?.finishMediaUpload;
  if (!store) throw new MediaUploadError("The datalayer would not finalize the upload");
  return store.id;
};
