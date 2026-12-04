// Builds the zarr chunk decoders (tools/zarr-codecs) into ONE wasm module:
// c-blosc with its bundled lz4 and zstd, decode entry points only, compiled
// with wasm SIMD. The result is committed
// (src/renderer/src/core/data/zarr/codecs/orkcodecs.wasm), so only whoever
// changes the codecs needs the toolchain:
//
//   brew install emscripten        # or any emsdk on PATH
//   pnpm build:zarr-codecs
//
// Why our own build instead of numcodecs' (see OCTREE_RENDERER.md §7 R14):
// numcodecs ships blosc and zstd as two base64-inlined modules built without
// SIMD, so blosc's shuffle / bitshuffle run their scalar loops. Here blosc's
// SSE2 routines are compiled through Emscripten's SSE2-on-wasm-SIMD headers.
//
// The C sources are NOT vendored: c-blosc is fetched at the pinned commit
// below into node_modules/.cache/zarr-codecs. Moving the pin is a deliberate
// act: rebuild, run the codec tests, commit the new wasm.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "tools", "zarr-codecs");
const CACHE = join(ROOT, "node_modules", ".cache", "zarr-codecs");
const OUT_DIR = join(ROOT, "src", "renderer", "src", "core", "data", "zarr", "codecs");
const OUT = join(OUT_DIR, "orkcodecs.wasm");

const BLOSC_REPO = "https://github.com/Blosc/c-blosc.git";
const BLOSC_TAG = "v1.21.6";
const BLOSC_COMMIT = "616f4b7343a8479f7e71dd3d7025bd92c9a6bbd0";

const EXPORTS = [
  "malloc",
  "free",
  "ork_blosc_size",
  "ork_blosc_decode",
  "ork_zstd_size",
  "ork_zstd_decode",
  "ork_lz4_decode",
  "ork_widen_f32",
];

const run = (cmd, args, options = {}) =>
  execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", ...options });

function fetchBlosc() {
  const dir = join(CACHE, "c-blosc");
  if (!existsSync(dir)) {
    mkdirSync(CACHE, { recursive: true });
    run("git", ["clone", "--depth", "1", "--branch", BLOSC_TAG, BLOSC_REPO, dir]);
  }
  const head = run("git", ["-C", dir, "rev-parse", "HEAD"]).trim();
  if (head !== BLOSC_COMMIT) {
    throw new Error(`c-blosc at ${dir} is ${head}, expected ${BLOSC_COMMIT} (${BLOSC_TAG}). Delete it and rerun.`);
  }
  return dir;
}

const cFiles = (dir) =>
  readdirSync(dir)
    .filter((name) => name.endsWith(".c"))
    .sort()
    .map((name) => join(dir, name));

/**
 * blosc picks its shuffle routines from a CPUID probe that exists for x86 and
 * nothing else; on any other target it reports "no acceleration" and the SSE2
 * routines we compiled are never called. Under Emscripten SSE2 is not a CPU
 * question (it is lowered to wasm SIMD at compile time), so the probe's
 * fallback answers SSE2. The edit must match exactly once, or the pin moved.
 */
function patchedShuffle(blosc, buildDir) {
  const source = readFileSync(join(blosc, "blosc", "shuffle.c"), "utf8");
  const fallback = "  return BLOSC_HAVE_NOTHING;\n";
  if (source.split(fallback).length !== 2) {
    throw new Error("shuffle.c: the CPU-feature fallback moved; update patchedShuffle");
  }
  // Emscripten's headers have already made `bool` a macro by the time
  // shuffle.c declares its own for pre-C99 compilers.
  const ownBool = "typedef _Bool bool;\n";
  if (source.split(ownBool).length !== 2) {
    throw new Error("shuffle.c: the bool typedef moved; update patchedShuffle");
  }
  const out = join(buildDir, "shuffle.c");
  writeFileSync(
    out,
    source
      .replace(fallback, "  return BLOSC_HAVE_SSE2; /* orkestrator: SSE2 is wasm SIMD here */\n")
      .replace(ownBool, "#include <stdbool.h> /* orkestrator: see build-zarr-codecs.mjs */\n"),
  );
  return out;
}

function build() {
  try {
    run("emcc", ["--version"]);
  } catch {
    throw new Error("emcc not found. Install Emscripten (brew install emscripten) and rerun.");
  }
  const blosc = fetchBlosc();
  const buildDir = join(CACHE, "build");
  rmSync(buildDir, { recursive: true, force: true });
  mkdirSync(buildDir, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const libs = join(blosc, "internal-complibs");
  const lz4 = join(libs, readdirSync(libs).find((name) => name.startsWith("lz4-")));
  const zstd = join(libs, readdirSync(libs).find((name) => name.startsWith("zstd-")));
  const b = (name) => join(blosc, "blosc", name);

  const sources = [
    join(SRC, "codecs.c"),
    patchedShuffle(blosc, buildDir),
    b("blosc.c"),
    b("blosclz.c"),
    b("fastcopy.c"),
    b("shuffle-generic.c"),
    b("bitshuffle-generic.c"),
    b("shuffle-sse2.c"),
    b("bitshuffle-sse2.c"),
    join(lz4, "lz4.c"),
    join(lz4, "lz4hc.c"),
    ...cFiles(join(zstd, "common")),
    ...cFiles(join(zstd, "decompress")),
    // blosc.c also holds the compress half and names these; nothing exported
    // reaches them, so the linker drops them again.
    ...cFiles(join(zstd, "compress")),
  ];

  const args = [
    "-std=gnu11",
    "-O3",
    "-flto",
    "-msimd128",
    "-msse2",
    "-mbulk-memory",
    "-DNDEBUG",
    "-DSHUFFLE_SSE2_ENABLED",
    "-DHAVE_LZ4",
    "-DHAVE_ZSTD",
    "-DZSTD_DISABLE_ASM",
    "-Wno-#warnings",
    `-I${join(blosc, "blosc")}`,
    `-I${lz4}`,
    `-I${zstd}`,
    `-I${join(zstd, "common")}`,
    ...sources,
    // No JS glue: a bare module the loader instantiates itself
    // (core/data/zarr/codecs/wasmCodecs.ts), with the few WASI imports stubbed.
    "-sSTANDALONE_WASM",
    "--no-entry",
    "-sALLOW_MEMORY_GROWTH",
    "-sINITIAL_MEMORY=2097152",
    "-sMAXIMUM_MEMORY=2147483648",
    "-sSTACK_SIZE=262144",
    `-sEXPORTED_FUNCTIONS=${EXPORTS.map((name) => `_${name}`).join(",")}`,
    "-o",
    OUT,
  ];
  try {
    run("emcc", args, { stdio: "inherit" });
  } catch {
    console.error("emcc failed (its output is above)");
    process.exit(1);
  }

  const bytes = readFileSync(OUT);
  const module = new WebAssembly.Module(bytes);
  const exported = new Set(WebAssembly.Module.exports(module).map((entry) => entry.name));
  for (const name of [...EXPORTS, "memory"]) {
    if (!exported.has(name)) throw new Error(`built module does not export ${name}`);
  }
  const imports = WebAssembly.Module.imports(module).map((entry) => `${entry.module}.${entry.name}`);
  console.log(
    `built ${OUT}\n  ${statSync(OUT).size} bytes, sha256 ${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}\n  imports: ${imports.join(", ") || "none"}`,
  );
}

build();
