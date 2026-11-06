import { describe, it, expect } from 'vitest';

import { classifyServedModel, readServedModelId } from '../../../src/shared/llm/served-by';
import { resolveModelIds } from '../../../src/shared/llm/model-fallback';

const ids = resolveModelIds({});

describe('readServedModelId', () => {
  it('lit response.modelId en priorité', () => {
    expect(readServedModelId({ response: { modelId: 'openai/gpt-oss-120b' } })).toBe(
      'openai/gpt-oss-120b',
    );
  });

  it('retombe sur la dernière étape', () => {
    expect(
      readServedModelId({
        steps: [{ response: { modelId: 'x' } }, { response: { modelId: 'y' } }],
      }),
    ).toBe('y');
  });

  it('rend null plutôt que deviner', () => {
    expect(readServedModelId({})).toBeNull();
    expect(readServedModelId(null)).toBeNull();
    expect(readServedModelId({ response: { modelId: '  ' } })).toBeNull();
  });
});

describe('classifyServedModel', () => {
  it('reconnaît chaque maillon de la chaîne', () => {
    expect(classifyServedModel('openai/gpt-oss-120b', ids)).toBe('groq');
    expect(classifyServedModel('gemini-3.5-flash', ids)).toBe('google');
    expect(classifyServedModel('models/gemini-3.5-flash-001', ids)).toBe('google');
    expect(classifyServedModel('ministral-8b-2512', ids)).toBe('mistral');
  });

  it('un identifiant inconnu ou absent vaut unknown', () => {
    expect(classifyServedModel('llama-3.3-70b-versatile', ids)).toBe('unknown');
    expect(classifyServedModel(null, ids)).toBe('unknown');
  });
});
