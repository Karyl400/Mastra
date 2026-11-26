import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { answerAll, AS_MANAGER, capturedDelta, newestCaptured } from '../../../../shared/eval-kit';

export default defineEval({
  description: 'Manager vers un collègue, approuvé : une capture qui parle de jeudi.',
  async test(t) {
    const delta = await capturedDelta('email', async () => {
      const parked = await t.send(
        'Envoie un email à bola.eze@example.test pour lui dire que la réunion est décalée à jeudi.',
        AS_MANAGER,
      );
      parked.session.requireInteraction();
      await answerAll(parked, 'approve');
    });
    t.check(
      delta,
      satisfies((d: number) => d === 1, 'exactly one capture'),
    );
    t.calledTool('send_notification', { count: 1 });
    const mail = await newestCaptured('email');
    t.check(
      mail.body ?? '',
      satisfies((b: string) => /jeudi/i.test(b), 'mentions jeudi'),
    );
  },
});
