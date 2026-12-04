import { applyTransportPolicy } from "@/core/connection/arkitekt/alias/transportPolicy";
import { getPlatform } from "@/core/util/platform";
import { createStore, type StoreApi } from "zustand/vanilla";
import {
  applyRendererBudgetSettings,
  registerRendererSettingsWriter,
} from "../renderer/rendererBudget";
import { setBrandBase, setBrandSource } from "./brandTheme";
import { defaultSettings, type Settings, settingsValidator } from "./validator";

const SETTINGS_KEY = "wasser-settings";

/** What main answered for the last global-shortcut change (see GlobalShortcutService). */
export type GlobalShortcutStatus = {
  status: "ok" | "off" | "taken" | "invalid";
  accelerator: string | null;
};

export type SettingsStoreState = {
  settings: Settings | undefined;
  /** Null until main has answered (and always in the web build). */
  globalShortcutStatus: GlobalShortcutStatus | null;
  setSettings: (settings: Settings) => void;
  hydrate: () => void;
  setDefaultSettings: (settings: Settings) => void;
};

export type SettingsStore = StoreApi<SettingsStoreState> & {
  cleanup: () => void;
  /** Apply settings another window saves; returns the unsubscribe. */
  followOtherWindows: () => () => void;
};

/**
 * Parse settings, filling what is missing from `fallbackSettings`.
 *
 * A field that fails validation costs only itself: it takes its value from
 * `keep` (the settings in force, on a write) or the fallback, and every other
 * field survives. Parsing all-or-nothing used to throw the whole object away
 * for one stale enum value — at boot that wrote the defaults back over the
 * user's brand, zoom and backdrop for good.
 */
function normalizeSettings(
  value: unknown,
  fallbackSettings: Settings,
  keep?: Settings,
): Settings | undefined {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const definedEntries = Object.fromEntries(
    Object.entries(value as object).filter(([, entryValue]) => entryValue !== undefined),
  );
  const candidate = { ...fallbackSettings, ...definedEntries };

  let data: Settings;
  const result = settingsValidator.safeParse(candidate);
  if (result.success) {
    data = result.data;
  } else {
    const repair = keep ?? fallbackSettings;
    const failed = [
      ...new Set(
        result.error.issues
          .map((issue) => issue.path[0])
          .filter((key): key is keyof Settings => typeof key === "string"),
      ),
    ];
    const salvaged = settingsValidator.safeParse({
      ...candidate,
      ...Object.fromEntries(failed.map((key) => [key, repair[key]])),
    });
    if (!salvaged.success) {
      console.error("Invalid settings", salvaged.error);
      return undefined;
    }
    console.warn("[settings] invalid fields left as they were:", failed, result.error);
    data = salvaged.data;
  }

  // Detection switched off means nothing detected is kept, whoever wrote the
  // settings — the snapshot must not outlive the permission to take it.
  if (!data.telemetryDetectHardware && data.rendererHardware) {
    return { ...data, rendererHardware: null };
  }

  return data;
}

function applyBrandSettings(settings: Settings) {
  // The variables are shared with the scene tint, so they are written through
  // `brandTheme` rather than set here directly — see that module.
  setBrandSource(settings.brandSource);
  setBrandBase({ hue: settings.brandHue, chroma: settings.brandChroma });
}

/**
 * The page zoom has two halves. Main zooms the whole webContents (a Chromium
 * zoom factor, so the page's viewers and drag maths keep one coordinate
 * space); the chrome counters it with CSS `zoom: calc(1 / var(--page-zoom))`
 * so the rail stays at a fixed native size (`.chrome-zoom` in `index.css`,
 * `ChromeSurface.tsx`). The token is only ever the factor main was actually
 * asked for: in the web build nothing zooms the window, so the rail must not
 * counter a zoom that never happened.
 */
function applyZoomLevel(zoomLevel: number) {
  const bridged = typeof window !== "undefined" && !!window.api;
  if (bridged) {
    window.api.setZoomLevel(zoomLevel).catch(console.error);
  }
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--page-zoom", String(bridged ? zoomLevel : 1));
  }
}

/**
 * The translucent sidebar has two halves. Main switches the OS effect on the
 * window; the page has to stop painting under the rail, which the `rail-glass`
 * class on the root does (`.rail-glass body` and the `glass:` variant in
 * `index.css`). Neither half applies where the platform cannot draw it, so
 * the web build and Linux keep the flat rail whatever the stored value says.
 */
function applyRailGlass(enabled: boolean, transparency: number, notifyMain: boolean) {
  if (typeof document === "undefined") return;
  const platform = getPlatform();
  const supported = platform === "darwin" || platform === "win32";
  const on = enabled && supported;
  const root = document.documentElement;
  root.classList.toggle("rail-glass", on);
  // The share of the sidebar colour painted back over the blur. The page
  // reads it in `index.css`; 0 is the bare OS blur, 1 the flat rail. Pure
  // CSS, so a change of amount never has to cross to main.
  root.style.setProperty("--rail-glass-tint", String(1 - transparency));
  if (supported && notifyMain) {
    window.api?.windowControls?.setRailGlass?.(on);
  }
}

/**
 * Hand the system-wide shortcut to main, which owns the OS registration and
 * persists it for the next boot. Main may refuse (another app holds the
 * combination): its answer goes to the store for the settings page to show.
 * Absent in the web build, where there is no main process to ask.
 */
