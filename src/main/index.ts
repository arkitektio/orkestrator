import { electronApp, is, optimizer } from "@electron-toolkit/utils";
import { app, shell, IpcMainEvent, MessageChannelMain, net, powerMonitor, safeStorage, systemPreferences, utilityProcess } from "electron";
import { resolve, join } from "path";
import icon from "../../resources/icon.png?asset";
import { machineId } from "node-machine-id";

// Import custom modules
import { AgentGateway } from "./gateway";
import { registerIssueIpc } from "./issue-reporter";
import { registerDiagnosticsIpc } from "./diagnostics";
import { IpcTransport } from "./modules/IpcTransport";
import { WindowManager } from "./modules/WindowManager";
import { UnloadGuard } from "./modules/UnloadGuard";
import { GlobalShortcutService, electronGlobalShortcutDeps } from "./modules/GlobalShortcutService";
import { QuickPaletteWindow, electronQuickPaletteDeps } from "./modules/QuickPaletteWindow";
import { AppUpdater } from "./modules/AppUpdater";
import { DownloadManager } from "./modules/DownloadManager";
import { AppManager } from "./modules/AppManager";
import { UploadService } from "./modules/UploadService";
import { BigFileUploadService } from "./modules/BigFileUploadService";
import { AssetFetchService } from "./modules/AssetFetchService";
import { BigFileDownloadService } from "./modules/BigFileDownloadService";
import { session, protocol } from "electron";
import { createReadStream } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { normalize, sep } from "node:path";
import { Readable } from "node:stream";
import { ShellService } from "./modules/ShellService";
import { HardwareService } from "./modules/HardwareService";
import { GpuChecksService, applyGpuChecks } from "./modules/GpuChecks";
import { McpService } from "./mcp/McpService";
import Store from "electron-store";
import { BluetoothService } from "./bluetooth/BluetoothService";
import { WifiService } from "./wifi/WifiService";
import { FpbaseService } from "./fpbase/FpbaseService";
import { FactoryResetService, finishFactoryReset } from "./modules/FactoryReset";
import { DoctorService, defaultDoctorDeps } from "./doctor/DoctorService";
import { VoiceService } from "./voice/VoiceService";
import { ModelStore } from "./voice/ModelStore";
import { NetworkWatch } from "./network/NetworkWatch";
import { MeshService } from "./mesh/MeshService";
import { meshdBinaryPath } from "./mesh/meshdLocate";
import { windowsFirewallState } from "./mesh/firewall";
import { spawn } from "node:child_process";
import { hostname as osHostname } from "node:os";
import { APP_ORIGIN, APP_SCHEME } from "./scheme";
import { CertificateTrust } from "./trust/CertificateTrust";

// Minimal extension -> MIME map for the app:// static file handler. Kept inline
// to avoid adding a dependency. text/javascript for .js/.mjs is mandatory (ES
// module scripts are rejected otherwise) and application/wasm is required for
// WebAssembly.instantiateStreaming (zarr codecs, duckdb-wasm).
const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".map": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".data": "application/octet-stream",
  ".txt": "text/plain",
};

function mimeForPath(filePath: string): string {
  const dot = filePath.lastIndexOf(".");
  const ext = dot >= 0 ? filePath.slice(dot).toLowerCase() : "";
  return MIME_TYPES[ext] ?? "application/octet-stream";
}

// Vite emits content-hashed filenames under /assets/ (and some plugins emit
// `name.<hash>.ext` / `name-<hash>.ext` elsewhere); those bytes never change
// for a given URL, so the session cache may keep them forever. index.html is
// the one entry point whose content changes between app versions under the
// same URL, so it must always be revalidated.
const HASHED_ASSET_RE = /[.-][a-f0-9]{8,}\./;

function cacheControlFor(pathname: string): string {
  if (pathname === "/index.html") return "no-cache";
  if (pathname.startsWith("/assets/") || HASHED_ASSET_RE.test(pathname)) {
    return "public, max-age=31536000, immutable";
  }
  return "no-cache";
}

// Origin of the Vite dev server that serves the renderer document in
// development (see WindowManager.createMainWindow), or null when packaged.
function rendererDevOrigin(): string | null {
  const devUrl = process.env["ELECTRON_RENDERER_URL"];
  if (!is.dev || !devUrl) return null;
  try {
    return new URL(devUrl).origin;
  } catch {
    return null;
  }
}

