import * as React from 'react';
import {LOCALS_ROOT, runtimeIdOfPath, useBlokRuntimeStoreApi} from '@arkitektio/bsx/renderer/runtime/index';
import {keptValuesOf, type BlokLocal, type KeptLocals} from '@arkitektio/bsx/renderer/persist';
import {useEntryMemory} from '@/core/tabs/entryMemory';

/**
 * A blok as it was when its history entry was left, so Back shows it as it was
 * (`core/tabs/entryMemory.ts`):
 *
 * - `locals`: the value of EVERY local, persisted or not, by runtime id; seeds
 *   the renderer (`keptValues`) over what the device keeps for `persist`
 *   locals, because this entry's value is the more specific one;
 * - `view`: what components own (the tab a `Tabs` is on, the text in an
 *   unbound input), by runtime id: the renderer's `viewState`.
 *
 * Nothing the host feeds (queries, tasks, states) is kept: that is read again.
 */
type EntryRecord = {locals?: KeptLocals; view?: Record<string, unknown>};

/** bsx's `BlokViewStateStore` (`renderer/viewState`), declared here until the installed bsx has it. */
export type BlokViewState = {read: (key: string) => unknown; write: (key: string, value: unknown) => void};

export type BlokEntryMemory = {
  /** The renderer's `keptValues`: what the device keeps, overridden by what this entry had (when it still fits). */
  keptValues: (persisted: KeptLocals | undefined) => KeptLocals | undefined;
  viewState: BlokViewState;
  /** Mirrors the locals into the entry (`BlokEntryMemorySync`). */
  record: EntryRecord;
};

/**
 * What this history entry keeps for the blok `materializedBlok` drawn on
 * `surface`; null outside a tab. One page can draw the same blok more than
 * once (an action's blok for each task in a list), so each surface keeps its
 * own; a renderer given no surface id keeps nothing rather than share.
 */
export const useBlokEntryMemory = (
  materializedBlok: string,
  surface: string | undefined,
  locals: readonly BlokLocal[] | null | undefined,
): BlokEntryMemory | null => {
  const record = useEntryMemory(surface ? JSON.stringify(['blok', materializedBlok, surface]) : null) as EntryRecord | null;
  // A new entry while the blok stays mounted (a picker pushed `?args=`):
  // it starts from what is on screen now, which only the last record knows.
  const last = React.useRef<EntryRecord | null>(null);
  if (record && last.current && record !== last.current && !record.view && last.current.view) {
    record.view = {...last.current.view};
  }
  last.current = record;
  return React.useMemo(() => {
    if (!record) return null;
    const view = (record.view ??= {});
    return {
      record,
      viewState: {
        read: key => view[key],
        write: (key, value) => {
          view[key] = value;
        },
      },
      keptValues: persisted => {
        // A kept value whose local is gone, or that no longer fits its port (the tree changed), is dropped.
        const {values} = keptValuesOf(record.locals ?? null, (locals ?? []).map(local => ({...local, persist: true})));
        if (Object.keys(values).length === 0) return persisted;
        return {...persisted, ...values};
      },
    };
  }, [locals, record]);
};

/** The value of every local the runtime holds now, by runtime id. */
export const localsOf = (dataModel: unknown): KeptLocals => {
  const found: KeptLocals = {};
  const values = (dataModel as Record<string, unknown> | null)?.[LOCALS_ROOT];
  if (typeof values !== 'object' || values === null) return found;
  for (const [segment, value] of Object.entries(values as Record<string, unknown>)) {
    const runtimeId = runtimeIdOfPath(`${LOCALS_ROOT}/${segment}`);
    if (runtimeId !== null) found[runtimeId] = value;
  }
  return found;
};

/** Inside the renderer: follows the runtime's locals into the entry record. */
export const BlokEntryMemorySync = ({memory}: {memory: BlokEntryMemory}) => {
  const store = useBlokRuntimeStoreApi();
  React.useEffect(() => {
    let seen = store.getState().runtimePathValues;
    memory.record.locals = localsOf(store.getState().dataModel);
    return store.subscribe(state => {
      // Only a written value changes a local; a query landing does not need a pass.
      if (state.runtimePathValues === seen) return;
      seen = state.runtimePathValues;
      memory.record.locals = localsOf(state.dataModel);
    });
  }, [memory, store]);
  return null;
};
