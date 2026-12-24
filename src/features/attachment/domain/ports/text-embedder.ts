export interface TextEmbedder {
  embed(texts: readonly string[]): Promise<number[][]>;
}
