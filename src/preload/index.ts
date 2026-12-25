import { contextBridge, ipcRenderer, webUtils } from "electron";
import { electronAPI } from "@electron-toolkit/preload";
import { Assign } from "../main/message";
import type { ChromeTheme, ChromeThemeSource, WindowChromeState } from "../main/modules/WindowManager";
import type { DialogRequest as ForwardedDialog } from "../main/modules/QuickPaletteWindow";
import {
  DOCTOR_INTERFACES_CHANNEL,
  DOCTOR_NETWORK_CHANNEL,
} from "../main/doctor/protocol";
import type {
  NetworkProbeResult,
  ProbeNetworkRequest,
  VpnInterface,
} from "../main/doctor/protocol";
import type {
  VoiceCatalogEntry,
  VoiceEvent,
  VoiceModelState,
  VoicePortsPayload,
  VoiceStartConfig,
  VoiceStatusPayload,
} from "../main/voice/protocol";
import {
  BLUETOOTH_AVAILABILITY_CHANNEL,
  BLUETOOTH_CONNECT_CHANNEL,
  BLUETOOTH_DEVICES_CHANNEL,
  BLUETOOTH_DISCONNECT_CHANNEL,
  BLUETOOTH_DISCONNECTED_CHANNEL,
  BLUETOOTH_NOTIFICATION_CHANNEL,
  BLUETOOTH_NOTIFY_START_CHANNEL,
  BLUETOOTH_NOTIFY_STOP_CHANNEL,
  BLUETOOTH_READ_CHANNEL,
  BLUETOOTH_SCAN_START_CHANNEL,
  BLUETOOTH_SCAN_STOP_CHANNEL,
  BLUETOOTH_WRITE_CHANNEL,
  type BluetoothAvailability,
  type BluetoothCharacteristicRef,
  type BluetoothConnectResult,
  type BluetoothDisconnected,
  type BluetoothNotification,
  type BluetoothScanEvent,
  type BluetoothScanRequest,
  type BluetoothWriteRequest,
} from "../main/bluetooth/protocol";
import {
  EDUROAM_EAP_CONFIG_CHANNEL,
  EDUROAM_SEARCH_CHANNEL,
  WIFI_PROFILES_DELETE_CHANNEL,
  WIFI_PROFILES_LIST_CHANNEL,
  WIFI_PROFILES_SAVE_CHANNEL,
  type EduroamInstitution,
  type WifiProfile,
  type WifiProfileList,
} from "../main/wifi/protocol";
import {
  FPBASE_FETCH_CHANNEL,
  FPBASE_KEPT_CHANNEL,
  FPBASE_SEARCH_CHANNEL,
  type FluorophoreSpectrum,
  type FpbaseEntry,
} from "../main/fpbase/protocol";
import {
  MESH_CLAIM_CHANNEL,
  MESH_JOIN_CHANNEL,
  MESH_EVENT_CHANNEL,
  MESH_FIREWALL_CHANNEL,
  MESH_MEDIA_BRIDGE_CHANNEL,
  MESH_LOCK_INIT_CHANNEL,
  MESH_LOCK_SIGN_CHANNEL,
  MESH_PING_CHANNEL,
  MESH_RESTART_CHANNEL,
  MESH_STATUS_CHANNEL,
  type MeshClaimRequest,
  type MeshJoinRequest,
  type MeshEvent,
  type MeshFirewallState,
  type MeshMediaBridgeRequest,
  type MeshMediaBridgeResult,
  type MeshLockInitRequest,
  type MeshLockInitResult,
  type MeshLockSignRequest,
  type MeshLockSignResult,
  type MeshPingRequest,
  type MeshPingResult,
  type MeshStatusPayload,
} from "../main/mesh/protocol";
import { NETWORK_CHANGED_CHANNEL, type NetworkChange } from "../main/network/protocol";
import { TRUST_DISCOVERY_HOSTS_CHANNEL, TRUST_FAKTS_HOSTS_CHANNEL, TRUST_SEED_HOSTS_CHANNEL } from "../main/trust/protocol";
import { PROFILE_BOOK_STORAGE_KEY, trustOfProfileBook, type TrustPayload } from "../main/trust/hosts";

