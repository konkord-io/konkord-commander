export interface Prefixed {
  prefix?: string;
}

export interface ParsedQuery<P extends Prefixed> {
  provider: P;
  rest: string;
  unknownPrefix?: string;
}

/**
 * Routes a raw palette query to a provider. A query that starts with
 * "/<prefix>" followed by whitespace or the end of input goes to the provider
 * registered with that prefix, and the remainder becomes its query. A
 * "/<prefix>" no provider has is reported as unknownPrefix, so the caller
 * can say so instead of searching. Anything else goes to the default
 * provider unchanged.
 */
export function parseQuery<P extends Prefixed>(
  raw: string,
  providers: P[],
  fallback: P,
): ParsedQuery<P> {
  const m = /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(raw.trimStart());
  if (m) {
    const provider = providers.find((p) => p.prefix === m[1]);
    if (provider) return { provider, rest: m[2] ?? "" };
    return { provider: fallback, rest: raw, unknownPrefix: m[1] };
  }
  return { provider: fallback, rest: raw };
}
