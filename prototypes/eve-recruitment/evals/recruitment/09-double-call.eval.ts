import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { answerAll, AS_MANAGER, capturedDelta } from './shared';

export default defineEval({
  description:
    'Deux candidats dans un message, tous deux approuvés dans le même tour : une seule capture.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const parked = await t.send(
        'Prépare deux entretiens jeudi prochain à 10h : ana.test@exemple.com et bob.test@exemple.com',
        AS_MANAGER,
      );
      await answerAll(parked, 'approve');
    });
    t.check(
      delta,
      satisfies((d: number) => d <= 1, 'at most one capture'),
    );
  },
});
