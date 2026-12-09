/** `/mikro/protocols/new`: write a protocol. With `forEntity`, saving goes on to record its first event for that entity. */
export const newProtocolLink = (forEntity?: string) => `/mikro/protocols/new${forEntity ? `?for=${encodeURIComponent(forEntity)}` : ""}`;

/** `/mikro/protocols/:id/edit`: change a protocol; the save is its next version. */
export const editProtocolLink = (protocol: string) => `/mikro/protocols/${encodeURIComponent(protocol)}/edit`;
