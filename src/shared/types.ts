import type { CommandInfo } from "./commands";

export type OpenMode = "current" | "newTab" | "newWindow";

export interface ResultItem {
  id: string;
  providerId: string;
  title: string;
  subtitle: string;
  detail?: string;
  iconUrl?: string;
  titleMatches: number[];
  subtitleMatches: number[];
  detailMatches: number[];
  plainFields?: boolean;
  group?: string;
}

export interface OpenContext {
  tabId?: number;
}

export type ActionKind = "prompt" | "confirm" | "copy" | "open" | "run";

export interface ActionDef {
  id: string;
  label: string;
  kind: ActionKind;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  text?: string;
  danger?: boolean;
  busyLabel?: string;
}

export interface Provider {
  id: string;
  label: string;
  prefix?: string;
  placeholder: string;
  emptyText?: string;
  search(query: string, limit: number): Promise<ResultItem[]>;
  open(item: ResultItem, mode: OpenMode, ctx: OpenContext): Promise<void>;
  actions?(item: ResultItem): Promise<ActionDef[]>;
  runAction?(item: ResultItem, actionId: string, value: string | undefined, ctx: OpenContext): Promise<void>;
}

export interface SearchResponse {
  seq: number;
  providerId: string;
  providerLabel: string;
  placeholder: string;
  emptyText?: string;
  items: ResultItem[];
}

export interface CommandsResponse {
  commands: CommandInfo[];
}

export interface ActionsResponse {
  actions: ActionDef[];
}

export type RequestMessage =
  | { type: "search"; query: string; seq: number }
  | { type: "open"; item: ResultItem; mode: OpenMode; ctx?: OpenContext }
  | { type: "openOptions" }
  | { type: "actions"; item: ResultItem }
  | { type: "runAction"; item: ResultItem; actionId: string; value?: string; ctx?: OpenContext }
  | { type: "commands" };
