export interface RouteEmbedder {
  embed(texts: readonly string[]): Promise<number[][] | null>;
}
