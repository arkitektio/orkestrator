/**
 * The user's own rule about transports, on top of what the hub says
 * (`serviceAlias.ts`): "Require TLS" (Settings → Hub).
 *
 * With it on, an alias that is not TLS is not a candidate at all — not on
 * loopback, not on the mesh — so the alias race (`controller/probe.ts`) is
 * run among the service's `https` addresses only, and a service that has
 * none is reported unreachable, saying why. The reason to want it is as much
 * speed as secrecy: a browser speaks HTTP/2 over TLS only, and over plain
 * HTTP at most six requests per origin are on the wire, which is what makes
 * a store load its chunks one handful at a time.
 *
 * It covers the SERVICES' addresses. The hub itself (lok) is reached at the
 * address the user signed in to, which is theirs to choose.
 *
 * Lives outside React because the connection controller reads it while it
 * checks a service: the settings store applies it (`settingsStore.ts`), and
 * before that store has hydrated it is read straight from the stored blob,
 * so the first check of a boot obeys it too.
 */

/** The settings key (`settingsStore`). Read here for the lazy first load. */
const SETTINGS_KEY = "wasser-settings";

let current: boolean | undefined;
const listeners = new Set<() => void>();

/** Whether only TLS aliases may be used. */
export function tlsRequired(): boolean {
  if (current !== undefined) return current;
  let stored = false;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SETTINGS_KEY) : null;
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    stored = !!parsed && typeof parsed === "object" && (parsed as { requireTls?: unknown }).requireTls === true;
  } catch {
    // Unreadable settings: the default.
  }
  current = stored;
  return current;
}

/** The settings store's hook: adopt the setting, and tell whoever follows it when it moved. */
export function applyTransportPolicy(settings: { requireTls?: boolean }): void {
  const next = settings.requireTls === true;
  const moved = tlsRequired() !== next;
  current = next;
  if (moved) listeners.forEach((listener) => listener());
}

/** Called when the rule changes (the controller re-checks its services). Returns the unsubscribe. */
export function onTransportPolicyChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What a service with addresses but no TLS one is told. Read by people: it ends up as the service's reason. */
export const noTlsAliasMessage = (service: string): string =>
  `${service} has no TLS (https) address, and "Require TLS" is switched on (Settings → Hub).`;
