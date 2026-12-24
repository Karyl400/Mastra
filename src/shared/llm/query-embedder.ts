export interface QueryEmbedder {
  embed(texts: readonly string[]): Promise<number[][]>;
}

let registered: QueryEmbedder | null = null;

export function registerQueryEmbedder(embedder: QueryEmbedder): void {
  registered = embedder;
}

export function sharedQueryEmbedder(): QueryEmbedder {
  return {
    embed: async (texts) => {
      if (!registered) {
        throw new Error('no query embedder registered');
      }
      return registered.embed(texts);
    },
  };
}
