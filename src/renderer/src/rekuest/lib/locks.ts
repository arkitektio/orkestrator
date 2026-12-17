/** The slot a lock keeps, or null when it is none of a slot. */
export const slotOfLock = (key: string): string | null => (key.startsWith("slot:") ? key.slice("slot:".length) : null);

/** A lock in words, as what is in use: "holder 1", "bench.left", "microscope's motion". */
export const lockName = (agent: string, key: string): string => {
  if (key === "moving") return agent;
  const slot = slotOfLock(key);
  return slot === null ? `${agent}'s ${key}` : `${agent}.${slot}`;
};