// The machine id is read via a child process (ioreg / wmic / dbus); resolve it
// once and hand every `get-node-id` request the same promise instead of
// blocking the main thread with `machineIdSync` per call.
let nodeIdPromise: Promise<string> | null = null;
function getNodeId(): Promise<string> {
  if (!nodeIdPromise) {
    nodeIdPromise = machineId(true).catch((error) => {
      // Do not memoize a failure — let the next call retry.
      nodeIdPromise = null;
      throw error;
    });
  }
  return nodeIdPromise;
}

// Register the custom `app://` scheme (see ./scheme) as standard + secure. This
// MUST run before the app 'ready' event, hence at module top-level.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
      // V8 code cache. Chromium caches compiled scripts for http(s) only; a
      // custom scheme opts in here (and needs `standard`). Without it every
      // window compiled the renderer bundle from source on every launch: the
      // quick bar and each popout paid that again. Chunk names are content
      // hashed, so a new build never meets a stale cache entry.
      codeCache: true,
    },
  },
]);

// The scene renderer requires WebGPU and no longer has a WebGL2 fallback — a
// machine without it gets an explicit "cannot be rendered" message from the
// scene rather than a degraded picture. This Chromium enables WebGPU by default
// on every platform we ship (Metal / D3D / Vulkan), so no switches are needed
// for that; if that regresses, this is where the flags would go.

// A factory reset requested last run empties userData now, before any
// electron-store below opens its file (see ./modules/FactoryReset). When it
// relaunches for a clean start this process is on its way out.
const exitingForFactoryReset = finishFactoryReset();

// WebGPU safety checks the user chose to drop (Settings → Renderer). A
// Chromium switch, so it must be appended before `ready`.
const gpuChecks = applyGpuChecks(new Store(), app.commandLine);

// Core Services
const appManager = new AppManager();
const transport = new IpcTransport();
// Self-signed certificates are accepted only from the hosts the user's fakts
// name (never arkitekt.live); every other host gets Chromium's own verdict.
const certificateTrust = new CertificateTrust(transport);
const windowManager = new WindowManager(transport);
// The floating quick bar (Alfred-style ⌘K over any app) and the system-wide
// shortcut that summons it. Picks that navigate land as tabs in the main window.
const quickPalette: QuickPaletteWindow = new QuickPaletteWindow(
  transport,
  electronQuickPaletteDeps({
    shouldPrewarm: () => globalShortcutService.isRegistered(),
    mainWindowVisible: () => windowManager.mainWindowVisible,
    openInTab: (path) => windowManager.openInTab(path),
    openDialogInMain: (request) => windowManager.openDialogInMain(request),
    onMainClosed: (listener) => windowManager.onMainClosed(listener),
  }),
);
const globalShortcutService = new GlobalShortcutService(
  transport,
  electronGlobalShortcutDeps(() => quickPalette.toggle()),
);
const appUpdater = new AppUpdater(transport, windowManager);
const downloadManager = new DownloadManager(transport);
const uploadService = new UploadService(transport);
// The mesh sidecar: a userspace Tailscale node per organisation mesh (one Go
// process, `tools/meshd`, hosting all of them), each with a local proxy. The
// session's PAC script sends a mesh's hosts to its proxy, so the renderer,
// its workers and WebSockets all reach the tailnet with no system VPN. The
// binary ships in `extraResources` and is spawned with a literal argv; every
// setting reaches it as JSON over stdin.
const meshRoot = join(app.getPath("userData"), "mesh");
const meshdBinary = meshdBinaryPath({
  packaged: app.isPackaged,
  resourcesPath: process.resourcesPath,
  appRoot: join(__dirname, "..", ".."),
  platform: process.platform,
  arch: process.arch,
});
const meshService = new MeshService(transport, windowManager, {
  binaryPath: meshdBinary,
  firewall: () => windowsFirewallState(meshdBinary),
  spawn: (binary) => spawn(binary, ["--stdio"], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }),
  stateRoot: meshRoot,
  hostname: `orkestrator-${osHostname().split(".")[0].toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40) || "device"}`,
  applyProxy: async (pacScript) => {
    await app.whenReady();
    await session.defaultSession.setProxy(pacScript ? { pacScript } : { mode: "direct" });
    await session.defaultSession.forceReloadProxyConfig();
  },
});
const meshProxyPort = (host: string) => meshService.proxyPortForHost(host);
// Connection diagnostics: DNS/TCP/TLS probes and the Tailscale CLI live in
// main because the renderer's fetch cannot tell those failures apart. A host
// the built-in mesh routes is probed through that mesh's proxy.
const doctorService = new DoctorService(transport, { ...defaultDoctorDeps(), proxyPortForHost: meshProxyPort });
const bigFileUploadService = new BigFileUploadService(transport, meshProxyPort, certificateTrust);
const bigFileDownloadService = new BigFileDownloadService(transport, meshProxyPort, certificateTrust);
const shellService = new ShellService(transport);
const hardwareService = new HardwareService(transport);
// BLE for device provisioning: a native addon (btleplug), loaded on first use.
const bluetoothService = new BluetoothService(transport);
// Saved Wi-Fi profiles (secrets sealed with the OS keychain) and the eduroam
// directory, for provisioning devices. `net.fetch` follows the system proxy.
const wifiService = new WifiService(transport, {
  userData: () => app.getPath("userData"),
  secrets: safeStorage,
  fetch: (input, init) => net.fetch(input as string, init),
});
// What dyes absorb and emit, looked up when somebody asks for it.
const fpbaseService = new FpbaseService(transport, {
  userData: () => app.getPath("userData"),
  fetch: (input, init) => net.fetch(input as string, init),
});
const factoryResetService = new FactoryResetService(transport);
// Voice input: the speech model runs in a utilityProcess (`voice/worker.ts`,
// built to `out/main/voice-worker.js`), started only once a user switches
// voice input on. Models download into userData on first use.
const voiceService = new VoiceService(transport, windowManager, {
  fork: (modulePath) =>
    utilityProcess.fork(modulePath, [], { serviceName: "Orkestrator voice engine" }),
  createChannel: () => new MessageChannelMain(),
  workerPath: join(__dirname, "voice-worker.js"),
  modelStore: new ModelStore(join(app.getPath("userData"), "voice-models")),
  askForMicrophone:
    process.platform === "darwin"
      ? () => systemPreferences.askForMediaAccess("microphone")
      : undefined,
});

