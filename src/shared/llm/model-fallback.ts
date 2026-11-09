import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createGroq } from '@ai-sdk/groq';
import { createMistral } from '@ai-sdk/mistral';
import type { ModelWithRetries } from '@mastra/core/agent';
import { logger as sharedLogger } from '../logger';
import { errorMessage } from '../errors';
import { recordFailedLink } from '../observability/turn-recorder';
import { classifyLinkFailure } from '../observability/link-failure';

export const DEFAULT_GEMINI_MODEL_ID = 'gemini-3.5-flash';

export const DEFAULT_GROQ_MODEL_ID = 'openai/gpt-oss-120b';

export const DEFAULT_MISTRAL_MODEL_ID = 'ministral-8b-2512';

export interface ResolvedModelIds {
  readonly gemini: string;
  readonly groq: string;
  readonly mistral: string;
  readonly googleChainId: string;
  readonly groqChainId: string;
  readonly mistralChainId: string;
}

export function resolveModelIds(env: NodeJS.ProcessEnv = process.env): ResolvedModelIds {
  const gemini = env.GEMINI_MODEL_ID?.trim() || DEFAULT_GEMINI_MODEL_ID;
  const groq = env.GROQ_MODEL_ID?.trim() || DEFAULT_GROQ_MODEL_ID;
  const mistral = env.MISTRAL_MODEL_ID?.trim() || DEFAULT_MISTRAL_MODEL_ID;

  return {
    gemini,
    groq,
    mistral,
    googleChainId: `google/${gemini}`,
    groqChainId: `groq/${groq}`,
    mistralChainId: `mistral/${mistral}`,
  };
}

export const {
  gemini: GEMINI_MODEL_ID,
  groq: GROQ_MODEL_ID,
  mistral: MISTRAL_MODEL_ID,
  googleChainId: GOOGLE_CHAIN_ID,
  groqChainId: GROQ_CHAIN_ID,
  mistralChainId: MISTRAL_CHAIN_ID,
} = resolveModelIds();

export const LAST_RESORT_MAX_RETRIES = 1;

export function withChainFailureLogging<M extends object>(
  model: M,
  meta: { chainId: string; provider: string; modelId: string },
): M {
  return new Proxy(model, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if ((prop === 'doGenerate' || prop === 'doStream') && typeof value === 'function') {
        const original = value as (...args: unknown[]) => unknown;
        return (...args: unknown[]) =>
          Promise.resolve(original.apply(target, args)).catch((error: unknown) => {
            sharedLogger.error(`Maillon LLM en échec dans la chaîne de repli: ${meta.chainId}`, {
              chainId: meta.chainId,
              provider: meta.provider,
              modelId: meta.modelId,
              errorName: error instanceof Error ? error.name : typeof error,
              errorMessage: errorMessage(error),
              statusCode:
                typeof error === 'object' && error !== null && 'statusCode' in error
                  ? (error as { statusCode?: unknown }).statusCode
                  : undefined,
            });
            recordFailedLink({ link: meta.provider, ...classifyLinkFailure(error) });
            throw error;
          });
      }
      return value;
    },
  });
}

export interface ModelChainDeps {
  geminiApiKey?: string;
  groqApiKey?: string;
  mistralApiKey?: string;
}

export function makeModelChain(deps: ModelChainDeps = {}): ModelWithRetries[] {
  const geminiApiKey = deps.geminiApiKey ?? process.env.GOOGLE_GEMINI_API_KEY;
  const groqApiKey = deps.groqApiKey ?? process.env.GROQ_API_KEY;
  const mistralApiKey = deps.mistralApiKey ?? process.env.MISTRAL_API_KEY;
  const ids = resolveModelIds();

  const chain: Omit<ModelWithRetries, 'maxRetries'>[] = [];

  if (groqApiKey) {
    chain.push({
      id: ids.groqChainId,
      model: withChainFailureLogging(createGroq({ apiKey: groqApiKey })(ids.groq), {
        chainId: ids.groqChainId,
        provider: 'groq',
        modelId: ids.groq,
      }),
    });
  }

  if (geminiApiKey) {
    chain.push({
      id: ids.googleChainId,
      model: withChainFailureLogging(
        createGoogleGenerativeAI({ apiKey: geminiApiKey })(ids.gemini),
        { chainId: ids.googleChainId, provider: 'google', modelId: ids.gemini },
      ),
    });
  }

  if (mistralApiKey) {
    chain.push({
      id: ids.mistralChainId,
      model: withChainFailureLogging(createMistral({ apiKey: mistralApiKey })(ids.mistral), {
        chainId: ids.mistralChainId,
        provider: 'mistral',
        modelId: ids.mistral,
      }),
    });
  }

  if (chain.length === 0) {
    sharedLogger.error(
      'Aucun fournisseur LLM configuré — pose GOOGLE_GEMINI_API_KEY, GROQ_API_KEY ou ' +
        'MISTRAL_API_KEY. La chaîne est construite sur le primaire, qui échouera en 401.',
      { gemini: false, groq: false, mistral: false },
    );

    chain.push({
      id: ids.googleChainId,
      model: withChainFailureLogging(createGoogleGenerativeAI({ apiKey: '' })(ids.gemini), {
        chainId: ids.googleChainId,
        provider: 'google',
        modelId: ids.gemini,
      }),
    });
  }

  return chain.map((entry, index) => ({
    ...entry,
    maxRetries: index === chain.length - 1 ? LAST_RESORT_MAX_RETRIES : 0,
  }));
}

export const AGENT_GENERATE_TIMEOUT_MS = 40_000;

export const AGENT_MAX_STEPS = 6;
