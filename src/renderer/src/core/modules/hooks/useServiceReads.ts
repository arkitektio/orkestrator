import { gql } from "@apollo/client";
import { useMemo } from "react";

import { Arkitekt } from "@/core/connection/arkitekt/host";
import { installedModules } from "@/core/modules/host/host";
import { resolveServiceClient } from "@/core/modules/host/operations";
import type { BlokReadExecutor } from "@arkitektio/bsx/renderer/runtime/reads";

/** The structures the module of `service` declares, by identifier (`@mikro/scene`). */
const structuresOf = (service: string): ReadonlySet<string> =>
  new Set(
    installedModules()
      .filter((definition) => definition.manifest.namespace === service)
      .flatMap((definition) => (definition.manifest.models ?? []).map((model) => model.identifier)),
  );

/**
 * A read's data with every object that is one of the service's structures made a structure
 * reference too: a `Scene` of mikro gains `object` (its id) and `__identifier`
 * (`@mikro/scene`), so a blok passes it where a structure is taken (`value={found}`). An
 * object with a field of either name of its own is left as it is.
 */
export const asStructures = (value: unknown, service: string, known: ReadonlySet<string>): unknown => {
  if (Array.isArray(value)) return value.map((item) => asStructures(item, service, known));
  if (value === null || typeof value !== "object") return value;
  const entries = Object.entries(value as Record<string, unknown>).map(
    ([key, child]) => [key, asStructures(child, service, known)] as const,
  );
  const out: Record<string, unknown> = Object.fromEntries(entries);
  const { __typename: typename, id } = out;
  if (typeof typename === "string" && (typeof id === "string" || typeof id === "number") && !("object" in out) && !("__identifier" in out)) {
    const identifier = `@${service}/${typename.toLowerCase()}`;
    if (known.has(identifier)) {
      out.object = String(id);
      out.__identifier = identifier;
    }
  }
  return out;
};

/**
 * Runs a blok's declared reads (`queries`, `subscriptions`) on the session's
 * client for their service. The blok runtime checks that a query is a query and
 * a subscription a subscription before anything is sent; this only runs them.
 * Never from the cache: nothing here knows how their fields merge.
 */
export const useServiceReads = (): BlokReadExecutor => {
  const store = Arkitekt.useStoreApi();

  return useMemo<BlokReadExecutor>(
    () => ({
      query: async (service, document, variables, signal) => {
        const client = resolveServiceClient(store.getState(), service);
        if (!client) throw new Error(`The ${service} service is not connected.`);
        const result = await client.query({
          query: gql(document),
          variables,
          fetchPolicy: "no-cache",
          // Its own request, never one shared with an identical query in flight: each run
          // aborts its request when the runtime asks again (React mounts effects twice in
          // development, variables settle), and a deduplicated run waiting on the aborted
          // request would fail with it -- read as "Couldn't reach the server".
          context: { fetchOptions: { signal }, queryDeduplication: false },
        });
        return asStructures(result.data ?? {}, service, structuresOf(service)) as Record<string, unknown>;
      },
      subscribe: (service, document, variables, sink) => {
        const client = resolveServiceClient(store.getState(), service);
        if (!client) {
          sink.error(new Error(`The ${service} service is not connected.`));
          return () => undefined;
        }
        const subscription = client
          .subscribe({ query: gql(document), variables, fetchPolicy: "no-cache" })
          .subscribe({
            next: (result) =>
              sink.next(asStructures(result.data ?? {}, service, structuresOf(service)) as Record<string, unknown>),
            error: (error: unknown) => sink.error(error),
            complete: () => sink.complete(),
          });
        return () => subscription.unsubscribe();
      },
    }),
    [store],
  );
};
