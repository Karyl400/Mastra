import { createGroq } from '@ai-sdk/groq';
import { defineAgent } from 'eve';

const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

export default defineAgent({
  description: "Répond aux questions sur ce qui s'est dit dans les canaux, et sur qui fait quoi.",
  model: groq('openai/gpt-oss-120b'),
  modelContextWindowTokens: 131_072,
  defaultTools: false,
});
