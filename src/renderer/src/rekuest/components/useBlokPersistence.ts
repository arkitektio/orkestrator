import * as React from 'react';
import {Arkitekt} from '@/core/connection/arkitekt/host';
import {
  componentStateStore,
  openBlokPersistence,
  type BlokComponentStateStore,
  type BlokLocal,
  type BlokPersistScope,
  type BlokPersistence,
} from '@arkitektio/bsx/renderer/persist';

/**
 * What a blok is opened for, as part of where its kept values live: a value kept
 * while it showed one dataset is that dataset's, and another opening starts from
 * the defaults. A structure argument counts by what it is (`__identifier`,
 * `object`), every value with its keys sorted, so the same arguments always give
 * the same key. No arguments, no suffix: such a blok keeps what it always kept.
 */
export const argsScopeKey = (args: unknown): string => {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if ('__identifier' in record && 'object' in record) return [record.__identifier, String(record.object)];
      return Object.keys(record)
        .sort()
        .map(key => [key, canonical(record[key])]);
    }
    return value ?? null;
  };
  if (!args || typeof args !== 'object' || Object.keys(args as object).length === 0) return '';
  return JSON.stringify(canonical(args));
};

/** The materialization's id, narrowed to the arguments it is opened for. */
const scopedTo = (materializedBlok: string, args: unknown): string => {
  const key = argsScopeKey(args);
  return key ? `${materializedBlok}|args=${key}` : materializedBlok;
};

/** Whose kept values these are: the hub (its id, else its address) and the user of the active profile. */
const usePersistScope = (): Omit<BlokPersistScope, 'materializedBlok'> | null => {
  const identity = Arkitekt.useActiveProfile()?.identity;
  const hub = identity?.hubId ?? identity?.baseUrl;
  const user = identity?.userId;
  return React.useMemo(() => (hub && user ? {hub, user} : null), [hub, user]);
};

/**
 * The locals this device keeps for a materialization (the `<local persist />`
 * nodes, their values by runtime id): `undefined` while they are read, `null`
 * when there is nothing to keep (the blok persists no local, or nobody is
 * signed in to keep it for). Opened again when the persisted local nodes, the
 * hub or the user change.
 */
export const useBlokPersistence = (
  materializedBlok: string,
  locals: ReadonlyArray<BlokLocal> | null | undefined,
  args?: unknown,
): BlokPersistence | null | undefined => {
  const keptAs = scopedTo(materializedBlok, args);
  const scope = usePersistScope();
  const nodes = (locals ?? [])
    .filter(local => local.persist)
    .map(local => local.node)
    .join('\u0000');
  const wanted = scope && nodes ? `${JSON.stringify([scope.hub, scope.user, keptAs])}\u0000${nodes}` : null;
  const [opened, setOpened] = React.useState<{for: string; persistence: BlokPersistence} | null>(null);
  // Read when the blok is opened, not followed: new defaults alone open nothing again.
  const declared = React.useRef(locals);
  React.useEffect(() => {
    declared.current = locals;
  });

  React.useEffect(() => {
    if (!wanted || !scope) return;
    let cancelled = false;
    void openBlokPersistence({scope: {...scope, materializedBlok: keptAs}, locals: declared.current ?? []}).then(persistence => {
      if (!cancelled) setOpened({for: wanted, persistence});
    });
    return () => {
      cancelled = true;
    };
  }, [keptAs, scope, wanted]);

  if (!wanted) return null;
  return opened?.for === wanted ? opened.persistence : undefined;
};

/**
 * Where the components of a materialization keep their own state by id
 * (`<Scene id="main" persist>`): per (hub, user, materialized blok, component
 * id, the arguments it is opened for) on this device. Null when nobody is signed in to keep it for.
 */
export const useBlokComponentStore = (materializedBlok: string, args?: unknown): BlokComponentStateStore | null => {
  const scope = usePersistScope();
  const keptAs = scopedTo(materializedBlok, args);
  return React.useMemo(() => (scope ? componentStateStore({...scope, materializedBlok: keptAs}) : null), [keptAs, scope]);
};
