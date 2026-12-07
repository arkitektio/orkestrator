import { DeviceRows, MetadataHeader, MetadataRow, type DeviceLike } from "../MetadataChrome";
import { CtSchematic } from "./CtSchematic";
import { MrSchematic } from "./MrSchematic";
import { RigSchematic } from "./RigSchematic";
import type { CtStateLike } from "./ctScene";
import { MR_SEQUENCE, encodingText, type MrStateLike } from "./mrScene";
import { plain, shown } from "./quantity";
import type { RigStateLike } from "./rigScene";

/**
 * The rig, MR and CT spokes of a coordinate anchor, as the metadata overlay
 * draws them: the schematic (full width, as the light path is), then in rows
 * only what the picture does not already say, then the devices.
 */

type WithDevices = { devices?: readonly DeviceLike[] | null };

const Rows = ({ rows }: { rows: [string, string | null][] }) => (
  <>
    {rows.map(([label, value]) => (value ? <MetadataRow key={label} label={label} value={value} /> : null))}
  </>
);

export const RigSpoke = ({ state }: { state: RigStateLike & WithDevices }) => (
  <div className="flex w-full flex-col gap-1">
    <MetadataHeader>Rig</MetadataHeader>
    <RigSchematic state={state} />
    <DeviceRows devices={state.devices ?? []} />
  </div>
);

export const MrSpoke = ({ state }: { state: MrStateLike & WithDevices }) => {
  const families = (state.sequence ?? []).map((family) => MR_SEQUENCE[family]?.short ?? family).join("/");
  return (
    <div className="flex w-full flex-col gap-1">
      <MetadataHeader>MR</MetadataHeader>
      <MrSchematic state={state} />
      <Rows
        rows={[
          ["sequence", [state.sequenceName, families || null].filter(Boolean).join(" · ") || null],
          ["phase enc.", encodingText(state.phaseEncoding)],
          ["slice enc.", encodingText(state.sliceEncoding)],
          ["readout", shown(state.totalReadoutTime)],
          ["accel.", state.inPlaneAcceleration ? `R ${plain(state.inPlaneAcceleration)}` : null],
          [
            "gradient",
            state.diffusion?.direction?.length
              ? state.diffusion.direction.map((component) => component.toFixed(2)).join(", ")
              : null,
          ],
        ]}
      />
      <DeviceRows devices={state.devices ?? []} />
    </div>
  );
};

export const CtSpoke = ({ state }: { state: CtStateLike & WithDevices }) => (
  <div className="flex w-full flex-col gap-1">
    <MetadataHeader>CT</MetadataHeader>
    <CtSchematic state={state} />
    <Rows
      rows={[
        ["slice", shown(state.sliceThickness)],
        ["kernel", state.convolutionKernel ?? null],
        ["CTDIvol", shown(state.doseIndex)],
        ["exposure", shown(state.exposure)],
        ["projections", state.projections != null ? String(state.projections) : null],
        ["contrast", state.contrastAgent ?? null],
      ]}
    />
    <DeviceRows devices={state.devices ?? []} />
  </div>
);
