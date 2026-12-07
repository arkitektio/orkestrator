/**
 * Per-chunk timing logs are opt-in: they fire per chunk and are a measurable
 * cost when hundreds of chunks stream in. Enable at runtime (main thread) with
 * `globalThis.__ZARR_TIMING__ = true`.
 *
 * Call sites MUST guard with this before building the timing record, so that
 * nothing (object literals, `roundTiming` calls, array spreads) is allocated
 * on the hot path when logging is off. The flag also rides each worker
 * request (`timing: true`) so the codec worker only consults Resource Timing
 * entries when someone is actually looking.
 */
export function zarrTimingEnabled(): boolean {
  return (globalThis as { __ZARR_TIMING__?: boolean }).__ZARR_TIMING__ === true
}

/**
 * How the store is actually being reached, always on (two integers and a
 * string, updated per ranged GET — not per chunk). The question it answers
 * is "is loading serialized by the transport?": `http/1.1` means the browser
 * holds at most six requests per origin on the wire however many are started.
 */
export const zarrTransportStats = {
  /** `nextHopProtocol` of the latest request that reported one (`h2`,
   * `http/1.1`, …). Per origin: `origins`. */
  protocol: null as string | null,
  /** What each store origin answers with (`noteTransport`); `"not exposed"`
   * when the browser would not say. */
  origins: {} as Record<string, string>,
  /** Ranged GETs started and not yet answered. */
  requestsInFlight: 0,
  peakRequestsInFlight: 0,
}

export function resetZarrTransportStats(): void {
  zarrTransportStats.protocol = null
  zarrTransportStats.origins = {}
  hiddenSamples.clear()
  zarrTransportStats.requestsInFlight = 0
  zarrTransportStats.peakRequestsInFlight = 0
}

/** Samples per origin that came back without a protocol, before saying so. */
const HIDDEN_SAMPLES_BEFORE_SAYING = 6
const hiddenSamples = new Map<string, number>()

const originOf = (baseUrl: string): string => {
  try {
    return new URL(baseUrl).origin
  } catch {
    return baseUrl
  }
}

/**
 * Record what a store origin speaks, and SAY it once per origin and protocol
 * in the console — the one fact that decides whether loading is parallel.
 * Over `http/1.1` the browser keeps six requests per origin on the wire
 * however many the pool starts (a warning); `h2` / `h3` multiplex (an info
 * line). The workers sample it for the first requests to each origin
 * (`codec-worker.ts`), so this costs nothing per chunk afterwards.
 *
 * A sample can come back empty: the Resource Timing entry of a cross-origin
 * response hides the protocol unless the server sends `Timing-Allow-Origin`.
 * After a few of those and nothing else, that is said once too — it is a
 * header the gateway can add.
 *
 * Returns the line it logged (tests), or null.
 */
export function noteTransport(baseUrl: string, protocol: string | null, sampled: boolean): string | null {
  if (!sampled && !protocol) return null
  const origin = originOf(baseUrl)
  const known = zarrTransportStats.origins[origin]
  if (protocol) {
    zarrTransportStats.protocol = protocol
    if (known === protocol) return null
    zarrTransportStats.origins[origin] = protocol
    const multiplexed = protocol !== "http/1.1" && protocol !== "http/1.0"
    const line = multiplexed
      ? `[zarr] ${origin} answers over ${protocol}`
      : `[zarr] ${origin} answers over ${protocol}: at most six requests are on the wire at a time, however many are started. Serve the store over HTTP/2 (TLS) to load in parallel.`
    if (multiplexed) console.info(line)
    else console.warn(line)
    return line
  }
  if (known) return null
  const seen = (hiddenSamples.get(origin) ?? 0) + 1
  hiddenSamples.set(origin, seen)
  if (seen < HIDDEN_SAMPLES_BEFORE_SAYING) return null
  zarrTransportStats.origins[origin] = "not exposed"
  const line = `[zarr] ${origin} does not expose its protocol to the page (no Timing-Allow-Origin header): HTTP/2 cannot be confirmed from here. Check the Protocol column of the network panel.`
  console.info(line)
  return line
}
