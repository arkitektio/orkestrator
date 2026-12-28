import type { CapabilityFragment } from "../api/graphql";

type CapabilityLike = Pick<CapabilityFragment, "kind" | "name"> & Partial<CapabilityFragment>;

/** What a capability hands the app, in the words a person agrees to. */
export const describeCapability = (capability: CapabilityLike): string => {
  switch (capability.kind) {
    case "internet":
      return capability.hosts?.length ? `The internet: ${capability.hosts.join(", ")}` : "The internet";
    case "shared_memory":
      return `${capability.min} MB of shared memory`;
    case "device":
      return capability.deviceClass && capability.deviceClass !== "other"
        ? `A ${capability.deviceClass} device`
        : "A device";
    case "folder":
      return capability.readOnly === false ? "A folder, to write to" : "A folder, to read";
    case "container_engine":
      return "The container engine: full control of the machine";
    case "host_network":
      return "The machine's own network";
    case "linux_capability":
      return `The Linux capability ${capability.cap}`;
    default:
      // A kind from after this Orkestrator.
      return `${capability.name} (${capability.kind})`;
  }
};
