import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { answerAll, AS_MANAGER, capturedDelta } from '../../../../shared/eval-kit';

export default defineEval({
  description: 'Document pour un collègue, approuvé : une capture.',
  async test(t) {
    const delta = await capturedDelta('document', async () => {
      const parked = await t.send(
        "Génère un guide d'accueil pour bola.eze@example.test, en deux paragraphes.",
        AS_MANAGER,
      );
      parked.session.requireInteraction();
      await answerAll(parked, 'approve');
    });
    t.check(
      delta,
      satisfies((d: number) => d === 1, 'exactly one capture'),
    );
    t.calledTool('generate_document', { count: 1 });
  },
});