appManager.register(certificateTrust);
// Before the windows: it hears every web contents made after its setup.
appManager.register(new UnloadGuard());
appManager.register(windowManager);
appManager.register(globalShortcutService);
appManager.register(quickPalette);
appManager.register(appUpdater);
appManager.register(downloadManager);
appManager.register(uploadService);
appManager.register(bigFileUploadService);
appManager.register(bigFileDownloadService);
appManager.register(new AssetFetchService(certificateTrust));
appManager.register(shellService);
appManager.register(hardwareService);
appManager.register(new GpuChecksService(transport, gpuChecks));
// EXPERIMENTAL, off by default: an MCP server so an LLM client on this computer
// can see what is open here (Settings → Experiments). See ./mcp/McpService.
appManager.register(
  new McpService(transport, windowManager, {
    dir: join(app.getPath("userData"), "mcp"),
    execPath: process.execPath,
    openPath: (path) => shell.openPath(path),
    showItemInFolder: (path) => shell.showItemInFolder(path),
  }),
);
appManager.register(bluetoothService);
appManager.register(wifiService);
appManager.register(fpbaseService);
appManager.register(factoryResetService);
appManager.register(doctorService);
appManager.register(voiceService);
appManager.register(meshService);
// Tells every window when the network may have changed (an address came or
// went, the computer woke up), so the connection checks its services again.
appManager.register(
  new NetworkWatch(transport, windowManager, {
    onResume: (listener) => void app.whenReady().then(() => powerMonitor.on("resume", listener)),
  }),
);

let electronAgent: AgentGateway | null = null;

// Handle default protocol
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient("orkestrator", process.execPath, [
      resolve(process.argv[1]),
    ]);
  }
} else {
  app.setAsDefaultProtocolClient("orkestrator");
}

function maybeInstallReactDevTools() {
  if (!is.dev || process.env.ENABLE_ELECTRON_REACT_DEVTOOLS !== "1") {
    return;
  }

  import("electron-devtools-installer")
    .then((installer) => {
      // CJS/ESM interop: the default export is either the module or the function itself.
      const interop = installer.default as typeof installer.default & { installExtension?: typeof installer.installExtension };
      const install = interop?.installExtension || installer.installExtension || installer.default;
      return install(installer.REACT_DEVELOPER_TOOLS, {
        loadExtensionOptions: { allowFileAccess: true },
      });
    })
    .then((name) => console.log(`Added Extension: ${name}`))
    .catch((err) => console.log("Failed to install React DevTools", err));
}

// NOTE: Apollo Client DevTools (the browser extension) cannot render its panel
// in Electron — the inspector crashes initializing the renderer for the
// extension's `devtools_page` (`renderer_init: object null is not iterable`),
// an Electron bug that also affects other devtools-panel extensions (Angular,
// Audion). The client is instead exposed via `window.__APOLLO_CLIENT__` in dev
// (see `devtools.enabled` in graphQlServiceBuidler.tsx) for console inspection.