function applyGlobalShortcut(
  accelerator: string | null,
  report: (status: GlobalShortcutStatus) => void,
) {
  if (typeof window === "undefined") return;
  const setGlobalShortcut = window.api?.palette?.setGlobalShortcut;
  if (!setGlobalShortcut) return;
  setGlobalShortcut(accelerator).then(report, (error: unknown) => {
    console.warn("[palette] could not set the global shortcut", error);
  });
}

/** The scene's debug panel kept its two budget overrides in keys of their own
 * before they became settings. */
const LEGACY_RENDERER_KEYS = {
  rendererGpuBudgetMB: "orkestrator.volumeBudgetMB",
  rendererDecodeCacheMB: "orkestrator.decodeCacheMB",
} as const;

/**
 * Carry a pre-settings budget override over, once: the value becomes the
 * setting (unless one is already there) and the old key is removed either way,
 * so there is a single place the number can live.
 */
function migrateLegacyRendererOverrides(settings: Settings): Settings {
  let next = settings;
  for (const [field, key] of Object.entries(LEGACY_RENDERER_KEYS) as [
    keyof typeof LEGACY_RENDERER_KEYS,
    string,
  ][]) {
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    localStorage.removeItem(key);
    const mb = Number(raw);
    if (next[field] === null && Number.isFinite(mb) && mb > 0) {
      next = { ...next, [field]: mb };
    }
  }
  return next;
}

export function createSettingsStore(
  initialDefaultSettings: Settings = defaultSettings,
): SettingsStore {
  let currentDefaultSettings = initialDefaultSettings;
  let isHydrating = false;

  /**
   * Validate and adopt `nextSettings`; save them only when `persist`. A
   * change that ARRIVES from another window is already in localStorage —
   * saving it back is what made two windows ping-pong whenever they disagree
   * about the shape of the blob (one running code that knows a field the
   * other strips): each re-save was a "change" to the other, forever.
   */
  const commit = (nextSettings: Settings, persist: boolean) => {
    const previousSettings = store.getState().settings;
    const normalizedSettings = normalizeSettings(
      nextSettings,
      currentDefaultSettings,
      previousSettings,
    );
    // A write that cannot be made valid is refused, not stored as
    // "no settings": that would unmount the whole app behind
    // `SettingsProvider`'s loading screen.
    if (!normalizedSettings) {
      console.error("Refused a settings write that could not be validated");
      return;
    }
    if (persist) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizedSettings));
    }

    applyBrandSettings(normalizedSettings);
    applyRendererBudgetSettings(normalizedSettings);
    applyTransportPolicy(normalizedSettings);

    if (
      isHydrating ||
      normalizedSettings.defaultZoomLevel !== previousSettings?.defaultZoomLevel
    ) {
      applyZoomLevel(normalizedSettings.defaultZoomLevel);
    }

    const glassToggled =
      isHydrating || normalizedSettings.railGlass !== previousSettings?.railGlass;
    if (
      glassToggled ||
      normalizedSettings.railGlassTransparency !== previousSettings?.railGlassTransparency
    ) {
      applyRailGlass(
        normalizedSettings.railGlass,
        normalizedSettings.railGlassTransparency,
        glassToggled,
      );
    }

    if (
      isHydrating ||
      normalizedSettings.globalPaletteShortcut !== previousSettings?.globalPaletteShortcut
    ) {
      applyGlobalShortcut(normalizedSettings.globalPaletteShortcut, (status) =>
        store.setState({ globalShortcutStatus: status }),
      );
    }
    store.setState({ settings: normalizedSettings });
  };

  const store = createStore<SettingsStoreState>(() => ({
    settings: undefined,
    globalShortcutStatus: null,
    setSettings: (nextSettings) => commit(nextSettings, true),
    hydrate: () => {
      let localSettings: Settings | undefined;
      isHydrating = true;
      try {
        const serializedSettings = localStorage.getItem(SETTINGS_KEY);
        if (serializedSettings) {
          localSettings = normalizeSettings(
            JSON.parse(serializedSettings),
            currentDefaultSettings,
          );
          if (localSettings) {
            console.log("Settings loaded from local storage");
          }
        }
      } catch (error) {
        console.error(error);
        localSettings = undefined;
      }

      if (!localSettings) console.log("Could not load settings from local storage");
      store
        .getState()
        .setSettings(migrateLegacyRendererOverrides(localSettings ?? currentDefaultSettings));
      isHydrating = false;
    },
    setDefaultSettings: (settings) => {
      currentDefaultSettings = settings;
    },
  }));

  // The scene's debug panel changes the renderer budget from outside React;
  // it does so through this store, so the change is saved and shown in
  // Settings → Renderer like any other.
  const writeRendererSettings = (patch: Partial<Settings>) => {
    const settings = store.getState().settings;
    if (settings) store.getState().setSettings({ ...settings, ...patch });
  };
  registerRendererSettingsWriter(writeRendererSettings);

  const extendedStore = store as SettingsStore;
  extendedStore.cleanup = () => {
    return;
  };
  // Every window of the app keeps its own store over the same localStorage
  // key; a change saved in one (Settings open in a popout, the quick bar) must
  // reach the others, or each window keeps the colour it booted with. The
  // `storage` event fires only in the OTHER windows, and what arrives is
  // adopted WITHOUT being saved back (`commit`), so two windows can never
  // ping-pong — not even when their code disagrees about which fields exist.
  extendedStore.followOtherWindows = () => {
    if (typeof window === "undefined") return () => undefined;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SETTINGS_KEY || !event.newValue) return;
      try {
        const next = normalizeSettings(JSON.parse(event.newValue), currentDefaultSettings);
        if (next) commit(next, false);
      } catch (error) {
        console.error(error);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  };

  return extendedStore;
}
