export interface WebResult {
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
}

export interface WebSearchProvider {
  search(query: string, limit: number): Promise<WebResult[]>;
}
