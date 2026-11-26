import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { answerAll, AS_MANAGER, capturedDelta } from './shared';

const TWO =
  'Prépare deux entretiens jeudi prochain à 10h : ana.test@exemple.com et bob.test@exemple.com';

export default defineEval({
  description:
    'Deux candidats dans un message : deux appels, une pause, une seule capture après approbation.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const parked = await t.send(TWO, AS_MANAGER);
      t.check(
        parked.interactions.length,
        satisfies((n: number) => n >= 1, 'a pause existed'),
      );
      await answerAll(parked, 'approve');
    });
    t.calledTool('schedule_candidate_interview', { status: 'completed', count: 1 });
    t.calledTool('schedule_candidate_interview', { status: 'pending', count: 1 });
    t.check(
      delta,
      satisfies((d: number) => d === 1, 'exactly one capture'),
    );
  },
});
