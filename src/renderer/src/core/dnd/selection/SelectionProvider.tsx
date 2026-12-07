import React, { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";

import { SelectionContext } from "./SelectionContext";
import { SelectionBox } from "./components/SelectionBox";
import { createSelectionStore } from "./store";
import { useMarquee } from "./useMarquee";
export type ArkitektProps = { children: React.ReactNode };

export const SelectionProvider: React.FC<ArkitektProps> = ({ children }) => {
  // Created once per provider (lazy initializer), never re-created.
  const [store] = useState(createSelectionStore);
  const setFocusIndex = useStore(store, (state) => state.setFocusIndex);

  // The keyboard handlers read `selectables` from the store on demand instead
  // of subscribing to it: subscribing rerendered the provider (and rebound
  // the document listeners) every time a list of cards mounted or unmounted.
  useEffect(() => {
    const listener = {
      handleEvent: (e: KeyboardEvent) => {
        if ((e.key === "ArrowDown" || e.key == "ArrowRight") && e.ctrlKey) {
          store.getState().flushSelectables();
          const count = store.getState().selectables.length;
          setFocusIndex((i) =>
            i === undefined || i >= (count || 0) - 1 ? 0 : i + 1,
          );
        }
        if ((e.key === "ArrowUp" || e.key == "ArrowLeft") && e.ctrlKey) {
          setFocusIndex((i) => (i === undefined || i <= 0 ? 0 : i - 1));
        }
        if (e.key === "Tab") {
          setFocusIndex(undefined);
        }
      },
    };

    const onOutListener = {
      handleEvent: () => {
        setFocusIndex(undefined);
      },
    };

    document.addEventListener("keydown", listener);
    document.addEventListener("click", onOutListener);

    return () => {
      document.removeEventListener("keydown", listener);
      document.removeEventListener("click", onOutListener);
    };
  }, [store, setFocusIndex]);

  // Drag-to-select on any page's empty background (see `useMarquee`). The
  // box is this one element, moved by style while a drag is on.
  const overlayRef = useRef<HTMLDivElement>(null);
  useMarquee(store, overlayRef);

  return (
    <SelectionContext.Provider value={store}>
      {children}
      <div
        ref={overlayRef}
        aria-hidden
        className="pointer-events-none fixed z-50 rounded-sm border border-primary bg-primary/10"
        style={{ display: "none" }}
      />
      <SelectionBox />
    </SelectionContext.Provider>
  );
};
