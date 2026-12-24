export interface QuestionEmbedder {
  embed(texts: readonly string[]): Promise<number[][]>;
}
