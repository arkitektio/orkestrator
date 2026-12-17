import { useDatalayerEndpoint } from "@/core/connection/arkitekt/host";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { freeSpot } from "@/core/model/affine";
import { DEFAULT_MODEL_POLICY, modelRef } from "@/core/model/glb";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import {
  AssetPolicyDocument,
  type AssetPolicyQuery,
  ThingsDocument,
  useCreateAssetMutation,
  useCreateThingMutation,
  useRequestAssetUploadMutation,
} from "@/rekuest/api/graphql";
import { useRekuest } from "@/rekuest/api/hooks";
import { instantiate, loadModel } from "@arkitektio/bsx/renderer/bloks/scene/loadModel";
import { FileBox } from "lucide-react";
import { useRef, useState } from "react";
import * as THREE from "three";
import { useRoomPlacing } from "../../components/space/useRoomPlacing";
import { type NewThingFormProps, SURFACE_LABEL } from "./NewBoxForm";

/** A picked model file: its bytes, its reference, and the box it takes (meters, x y z). */
type Picked = { file: File; bytes: Uint8Array; ref: string; footprint: [number, number, number] };

const mm = (box: readonly number[]) => box.map((value) => Math.round(value * 1000)).join(" × ");

/**
 * A thing of the room drawn by a 3D model (a .glb file): a bench, an instrument, a shelf as
 * modelled. It is a surface thing like a box (dynamic slots), its footprint the model's
 * bounds, put down on a free spot of the floor. The file is checked here, then uploaded as the thing's model.
 */
export const NewModelForm = (props: NewThingFormProps) => {
  const client = useRekuest();
  const endpoint = useDatalayerEndpoint();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [reading, setReading] = useState(false);
  const [pickError, setPickError] = useState<unknown>(null);
  const [name, setName] = useState("");
  const [create] = useCreateThingMutation({ refetchQueries: [ThingsDocument] });
  const [requestUpload] = useRequestAssetUploadMutation();
  const [createAsset] = useCreateAssetMutation();
  const { place } = useRoomPlacing(props.space, props.room);
  const desktop = !!window.api?.uploadBigFile && !!window.api?.getFilePath;

  /** Read, verify and measure the file before anything is made: a refused model makes no thing. */
  const pick = async (file: File) => {
    setPickError(null);
    setPicked(null);
    setReading(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ref = await modelRef(bytes);
      const { data } = await client.query<AssetPolicyQuery>({ query: AssetPolicyDocument });
      const policy = { ...DEFAULT_MODEL_POLICY, ...data.assetPolicy.model };
      const root = instantiate(await loadModel(ref, async () => bytes, policy)).root;
      const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
      setPicked({ file, bytes, ref, footprint: [size.x, size.y, size.z] });
      if (!name.trim()) setName(file.name.replace(/\.(glb|gltf)$/i, ""));
    } catch (problem) {
      setPickError(problem);
    } finally {
      setReading(false);
    }
  };

  const { submit, submitting } = useDialogSubmit(
    async () => {
      if (!picked || !endpoint) return;
      const { data } = await create({
        variables: { input: { name: name.trim(), label: SURFACE_LABEL, model: picked.ref, extent: picked.footprint, dynamicSlots: true, space: props.space } },
      });
      const thing = data?.createThing.id;
      if (!thing) return;
      // The thing now declares its model: upload the bytes and record them.
      const grant = (await requestUpload({ variables: { input: { ref: picked.ref, size: picked.bytes.byteLength } } })).data?.requestAssetUpload;
      if (!grant) throw new Error("The server issued no upload grant.");
      await window.api.uploadBigFile({ uploadId: crypto.randomUUID(), path: window.api.getFilePath(picked.file), grant, endpointUrl: endpoint });
      await createAsset({ variables: { input: { ref: picked.ref, store: grant.store } } });
      await place(thing, freeSpot(props.taken));
      return thing;
    },
    { errorTitle: "Couldn't add the model", onSuccess: (thing) => thing && props.onAdded?.(thing) },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>New from a model</DialogTitle>
        <DialogDescription>A thing of the room drawn by a 3D model (.glb, in meters): other things are put down on it, as on a box.</DialogDescription>
      </DialogHeader>
      <DialogForm
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          {!desktop && <p className="text-sm text-muted-foreground">Models can only be added from the desktop app.</p>}
          <input
            ref={input}
            type="file"
            accept=".glb,model/gltf-binary"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void pick(file);
              event.target.value = "";
            }}
          />
          <Button type="button" variant="outline" className="self-start" disabled={!desktop || reading} onClick={() => input.current?.click()}>
            <FileBox className="size-4" />
            {reading ? "Checking the model…" : picked ? "Choose another file" : "Choose a .glb file"}
          </Button>
          {picked && (
            <p className="text-sm">
              {picked.file.name} <span className="text-muted-foreground">· {mm(picked.footprint)} mm</span>
            </p>
          )}
          <ErrorNote error={pickError} title="This model can't be used" />
          <div className="flex flex-col gap-1">
            <Label htmlFor="model-name">Name</Label>
            <Input id="model-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Bench" />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={props.onBack}>
            Back
          </Button>
          <Button type="submit" disabled={submitting || !picked || !name.trim() || !endpoint}>
            {submitting ? "Uploading…" : "Add"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </>
  );
};
