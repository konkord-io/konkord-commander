import type { ActionIcon } from "./action-icons";
import type { StackMatch } from "./history-stacks";
import type { CommandInfo } from "./commands";
import type { Favorite, FavoriteInfo } from "./favorites";
import type { SettingsTab } from "./settings-tabs";

export const OPEN_MODES = ["current", "newTab", "newWindow"] as const;
export type OpenMode = (typeof OPEN_MODES)[number];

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
  detailTrim?: number;
  group?: string;
  groupTotal?: number;
  actionId?: string;
  lineIcon?: ActionIcon;
  favoriteKey?: string;
  favoriteInfo?: FavoriteInfo;
  favorite?: boolean;
  stack?: StackInfo;
  inStack?: string;
  bulk?: ResultItem[];
  keys?: string[];
  folder?: boolean;
  folderId?: string;
  listed?: boolean;
  noActions?: boolean;
  list?: boolean;
  enterLabel?: string;
  noOpen?: boolean;
  noPick?: boolean;
  close?: boolean;
  folderKeys?: FolderKeys;
}

export interface FolderKeys {
  enterLabel?: string;
  openLabel?: string;
  actionsLabel?: string;
  actionsTitle?: string;
  loadingText?: string;
  placeholder?: string;
}

export interface FolderCrumb {
  id: string;
  title: string;
}

export interface StackInfo {
  name: string;
  count: number;
  items: ResultItem[];
  startOpen?: boolean;
  color?: string;
  opens?: boolean;
  noun?: string;
}

export interface OpenContext {
  tabId?: number;
}

export type ActionKind = "prompt" | "copy" | "open" | "run" | "form" | "folder" | "chooseFolder";

export interface FolderChoice {
  id: string;
  path: string;
}

export interface BookmarkFormSpec {
  title: string;
  name: string;
  url: string;
  folderId: string;
  folders: FolderChoice[];
}

export interface ExcludeFormSpec {
  title: string;
  pattern: string;
  url: string;
}

export interface StackFormSpec {
  title: string;
  name: string;
  pattern: string;
  match: StackMatch;
}

export interface BookmarkFormValue {
  name: string;
  url: string;
  folderId: string;
  newFolder?: string;
}

export interface ActionDef {
  id: string;
  label: string;
  kind: ActionKind;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  confirmHint?: string;
  removesItem?: boolean;
  text?: string;
  danger?: boolean;
  ask?: string;
  busyLabel?: string;
  form?: BookmarkFormSpec;
  stackForm?: StackFormSpec;
  excludeForm?: ExcludeFormSpec;
  shortcut?: string;
  icon?: ActionIcon;
  folderId?: string;
  folders?: FolderChoice[];
}

export interface InfoCard {
  title: string;
  subtitle: string;
  note: string;
}

export interface Provider {
  id: string;
  label: string;
  prefix?: string;
  placeholder: string;
  emptyText?: string;
  enterLabel?: string;
  card?: InfoCard;
  search(query: string, limit: number, ctx: OpenContext, folderId?: string): Promise<ResultItem[] | SearchResult>;
  open(item: ResultItem, mode: OpenMode, ctx: OpenContext): Promise<void>;
  openMany?(items: ResultItem[], mode: OpenMode, ctx: OpenContext): Promise<void>;
  actions?(item: ResultItem, ctx: OpenContext): Promise<ActionDef[]>;
  runAction?(item: ResultItem, actionId: string, value: string | undefined, mode: OpenMode | undefined, ctx: OpenContext): Promise<string | void>;
  favorites?(favorites: Favorite[], limit: number, ctx: OpenContext): Promise<ResultItem[]>;
  recents?(limit: number, ctx: OpenContext): Promise<ResultItem[] | undefined>;
  listNoun?: string;
  pickNoun?: string;
  pickMixedNoun?: string;
  picksToActions?: boolean;
  resultsGroup?: string;
  topLabel?: string;
  favoritesInPlace?: boolean;
  bulkActions?(items: ResultItem[], ctx: OpenContext): Promise<ActionDef[]>;
  runBulkAction?(items: ResultItem[], actionId: string, value: string | undefined, ctx: OpenContext): Promise<string | void>;
}

export interface SearchResponse {
  seq: number;
  providerId: string;
  providerLabel: string;
  placeholder: string;
  emptyText?: string;
  enterLabel?: string;
  message?: string;
  card?: InfoCard;
  multiSelect?: boolean;
  pickNoun?: string;
  pickMixedNoun?: string;
  picksToActions?: boolean;
  more?: boolean;
  folder?: FolderCrumb[];
  topLabel?: string;
  reorderable?: boolean;
  items: ResultItem[];
}

export interface CommandsResponse {
  commands: CommandInfo[];
}

export interface SearchResult {
  items: ResultItem[];
  message?: string;
  more?: boolean;
  folder?: FolderCrumb[];
  placeholder?: string;
  reorderable?: boolean;
}

export interface RunActionResponse {
  ok: true;
  message?: string;
}

export type Notice = { id: string; kind: "welcome" } | { id: string; kind: "update"; version: string };

export interface NoticeResponse {
  notice: Notice | null;
}

export interface ActionsResponse {
  actions: ActionDef[];
}

export type RequestMessage =
  | { type: "search"; query: string; seq: number; limit?: number; ctx?: OpenContext; folderId?: string }
  | { type: "open"; item: ResultItem; mode: OpenMode; ctx?: OpenContext }
  | { type: "openOptions"; tab?: SettingsTab }
  | { type: "actions"; item: ResultItem; ctx?: OpenContext }
  | { type: "runAction"; item: ResultItem; actionId: string; value?: string; mode?: OpenMode; ctx?: OpenContext }
  | { type: "clearRepoCache"; commandId?: string }
  | { type: "commands" }
  | { type: "notice" }
  | { type: "dismissNotice"; id: string }
  | { type: "frameReady" }
  | { type: "closeFrame" }
  | { type: "frameQuery"; query: string }
  | { type: "openFallback"; query?: string }
  | { type: "leaveTabPage" };