// Seed main's certificate trust with the stored profiles' hosts before any page
// script can make a request: Chromium caches a refusal, so a self-signed host
// asked before main knows it would stay refused (main/trust/protocol.ts). The
// renderer keeps the set current from here on.
try {
  const raw = window.localStorage.getItem(PROFILE_BOOK_STORAGE_KEY);
  if (raw) ipcRenderer.sendSync(TRUST_SEED_HOSTS_CHANNEL, trustOfProfileBook(JSON.parse(raw)));
} catch (error) {
  console.warn("[trust] Could not seed the trusted hosts:", error);
}

// Subscribe `cb` to an ipcRenderer channel and return the disposer. Every
// event listener exposed to the renderer must be removable, otherwise each
// React remount stacks another listener on the shared ipcRenderer.
const subscribe = <T,>(channel: string, cb: (payload: T) => void): (() => void) => {
  const listener = (_e: unknown, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

// Custom APIs for renderer
const api = {
  getFilePath: (file: File) => {
    return webUtils.getPathForFile(file);
  },
  startFakts: async (url: string) => {
    return ipcRenderer.send("fakts-start", url);
  },
  inspectElectronAgent: () =>
    ipcRenderer.invoke("agent:inspect-electron-agent"),

  downloadFromUrl: (url: string) =>
    ipcRenderer.invoke("download-from-url", { url }),
  startDrag: (structure) => {
    ipcRenderer.send("ondragstart", structure);
  },
  openSecondWindow: (path: string) => {
    ipcRenderer.send("open-second-window", path);
  },
  getNodeId: () => ipcRenderer.invoke("get-node-id"),
  /** Which hosts may present a self-signed certificate (`main/trust/protocol.ts`). */
  trust: {
    setFaktsHosts: (trust: TrustPayload): Promise<void> => ipcRenderer.invoke(TRUST_FAKTS_HOSTS_CHANNEL, trust),
    allowDiscoveryHosts: (trust: TrustPayload): Promise<void> => ipcRenderer.invoke(TRUST_DISCOVERY_HOSTS_CHANNEL, trust),
  },
  /** Wipes everything this computer stored and relaunches as a fresh install. */
  factoryReset: () => ipcRenderer.invoke("app:factory-reset"),
  /**
   * The renderer draws the title bar, so it needs the frame's controls and its
   * state. `onStateChanged` returns a disposer for the reason `subscribe`
   * documents: without it every React remount stacks another listener on the
   * shared ipcRenderer.
   */
  windowControls: {
    minimize: () => ipcRenderer.send("window:minimize"),
    toggleMaximize: () => ipcRenderer.send("window:maximize-toggle"),
    close: () => ipcRenderer.send("window:close"),
    /** The application menu as a native popup, at page coordinates (CSS px). */
    popupAppMenu: (x: number, y: number) => ipcRenderer.send("window:popup-app-menu", x, y),
    /** Whether the pointer is over any of our windows right now. */
    pointerInApp: (): Promise<boolean> => ipcRenderer.invoke("window:pointer-in-app"),
    getState: () => ipcRenderer.invoke("window:get-state"),
    onStateChanged: (cb: (state: WindowChromeState) => void) =>
      subscribe<WindowChromeState>("window:state-changed", cb),
    /**
     * The frame has parts the renderer cannot paint — the background Chromium
     * shows during a resize, the Windows overlay glyphs — so it is told the
     * resolved theme and colours them itself.
     */
    setTheme: (theme: ChromeTheme, source?: ChromeThemeSource) =>
      ipcRenderer.send("window:set-theme", theme, source),
    /**
     * The translucent sidebar is the OS blurring the desktop behind the
     * window, which only main can switch on (`vibrancy` / `backgroundMaterial`).
     * Global: one preference, every window follows it.
     */
    setRailGlass: (enabled: boolean) => ipcRenderer.send("window:set-rail-glass", enabled),
    /**
     * macOS: show or hide this window's traffic lights. The floating rail hides
     * them while it is tucked away (they would sit over the page) and shows them
     * as it slides in. A no-op on the other platforms.
     */
    setWindowButtonsVisible: (visible: boolean) =>
      ipcRenderer.send("window:set-buttons-visible", visible),
  },
  /**
   * Deep links land here: main asks the renderer to open a path as a tab
   * rather than spawning a window. Returns a disposer, like every listener.
   */
  tabs: {
    onOpen: (cb: (payload: { path: string }) => void) =>
      subscribe<{ path: string }>("tabs:open", cb),
  },
  /**
   * Dialogs the quick bar forwards to this (main) window: pushed while it is
   * up, or waiting in main for a renderer that was still booting.
   */
  dialogs: {
    onOpen: (cb: (request: ForwardedDialog) => void) => subscribe<ForwardedDialog>("dialogs:open", cb),
    takePending: (): Promise<ForwardedDialog | null> => ipcRenderer.invoke("dialogs:take-pending"),
  },
  /**
   * The system-wide palette shortcut and the floating quick bar it summons
   * (main's GlobalShortcutService + QuickPaletteWindow). `setGlobalShortcut`
   * swaps the OS registration and says whether it took (another app may hold
   * it); the `*Quick*` calls are the quick-bar window's side of the protocol.
   */
  palette: {
    setGlobalShortcut: (
      accelerator: string | null,
    ): Promise<{ status: "ok" | "off" | "taken" | "invalid"; accelerator: string | null }> =>
      ipcRenderer.invoke("palette:set-global-shortcut", accelerator),
    /** Quick bar only: main just showed it. */
    onQuickShown: (cb: () => void) => subscribe<void>("quick:shown", () => cb()),
    hideQuick: () => ipcRenderer.send("quick:hide"),
    /** Hold the bar open through a blur (a dialog or file picker in it). */
    keepQuickOpen: (keep: boolean) => ipcRenderer.send("quick:keepOpen", keep),
    resizeQuick: (size: { height: number; expanded?: boolean }) =>
      ipcRenderer.send("quick:resize", size),
    /** Open a path as a tab in the main window (and hide the bar). */
    openInMain: (path: string) => ipcRenderer.send("quick:open-in-main", path),
    /** Open a registry dialog in the main window (and hide the bar). Throws if `request` does not clone. */
    openDialogInMain: (request: ForwardedDialog) => ipcRenderer.send("quick:open-dialog-in-main", request),
  },
  reloadWindow: () => ipcRenderer.invoke("reload-window"),
  forceReloadWindow: () => ipcRenderer.invoke("force-reload-window"),
  openDevTools: () => ipcRenderer.invoke("open-devtools"),
  toggleDevTools: () => ipcRenderer.invoke("toggle-devtools"),
  setZoomLevel: (zoomLevel: number) => ipcRenderer.invoke("set-zoom-level", zoomLevel),
  getZoomLevel: () => ipcRenderer.invoke("get-zoom-level"),
  openWebbrowser: (url: string) => ipcRenderer.invoke("open-webbrowser", url),
  reportIssue: (opts: {
    title?: string;
    extra?: string;
    includeScreenshot?: boolean;
    labels?: string[];
    template?: string;
    hardware?: string[];
    body?: string;
  }) => ipcRenderer.invoke("arkitekt.reportIssue", opts),
  /** A bug report's main-process part; nothing here sends anything (see main/diagnostics.ts). */
  diagnostics: {
    info: () => ipcRenderer.invoke("diagnostics:info"),
    mainLog: () => ipcRenderer.invoke("diagnostics:main-log"),
    capture: () => ipcRenderer.invoke("diagnostics:capture"),
    save: (args: { name: string; content: string }) => ipcRenderer.invoke("diagnostics:save", args),
  },
  openFilePicker: () => ipcRenderer.invoke("dialog:openFile"),
  uploadBigFile: (opts: { uploadId: string; path: string; grant: any; endpointUrl: string }) => ipcRenderer.invoke("upload:bigFile", opts),
  /** Fetch an asset from the URL its app names as its source: hashed while downloading, kept in a temporary file. */
  fetchAsset: (opts: { url: string; maxSize: number; allowPrivate?: boolean }) => ipcRenderer.invoke("asset:fetch", opts),
  discardAsset: (opts: { path: string }) => ipcRenderer.invoke("asset:discard", opts),
  cancelBigFile: (opts: { uploadId: string; }) => ipcRenderer.invoke("upload:cancel", opts),
  sampleBigFile: (opts: { path: string }) => ipcRenderer.invoke("upload:sample", opts),
  digestBigFile: (opts: { path: string }) => ipcRenderer.invoke("upload:digest", opts),
  scanDropped: (opts: { paths: string[] }) => ipcRenderer.invoke("upload:scanDropped", opts),
  downloadBigFile: (opts: { downloadId: string; grant: any; endpointUrl: string; fileName: string; savePath?: string; }) => ipcRenderer.invoke("download:bigFile", opts),
  cancelBigFileDownload: (opts: { downloadId: string; }) => ipcRenderer.invoke("download:cancel", opts),
  showItemInFolder: (path: string) => ipcRenderer.invoke("shell:showItemInFolder", { path }),
  openPath: (path: string) => ipcRenderer.invoke("shell:openPath", { path }),
  hardware: {
    /** What GPU and how much memory this computer has (main's HardwareService). */
    probe: () => ipcRenderer.invoke("hardware:probe"),
  },
  gpuChecks: {
    /** Which WebGPU safety checks this run has, and the next launch will (main's GpuChecksService). */
    get: () => ipcRenderer.invoke("gpu-checks:get"),
    set: (checks: "all" | "no-bounds" | "none") => ipcRenderer.invoke("gpu-checks:set", checks),
    relaunch: () => ipcRenderer.invoke("gpu-checks:relaunch"),
  },
  /**
   * EXPERIMENTAL: the MCP server in main (`src/main/mcp`). The settings card
   * switches it; the main window's bridge (`core/mcp`) answers what main asks.
   */
  mcp: {
    get: () => ipcRenderer.invoke("mcp:get"),
    setEnabled: (enabled: boolean) => ipcRenderer.invoke("mcp:set-enabled", enabled),
    rotateToken: () => ipcRenderer.invoke("mcp:rotate-token"),
    installInClaude: () => ipcRenderer.invoke("mcp:install-in-claude"),
    onRequest: (cb: (request: unknown) => void) => subscribe<unknown>("mcp:request", cb),
    respond: (response: unknown) => ipcRenderer.send("mcp:response", response),
  },
  onDownloadProgress: (downloadId: string, cb: (data: any) => void) => {
    const channel = `download-progress-${downloadId}`;
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onDownloadError: (downloadId: string, cb: (data: any) => void) => {
    const channel = `download-error-${downloadId}`;
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onUploadProgress: (uploadId: string, cb: (data: any) => void) => {
    const channel = `upload-progress-${uploadId}`;
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onUploadError: (uploadId: string, cb: (data: any) => void) => {
    const channel = `upload-error-${uploadId}`;
    const listener = (_e: any, data: any) => cb(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  /**
   * Voice input. The engine lives in the main process (a utilityProcess with
   * the speech model); the renderer starts and stops it, asks for a session's
   * MessagePorts, and hears every state change through `onEvent`. The ports
   * themselves arrive through `window.postMessage` (see the bottom of this
   * file), not through this bridge.
   */
  voice: {
    start: (config: VoiceStartConfig): Promise<VoiceStatusPayload> =>
      ipcRenderer.invoke("voice:start", config),
    stop: (): Promise<VoiceStatusPayload> => ipcRenderer.invoke("voice:stop"),
    status: (): Promise<VoiceStatusPayload> => ipcRenderer.invoke("voice:status"),
    catalog: (): Promise<VoiceCatalogEntry[]> => ipcRenderer.invoke("voice:catalog"),
    requestPorts: (): Promise<VoicePortsPayload> => ipcRenderer.invoke("voice:request-ports"),
    onEvent: (cb: (event: VoiceEvent) => void) => subscribe<VoiceEvent>("voice:event", cb),
    models: {
      list: (): Promise<VoiceModelState[]> => ipcRenderer.invoke("voice:models:list"),
      ensure: (args: { modelId: string; modelHost?: string }): Promise<VoiceModelState[]> =>
        ipcRenderer.invoke("voice:models:ensure", args),
      remove: (args: { modelId: string }): Promise<VoiceModelState[]> =>
        ipcRenderer.invoke("voice:models:remove", args),
      cancel: (args: { modelId: string }): Promise<void> =>
        ipcRenderer.invoke("voice:models:cancel", args),
    },
  },
  /**
   * Connection diagnostics. The renderer cannot tell a DNS failure from a
   * refused connection from a rejected certificate — `fetch` reports all three
   * as "Failed to fetch" — so the probing happens in main and the renderer
   * only interprets the results.
   */
  doctor: {
    probeNetwork: (request: ProbeNetworkRequest): Promise<NetworkProbeResult[]> =>
      ipcRenderer.invoke(DOCTOR_NETWORK_CHANNEL, request),
    probeInterfaces: (): Promise<VpnInterface[]> => ipcRenderer.invoke(DOCTOR_INTERFACES_CHANNEL),
  },
  /**
   * Organisation meshes: the built-in userspace Tailscale node per mesh. A
   * mesh belongs to a profile and lives in the profile book; the window only
   * claims its active profile's mesh, which main validates, and hands main a
   * one-shot key to join with. The sidecar binary and its arguments are fixed
   * in main.
   */
  mesh: {
    status: (): Promise<MeshStatusPayload> => ipcRenderer.invoke(MESH_STATUS_CHANNEL),
    claim: (request: MeshClaimRequest): Promise<MeshStatusPayload> => ipcRenderer.invoke(MESH_CLAIM_CHANNEL, request),
    join: (request: MeshJoinRequest): Promise<MeshStatusPayload> => ipcRenderer.invoke(MESH_JOIN_CHANNEL, request),
    ping: (request: MeshPingRequest): Promise<MeshPingResult[]> => ipcRenderer.invoke(MESH_PING_CHANNEL, request),
    lockSign: (request: MeshLockSignRequest): Promise<MeshLockSignResult> =>
      ipcRenderer.invoke(MESH_LOCK_SIGN_CHANNEL, request),
    lockInit: (request: MeshLockInitRequest): Promise<MeshLockInitResult> =>
      ipcRenderer.invoke(MESH_LOCK_INIT_CHANNEL, request),
    restart: (): Promise<MeshStatusPayload> => ipcRenderer.invoke(MESH_RESTART_CHANNEL),
    firewall: (): Promise<MeshFirewallState> => ipcRenderer.invoke(MESH_FIREWALL_CHANNEL),
    /** The mesh's media bridge, as an ICE server for a media server only on the mesh. */
    mediaBridge: (request: MeshMediaBridgeRequest): Promise<MeshMediaBridgeResult> =>
      ipcRenderer.invoke(MESH_MEDIA_BRIDGE_CHANNEL, request),
    onEvent: (cb: (event: MeshEvent) => void) => subscribe<MeshEvent>(MESH_EVENT_CHANNEL, cb),
  },
  /** The computer's network may have changed: an address came or went, or it woke from sleep. */
  network: {
    onChange: (cb: (change: NetworkChange) => void) => subscribe<NetworkChange>(NETWORK_CHANGED_CHANNEL, cb),
  },
  /**
   * Bluetooth Low Energy through main (a native btleplug addon): GATT
   * primitives only. Events reach only the window that started the scan or
   * opened the connection.
   */
  bluetooth: {
    availability: (): Promise<BluetoothAvailability> => ipcRenderer.invoke(BLUETOOTH_AVAILABILITY_CHANNEL),
    startScan: (request: BluetoothScanRequest): Promise<void> =>
      ipcRenderer.invoke(BLUETOOTH_SCAN_START_CHANNEL, request),
    stopScan: (): Promise<void> => ipcRenderer.invoke(BLUETOOTH_SCAN_STOP_CHANNEL),
    onDevices: (cb: (event: BluetoothScanEvent) => void) => subscribe<BluetoothScanEvent>(BLUETOOTH_DEVICES_CHANNEL, cb),
    connect: (deviceId: string): Promise<BluetoothConnectResult> =>
      ipcRenderer.invoke(BLUETOOTH_CONNECT_CHANNEL, { deviceId }),
    disconnect: (deviceId: string): Promise<void> => ipcRenderer.invoke(BLUETOOTH_DISCONNECT_CHANNEL, { deviceId }),
    read: (ref: BluetoothCharacteristicRef): Promise<Uint8Array> => ipcRenderer.invoke(BLUETOOTH_READ_CHANNEL, ref),
    write: (request: BluetoothWriteRequest): Promise<void> => ipcRenderer.invoke(BLUETOOTH_WRITE_CHANNEL, request),
    startNotifications: (ref: BluetoothCharacteristicRef): Promise<void> =>
      ipcRenderer.invoke(BLUETOOTH_NOTIFY_START_CHANNEL, ref),
    stopNotifications: (ref: BluetoothCharacteristicRef): Promise<void> =>
      ipcRenderer.invoke(BLUETOOTH_NOTIFY_STOP_CHANNEL, ref),
    onNotification: (cb: (event: BluetoothNotification) => void) =>
      subscribe<BluetoothNotification>(BLUETOOTH_NOTIFICATION_CHANNEL, cb),
    onDisconnected: (cb: (event: BluetoothDisconnected) => void) =>
      subscribe<BluetoothDisconnected>(BLUETOOTH_DISCONNECTED_CHANNEL, cb),
  },
  /** Saved Wi-Fi profiles (secrets sealed in main) and the eduroam directory. */
  wifi: {
    list: (): Promise<WifiProfileList> => ipcRenderer.invoke(WIFI_PROFILES_LIST_CHANNEL),
    save: (profile: WifiProfile): Promise<WifiProfileList> => ipcRenderer.invoke(WIFI_PROFILES_SAVE_CHANNEL, profile),
    remove: (id: string): Promise<WifiProfileList> => ipcRenderer.invoke(WIFI_PROFILES_DELETE_CHANNEL, { id }),
    searchEduroam: (query: string): Promise<EduroamInstitution[]> =>
      ipcRenderer.invoke(EDUROAM_SEARCH_CHANNEL, { query }),
    eduroamEapConfig: (eapconfigEndpoint: string): Promise<string> =>
      ipcRenderer.invoke(EDUROAM_EAP_CONFIG_CHANNEL, { eapconfigEndpoint }),
  },
  /** Spectra of dyes and fluorescent proteins from FPbase, kept on this computer once fetched. */
  fpbase: {
    search: (name: string): Promise<FpbaseEntry[]> => ipcRenderer.invoke(FPBASE_SEARCH_CHANNEL, name),
    fetch: (accession: string): Promise<FluorophoreSpectrum> => ipcRenderer.invoke(FPBASE_FETCH_CHANNEL, accession),
    kept: (): Promise<FluorophoreSpectrum[]> => ipcRenderer.invoke(FPBASE_KEPT_CHANNEL),
  },
  initAgent: (context: any) => ipcRenderer.invoke("agent:init", context),
  executeElectron: (task: Assign) => ipcRenderer.invoke("agent:execute", task),
  onAgentYield: (cb: (data: any) => void) => {
    const listener = (_e: unknown, data: any) => cb(data);
    ipcRenderer.on("agent:yield", listener);
    return () => ipcRenderer.removeListener("agent:yield", listener);
  },
  onAgentDone: (cb: (data: any) => void) => {
    const listener = (_e: unknown, data: any) => cb(data);
    ipcRenderer.on("agent:done", listener);
    return () => ipcRenderer.removeListener("agent:done", listener);
  },
  onAgentError: (cb: (data: any) => void) => {
    const listener = (_e: unknown, data: any) => cb(data);
    ipcRenderer.on("agent:error", listener);
    return () => ipcRenderer.removeListener("agent:error", listener);
  },
  onAgentLog: (cb: (data: any) => void) => {
    const listener = (_e: unknown, data: any) => cb(data);
    ipcRenderer.on("agent:log", listener);
    return () => ipcRenderer.removeListener("agent:log", listener);
  },
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("electron", electronAPI);
    contextBridge.exposeInMainWorld("api", api);
    contextBridge.exposeInMainWorld("electronAPI", api);
    contextBridge.exposeInMainWorld("updates", {
      checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
      getChannel: () => ipcRenderer.invoke("get-update-channel"),
      setChannel: (channel: "latest" | "next") => ipcRenderer.invoke("set-update-channel", channel),
      onStatus: (cb: (status: string) => void) => subscribe<string>("updater:status", cb),
      onAvailable: (cb: (info: unknown) => void) => subscribe<unknown>("updater:available", cb),
      onNone: (cb: () => void) => subscribe<unknown>("updater:none", () => cb()),
      onProgress: (cb: (progress: unknown) => void) => subscribe<unknown>("updater:progress", cb),
      onDownloaded: (cb: (info: unknown) => void) => subscribe<unknown>("updater:downloaded", cb),
      onError: (cb: (error: unknown) => void) => subscribe<unknown>("updater:error", cb),
      quitAndInstall: () => ipcRenderer.invoke("quit-and-install"),
    });
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-expect-error (define in dts)
  window.electron = electronAPI;
  // @ts-expect-error (define in dts)
  window.api = api;
  // @ts-expect-error (define in dts)
  window.electronAPI = api;
}

// A voice session's MessagePorts cannot cross the contextBridge, but
// `window.postMessage` can carry them into the main world — Electron's
// documented pattern for context-isolated pages. The page matches on
// `data.type` and takes `event.ports`.
ipcRenderer.on("voice:ports", (event, payload: VoicePortsPayload) => {
  window.postMessage({ type: "voice:ports", ...payload }, "*", event.ports);
});