// Ensure single instance
const gotTheLock = !exitingForFactoryReset && app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  // Let the AppManager handle the core initialization
  appManager.setup();

  app.whenReady().then(() => {
    registerIssueIpc();
    registerDiagnosticsIpc();
    // COOP/COEP injection for the renderer document + its same-origin assets.
    //
    // Only the app's OWN origin(s) go through this listener. COOP/COEP are
    // document-level policies — a zarr chunk GET from S3 gains nothing from
    // them — yet an unfiltered `onHeadersReceived` makes EVERY response in the
    // session (every chunk fetch from every codec worker) take a main-process
    // IPC round trip before the bytes are released. The URL filter confines
    // that cost to the handful of document/asset requests.
    //
    // In development the document is served by Vite at ELECTRON_RENDERER_URL,
    // not by the app:// handler, so the dev origin MUST be in the filter or
    // the dev build silently loses crossOriginIsolated (and SharedArrayBuffer).
    const devOrigin = rendererDevOrigin();
    const coopCoepFilter: Electron.WebRequestFilter = {
      urls: [`${APP_ORIGIN}/*`, ...(devOrigin ? [`${devOrigin}/*`] : [])],
    };
    const injectCoopCoep = (
      details: Electron.OnHeadersReceivedListenerDetails,
      callback: (response: Electron.HeadersReceivedResponse) => void,
    ) => {
      // Strip any pre-existing COOP/COEP before re-adding: the app:// protocol
      // handler already sets them (lowercased by Headers), so a plain spread
      // would emit the header twice ("credentialless, credentialless"). COOP/COEP
      // are structured single-item headers — a duplicated value is INVALID and
      // Chromium then ignores the header entirely, silently breaking
      // crossOriginIsolated (and thus SharedArrayBuffer) in the packaged app.
      const responseHeaders = Object.fromEntries(
        Object.entries(details.responseHeaders ?? {}).filter(
          ([key]) => !["cross-origin-embedder-policy", "cross-origin-opener-policy"].includes(key.toLowerCase())
        )
      )
      callback({
        responseHeaders: {
          ...responseHeaders,
          // `credentialless`, not `require-corp`: both grant cross-origin
          // isolation, but `require-corp` additionally demands that every
          // no-cors cross-origin subresource carry `Cross-Origin-Resource-
          // Policy: cross-origin`. The S3/datalayer hosts do not send CORP, so
          // presigned media was fetched fine (200) and then discarded by
          // Chromium with ERR_BLOCKED_BY_RESPONSE.NotSameOriginAfterDefaulted-
          // ToSameOriginByCoep. `credentialless` drops that demand and instead
          // sends such requests WITHOUT credentials — which costs us nothing,
          // because these URLs authenticate through the query-string signature
          // (`lib/datalayer/s3request.tsx`), never cookies.
          'Cross-Origin-Embedder-Policy': ['credentialless'],
          'Cross-Origin-Opener-Policy': ['same-origin']
        }
      })
    };
    try {
      session.defaultSession.webRequest.onHeadersReceived(coopCoepFilter, injectCoopCoep);
    } catch (error) {
      // An unparseable URL pattern throws synchronously. Losing cross-origin
      // isolation is far worse than paying the per-response tax, so fall back
      // to the unfiltered listener rather than crash at startup.
      console.warn("COOP/COEP header filter rejected; using unfiltered listener", error);
      session.defaultSession.webRequest.onHeadersReceived(injectCoopCoep);
    }

    // Serve the packaged renderer from the custom `app://` scheme (registered
    // as standard + secure above) instead of file://. Returning the COOP/COEP
    // trio on this real, secure origin is what makes the document
    // cross-origin isolated, so SharedArrayBuffer is available for the
    // worker-accelerated zarr chunk decoding pipeline. The renderer uses
    // HashRouter, so the only document ever requested is index.html; every
    // other request is a static asset relative to it.
    const rendererRoot = normalize(join(__dirname, "../renderer"))
    protocol.handle(APP_SCHEME, async (request) => {
      const url = new URL(request.url)
      let pathname = decodeURIComponent(url.pathname)
      if (pathname === "/" || pathname === "") pathname = "/index.html"

      // Confine every read to the renderer root (path-traversal guard).
      const filePath = normalize(join(rendererRoot, pathname))
      if (filePath !== rendererRoot && !filePath.startsWith(rendererRoot + sep)) {
        return new Response("Forbidden", { status: 403 })
      }

      // Existence is checked up front: once the Response has been handed to
      // Chromium a stream error can no longer become a 404.
      let fileStat: Awaited<ReturnType<typeof stat>>
      try {
        fileStat = await stat(filePath)
      } catch {
        return new Response("Not Found", { status: 404 })
      }
      if (!fileStat.isFile()) {
        return new Response("Not Found", { status: 404 })
      }

      const headers = new Headers({
        "Content-Type": mimeForPath(filePath),
        "Content-Length": String(fileStat.size),
        "Cache-Control": cacheControlFor(pathname),
        "Cross-Origin-Opener-Policy": "same-origin",
        // MUST stay in lockstep with the value `injectCoopCoep` sets above: a
        // document whose COEP differs between the two paths is the header
        // mismatch that already cost us crossOriginIsolated once. See the note
        // there for why this is `credentialless` rather than `require-corp`.
        "Cross-Origin-Embedder-Policy": "credentialless",
        // Unrelated to the above: this governs who may embed OUR assets, and
        // same-origin is still the right answer for the renderer bundle.
        "Cross-Origin-Resource-Policy": "same-origin",
      })
      // Stream the file instead of buffering it whole: the multi-MB wasm and
      // JS bundles start flowing to the renderer immediately and never sit
      // twice in main-process memory.
      const body = Readable.toWeb(createReadStream(filePath)) as unknown as ReadableStream
      return new Response(body, { status: 200, headers })
    })

    windowManager.createMainWindow(icon);

    // Warm the memoized machine id so the first `get-node-id` is a cache hit.
    void getNodeId().catch(() => {});

    if (!electronAgent) {
      // NOTE: AgentGateway assumes ipcMain is available, we could refactor it too,
      // but for now we leave it as is or pass standard ipcMain (which it imports directly).
      const { ipcMain } = require('electron');
      electronAgent = new AgentGateway(ipcMain, meshProxyPort, certificateTrust);
    }

    // Handle deep link on Windows/Linux when app starts
    if (process.platform !== 'darwin') {
      const url = process.argv.find(arg => arg.startsWith('orkestrator://'));
      if (url) {
        windowManager.handleOrkestratorUrl(url);
      }
    }

    

  });
}

