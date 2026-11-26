import { createGroq } from '@ai-sdk/groq';
import { defineAgent } from 'eve';

const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

export default defineAgent({
  description:
    'Envoie des emails et programme des rappels pour des collègues, avec accord du demandeur.',
  model: groq('openai/gpt-oss-120b'),
  modelContextWindowTokens: 131_072,
  defaultTools: false,
});
