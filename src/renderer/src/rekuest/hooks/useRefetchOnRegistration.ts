import { useEffect, useRef } from "react";
import { useRekuestSession } from "../session/hooks";

/** A reload sends a disconnect, a connect and the registration: one refetch after the last. */
const SETTLE_MS = 750;

/**
 * Calls `refetch` when `agent` registers again (an app's dev mode reloads it on save), so what
 * the agent declared, its bloks, is shown as it is now. The agents feed says only that the agent
 * changed, so a connect or disconnect asks again too.
 */
export const useRefetchOnRegistration = (agent: string | undefined, refetch: () => unknown) => {
  const session = useRekuestSession();
  const latest = useRef(refetch);
  useEffect(() => {
    latest.current = refetch;
  });

  useEffect(() => {
    if (!agent) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = session.watch("agents:org", {
      onData: (item) => {
        const change = item as { update?: { id?: string | number } };
        if (change.update == null || String(change.update.id) !== agent) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => void latest.current(), SETTLE_MS);
      },
      onResync: () => undefined,
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, [agent, session]);
};
