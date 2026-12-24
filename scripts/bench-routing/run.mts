import { registerQueryEmbedder } from '../../src/shared/llm/query-embedder';
import { LocalTextEmbedder } from '../../src/features/attachment/infrastructure/services/local-text-embedder';
registerQueryEmbedder(new LocalTextEmbedder().asQueryEmbedder());
import {
  decideHybridRoute,
  scoreAgents,
} from '../../src/features/notification/domain/services/routing/hybrid-route';
import { embedExemplars } from '../../src/features/notification/application/services/exemplar-vectors';
import { explainRoute } from '../../src/features/notification/domain/services/agent-routing';
import { createLocalRouteEmbedder } from '../../src/features/notification/infrastructure/providers/local-route-embedder';
import { DEV, HOLDOUT, type Case } from './cases.mjs';

const embedder = createLocalRouteEmbedder();
const vectors = await embedExemplars(embedder);
if (!vectors) {
  throw new Error('exemplars');
}

async function run(label: string, cases: readonly Case[]) {
  const queries = (await embedder.embed(cases.map((c) => c[0])))!;
  let kw = 0;
  let hy = 0;
  cases.forEach((c, i) => {
    const scores = scoreAgents(queries[i], vectors!);
    const d = decideHybridRoute(c[0], scores, c[2]);
    const k = explainRoute(c[0], c[2]).agentId;
    kw += k === c[1] ? 1 : 0;
    hy += d.agentId === c[1] ? 1 : 0;
    if (d.agentId !== c[1] || process.env.VERBOSE) {
      console.log(
        `${d.agentId === c[1] ? 'ok ' : 'KO '} ${c[0]} -> ${d.agentId} [${d.source} ${d.topAgent} ${d.topScore} sticky=${d.stickyScore}] attendu ${c[1]} (mots-clés: ${k})`,
      );
    }
  });
  console.log(`## ${label}: mots-clés ${kw}/${cases.length}, hybride ${hy}/${cases.length}`);
}
await run('dev', DEV);
if (process.argv[2] === 'holdout') {
  await run('holdout', HOLDOUT);
}
