"""Chunks encoded by the REFERENCE implementations (numcodecs-python, i.e.
c-blosc / libzstd / liblz4 as zarr-python writes them), for wasmCodecs.test.ts.

numcodecs.js cannot stand in for the writer here: it always compresses with
typesize 1, so its blosc output never exercises the byte or bit shuffle —
the very routines the wasm build compiles with SIMD.

    python3 generate.py     # needs numcodecs; rewrites fixtures.json
"""
import base64
import json
import pathlib

import numpy as np
from numcodecs import LZ4, Blosc, Zstd

rng = np.random.default_rng(20261204)
N = 6000  # not a multiple of 16: the SIMD loops have a scalar tail to get right

ramp = (np.arange(N) // 7) % 900
u16 = (400 + ramp + rng.integers(0, 128, N)).astype("<u2")
u32 = (70000 + ramp * 3 + rng.integers(0, 4096, N)).astype("<u4")
f32 = (ramp / 9.0 + rng.normal(0, 0.5, N)).astype("<f4")
u8 = (ramp % 251).astype("u1")
# Signed and wide dtypes: what the scene widens to float32 (`decodeWidened`).
# Values past 2^24 and of both signs, so the rounding to float32 is exercised.
i8 = (ramp % 251 - 125).astype("i1")
i16 = (ramp * 60 - 27000 + rng.integers(0, 128, N)).astype("<i2")
i32 = (rng.integers(-(2**31), 2**31 - 1, N)).astype("<i4")
u32big = rng.integers(0, 2**32 - 1, N, dtype=np.uint64).astype("<u4")
f64 = (ramp / 7.0 + rng.normal(0, 1e-3, N)).astype("<f8")
RAW = {
    "uint16": u16, "uint32": u32, "float32": f32, "uint8": u8,
    "int8": i8, "int16": i16, "int32": i32, "uint32big": u32big, "float64": f64,
}


def b64(data) -> str:
    return base64.b64encode(bytes(data)).decode("ascii")


def blosc(cname, shuffle, blocksize=0):
    return Blosc(cname=cname, clevel=5, shuffle=shuffle, blocksize=blocksize)


CASES = [
    # (name, codec id, dtype, encoder, decodable by the wasm build)
    ("blosc lz4 shuffle u16", "blosc", "uint16", blosc("lz4", Blosc.SHUFFLE), True),
    ("blosc lz4 bitshuffle u16", "blosc", "uint16", blosc("lz4", Blosc.BITSHUFFLE), True),
    ("blosc zstd shuffle u16", "blosc", "uint16", blosc("zstd", Blosc.SHUFFLE), True),
    ("blosc zstd bitshuffle u32", "blosc", "uint32", blosc("zstd", Blosc.BITSHUFFLE), True),
    ("blosc lz4hc shuffle f32", "blosc", "float32", blosc("lz4hc", Blosc.SHUFFLE), True),
    ("blosc blosclz shuffle u32", "blosc", "uint32", blosc("blosclz", Blosc.SHUFFLE), True),
    ("blosc lz4 noshuffle u8", "blosc", "uint8", blosc("lz4", Blosc.NOSHUFFLE), True),
    # Several blocks, the last one short.
    ("blosc lz4 shuffle u16 blocks", "blosc", "uint16", blosc("lz4", Blosc.SHUFFLE, 1024), True),
    ("blosc zstd bitshuffle u16 blocks", "blosc", "uint16", blosc("zstd", Blosc.BITSHUFFLE, 2048), True),
    # zlib is left out of the build: the pipeline must fall back for it.
    ("blosc zlib shuffle u16", "blosc", "uint16", blosc("zlib", Blosc.SHUFFLE), False),
    ("zstd u16", "zstd", "uint16", Zstd(level=3), True),
    ("zstd f32", "zstd", "float32", Zstd(level=9), True),
    ("lz4 u16", "lz4", "uint16", LZ4(), True),
    ("blosc lz4 shuffle i16", "blosc", "int16", blosc("lz4", Blosc.SHUFFLE), True),
    ("blosc zstd bitshuffle i32", "blosc", "int32", blosc("zstd", Blosc.BITSHUFFLE), True),
    ("blosc lz4 shuffle u32 wide", "blosc", "uint32big", blosc("lz4", Blosc.SHUFFLE), True),
    ("zstd f64", "zstd", "float64", Zstd(level=3), True),
    ("lz4 i8", "lz4", "int8", LZ4(), True),
]

out = {
    "raw": {dtype: b64(data.tobytes()) for dtype, data in RAW.items()},
    "cases": [
        {"name": name, "codec": codec, "dtype": dtype, "native": native, "encoded": b64(encoder.encode(RAW[dtype]))}
        for name, codec, dtype, encoder, native in CASES
    ],
}
pathlib.Path(__file__).with_name("fixtures.json").write_text(json.dumps(out, indent=1) + "\n")
print({case["name"]: len(base64.b64decode(case["encoded"])) for case in out["cases"]})
