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
}

export interface OpenContext {
  tabId?: number;
}

export interface SearchContext {
  currentUrl?: string;
}

export interface Provider {
  id: string;
  label: string;
  prefix?: string;
  placeholder: string;
  search(query: string, limit: number, ctx: SearchContext): Promise<ResultItem[]>;
  open(item: ResultItem, mode: OpenMode, ctx: OpenContext): Promise<void>;
}

export interface SearchResponse {
  seq: number;
  providerId: string;
  providerLabel: string;
  placeholder: string;
  items: ResultItem[];
}

export type RequestMessage =
  | { type: "search"; query: string; seq: number; ctx?: OpenContext }
  | { type: "open"; item: ResultItem; mode: OpenMode; ctx?: OpenContext };
