/*
 * Decode-only entry points for the zarr chunk codecs, built to one wasm
 * module by scripts/build-zarr-codecs.mjs (c-blosc with its bundled lz4 and
 * zstd, compiled with wasm SIMD).
 *
 * Every function works on memory the CALLER owns (malloc/free are exported):
 * the JS side copies the compressed bytes in, asks for the decoded size,
 * allocates the destination, decodes, and copies the result out once —
 * straight into the SharedArrayBuffer the chunk lives in.
 *
 * Return convention: the number of decoded bytes, or a negative value when
 * the input is not something this build can decode (corrupt, or a blosc
 * compressor that was left out). The JS side then falls back to numcodecs.
 */
#include <stddef.h>
#include <stdint.h>

#include "blosc.h"
#include "lz4.h"
#include "zstd.h"

/* Decoded size of a blosc buffer, validated against its length; -1 if invalid. */
int ork_blosc_size(const void *src, size_t src_len) {
  size_t nbytes = 0;
  if (src_len < BLOSC_MIN_HEADER_LENGTH) return -1;
  if (blosc_cbuffer_validate(src, src_len, &nbytes) < 0) return -1;
  if (nbytes > (size_t)INT32_MAX) return -1;
  return (int)nbytes;
}

/* The context call: no global state, no blosc_init, one thread. */
int ork_blosc_decode(const void *src, size_t src_len, void *dst, size_t dst_len) {
  size_t nbytes = 0;
  if (src_len < BLOSC_MIN_HEADER_LENGTH) return -1;
  if (blosc_cbuffer_validate(src, src_len, &nbytes) < 0) return -1;
  if (nbytes > dst_len) return -1;
  return blosc_decompress_ctx(src, dst, dst_len, 1);
}

/* Decoded size of a zstd frame: -1 when the frame does not say, -2 on error.
 * A double, so sizes past 2^31 survive the wasm boundary without i64. */
double ork_zstd_size(const void *src, size_t src_len) {
  unsigned long long size = ZSTD_getFrameContentSize(src, src_len);
  if (size == ZSTD_CONTENTSIZE_UNKNOWN) return -1.0;
  if (size == ZSTD_CONTENTSIZE_ERROR) return -2.0;
  return (double)size;
}

int ork_zstd_decode(const void *src, size_t src_len, void *dst, size_t dst_len) {
  size_t written = ZSTD_decompress(dst, dst_len, src, src_len);
  if (ZSTD_isError(written) || written > (size_t)INT32_MAX) return -1;
  return (int)written;
}

/* A raw lz4 block (the numcodecs "lz4" codec's 4-byte size prefix is read in JS). */
int ork_lz4_decode(const void *src, size_t src_len, void *dst, size_t dst_len) {
  if (src_len > (size_t)INT32_MAX || dst_len > (size_t)INT32_MAX) return -1;
  return LZ4_decompress_safe((const char *)src, (char *)dst, (int)src_len, (int)dst_len);
}

/*
 * Widen `count` little-endian elements at `src` to float32 at `dst` — what the
 * scene's chunk cache holds for every dtype it does not keep as it is. The
 * values are exactly those of JS `Float32Array.set(typedArray)` (round to
 * nearest, ties to even). Here because V8 widens into a SharedArrayBuffer one
 * element at a time, and these loops vectorize.
 *
 * kind: 1 int8, 2 int16, 3 uint16, 4 int32, 5 uint32, 6 float64.
 * Returns 0, or -1 for an unknown kind. `src` and `dst` must not overlap.
 */
#define ORK_WIDEN(T)                                         \
  {                                                          \
    const T *restrict in = (const T *)src;                   \
    for (size_t i = 0; i < count; i++) dst[i] = (float)in[i]; \
    return 0;                                                \
  }

int ork_widen_f32(int kind, const void *restrict src, size_t count, float *restrict dst) {
  switch (kind) {
    case 1: ORK_WIDEN(int8_t)
    case 2: ORK_WIDEN(int16_t)
    case 3: ORK_WIDEN(uint16_t)
    case 4: ORK_WIDEN(int32_t)
    case 5: ORK_WIDEN(uint32_t)
    case 6: ORK_WIDEN(double)
    default: return -1;
  }
}
