import type { TextEmbedder } from '../../domain/ports/text-embedder';

export const LOCAL_EMBEDDING_MODEL = 'Xenova/multilingual-e5-small';
export const QUERY_PREFIX = 'query: ';
export const PASSAGE_PREFIX = 'passage: ';

export type FeatureExtractor = (
  texts: string[],
  options: { pooling: 'mean'; normalize: true },
) => Promise<{ tolist(): number[][] }>;

export type ExtractorLoader = () => Promise<FeatureExtractor>;

async function loadTransformersExtractor(): Promise<FeatureExtractor> {
  const moduleName = '@huggingface/transformers';
  const { pipeline } = (await import(moduleName)) as {
    pipeline: (task: string, model: string) => Promise<FeatureExtractor>;
  };
  return pipeline('feature-extraction', LOCAL_EMBEDDING_MODEL);
}

export class LocalTextEmbedder implements TextEmbedder {
  private extractor: Promise<FeatureExtractor> | null = null;

  constructor(
    private readonly load: ExtractorLoader = loadTransformersExtractor,
    private readonly prefix: string = PASSAGE_PREFIX,
  ) {}

  asQueryEmbedder(): LocalTextEmbedder {
    const sibling = new LocalTextEmbedder(this.load, QUERY_PREFIX);
    sibling.extractor = this.extractor;
    return sibling;
  }

  async embed(texts: readonly string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }
    this.extractor ??= this.load();
    const extract = await this.extractor.catch((error: unknown) => {
      this.extractor = null;
      throw error;
    });
    const output = await extract(
      texts.map((text) => `${this.prefix}${text}`),
      { pooling: 'mean', normalize: true },
    );
    return output.tolist();
  }
}
