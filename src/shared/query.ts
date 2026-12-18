export interface Prefixed {
  prefix?: string;
}

export interface ParsedQuery<P extends Prefixed> {
  provider: P;
  rest: string;
  unknownPrefix?: string;
}

/**
 * The symbols a command can start with, the first being the default. They
 * rarely start an ordinary search, so a search never turns into a command
 * by accident.
 */
export const COMMAND_PREFIXES = ["/", ">", ":", ";", "!"] as const;
export type CommandPrefix = (typeof COMMAND_PREFIXES)[number];
export const DEFAULT_COMMAND_PREFIX: CommandPrefix = "/";

/**
 * Builds the pattern for "<symbol><name>" at the start of a query, followed
 * by whitespace and the rest of the query or by the end of input.
 */
function commandPattern(symbol: string): RegExp {
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return new RegExp(`^${escaped}(\\S+)(?:\\s+([\\s\\S]*))?$`);
}

/**
 * Writes a command the way it is typed, such as "/history" or ">history".
 */
export function commandText(symbol: string, name: string): string {
  return `${symbol}${name}`;
}

/**
 * Splits a query that starts with a command into the command's name and
 * what follows it, or returns undefined for an ordinary search.
 */
export function splitCommand(raw: string, symbol: string): { name: string; rest: string } | undefined {
  const m = commandPattern(symbol).exec(raw.trimStart());
  return m ? { name: m[1], rest: m[2] ?? "" } : undefined;
}

/**
 * Tells whether the input is a command still being typed (the symbol and
 * no space yet), which shows the command list instead of searching.
 */
export function isCommandQuery(value: string, symbol: string): boolean {
  return value.startsWith(symbol) && !/\s/.test(value.slice(symbol.length));
}

/**
 * Tells how many characters the command and the space after it take at the
 * start of the input, such as 9 for "/history foo", or 0 when there is none.
 */
export function commandHeadLength(value: string, symbol: string): number {
  if (!value.startsWith(symbol)) return 0;
  const head = /^\S+\s+/.exec(value.slice(symbol.length));
  return head ? symbol.length + head[0].length : 0;
}

/**
 * Tells whether nothing is typed after an optional command, so an empty
 * result list can say why it is empty instead of "No matches".
 */
export function isEmptyQuery(value: string, symbol: string): boolean {
  const rest = value.startsWith(symbol) ? value.slice(symbol.length).replace(/^\S+\s*/, "") : value;
  return rest.trim() === "";
}

/**
 * Routes a raw palette query to a provider. A query that starts with the
 * command symbol and a provider's prefix, followed by whitespace or the end
 * of input, goes to that provider, and the remainder becomes its query. A
 * command no provider has is reported as unknownPrefix, so the caller can
 * say so instead of searching. Anything else goes to the default provider
 * unchanged.
 */
export function parseQuery<P extends Prefixed>(
  raw: string,
  providers: P[],
  fallback: P,
  symbol: string = DEFAULT_COMMAND_PREFIX,
): ParsedQuery<P> {
  const cmd = splitCommand(raw, symbol);
  if (cmd) {
    const provider = providers.find((p) => p.prefix === cmd.name);
    if (provider) return { provider, rest: cmd.rest };
    return { provider: fallback, rest: raw, unknownPrefix: cmd.name };
  }
  return { provider: fallback, rest: raw };
}
