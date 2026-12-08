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


export interface Provider {
  id: string;
  label: string;
  prefix?: string;
  placeholder: string;
  search(query: string, limit: number): Promise<ResultItem[]>;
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
  | { type: "search"; query: string; seq: number }
  | { type: "open"; item: ResultItem; mode: OpenMode; ctx?: OpenContext }
  | { type: "openOptions" };