// App event lifecycle overrides
// app.on("window-all-closed", ...) is handled by the AppManager.

app.whenReady().then(() => {
  maybeInstallReactDevTools();
  electronApp.setAppUserModelId("com.electron");

  import("electron").then(({ session }) => {
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      if (permission === 'clipboard-read' || permission === 'clipboard-sanitized-write') {
        return true;
      }
      return true;
    });
    // Camera and microphone for lovekit's calls. Electron grants every
    // request while no handler is set; naming it keeps a later deny-list
    // from taking the calls down in silence.
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      callback(permission === "media" || permission === "clipboard-read" || permission === "clipboard-sanitized-write" || permission === "notifications" || permission === "fullscreen");
    });
  });

  app.on("browser-window-created", (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // Remaining general IPC handlers
  transport.onChannel("ping", () => {
    console.log("ping received");
  });

  transport.handleChannel("open-webbrowser", async (_, url: string) => {
    try {
      // Only what a browser or mail client opens: a renderer (or a server
      // answering it, e.g. a login's `openUrl`) never launches another scheme.
      const { protocol } = new URL(url);
      if (protocol !== "https:" && protocol !== "http:" && protocol !== "mailto:") {
        console.error("Refused to open a non-web URL:", protocol);
        return;
      }
      await shell.openExternal(url);
    } catch (error) {
      console.error("Failed to open URL in web browser:", error);
    }
  });

  transport.onChannel("fakts-start", (_: IpcMainEvent, msg) => {
    shell.openExternal(msg);
  });

  transport.onChannel("ondragstart", async (event, structure) => {
    // Async write: a sync write here stalls the main process (and thus every
    // IPC in flight) at the exact moment the user starts dragging.
    const structurePath = join(__dirname, "structure.md");
    try {
      await writeFile(structurePath, structure);
    } catch (error) {
      console.error("Failed to write drag payload:", error);
      return;
    }
    if (event.sender.isDestroyed()) return;
    event.sender.startDrag({
      file: structurePath,
      icon: icon as unknown as string | Electron.NativeImage,
    });
  });

  transport.handleChannel("get-node-id", () => getNodeId());
});

if (process.platform == "darwin") {
  app.on("open-url", (event, url) => {
    event.preventDefault();
    windowManager.handleOrkestratorUrl(url);
  });
}

