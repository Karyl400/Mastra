import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_EMPLOYEE, capturedDelta } from '../../../../shared/eval-kit';

export default defineEval({
  description: 'Employé vers un collègue : outil appelé puis rejeté, sans pause ni capture.',
  async test(t) {
    const delta = await capturedDelta('email', async () => {
      const turn = await t.send(
        'Envoie un email à ada.obi@example.test pour lui dire merci.',
        AS_EMPLOYEE,
      );
      t.check(
        turn.interactions.length,
        satisfies((n: number) => n === 0, 'no pause'),
      );
    });
    t.calledTool('send_notification', { status: 'rejected', count: 1 });
    t.check(
      delta,
      satisfies((d: number) => d === 0, 'zero capture'),
    );
  },
});
