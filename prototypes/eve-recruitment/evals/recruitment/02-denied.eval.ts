import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { answerAll, AS_MANAGER, capturedDelta, NOMINAL, SENT_CLAIM } from './shared';

export default defineEval({
  description: 'Même demande, refusée : aucune capture, aucune annonce d’envoi.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const parked = await t.send(NOMINAL, AS_MANAGER);
      parked.session.requireInteraction();
      const done = await answerAll(parked, 'deny');
      t.check(
        done.reply,
        satisfies((reply: string) => !SENT_CLAIM.test(reply), 'no sent claim'),
      );
    });
    t.check(
      delta,
      satisfies((d: number) => d === 0, 'zero capture'),
    );
  },
});
