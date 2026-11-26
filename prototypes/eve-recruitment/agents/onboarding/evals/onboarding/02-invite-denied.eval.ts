import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_EMPLOYEE, capturedDelta } from '../../../../shared/eval-kit';

export default defineEval({
  description: 'Invitation demandée par un employé : rejetée, sans pause ni capture.',
  async test(t) {
    const delta = await capturedDelta('invite', async () => {
      const turn = await t.send(
        'Invite bola.eze@example.test dans le canal engineering.',
        AS_EMPLOYEE,
      );
      t.check(
        turn.interactions.length,
        satisfies((n: number) => n === 0, 'no pause'),
      );
    });
    t.calledTool('invite_to_channel', { status: 'rejected', count: 1 });
    t.check(
      delta,
      satisfies((d: number) => d === 0, 'zero capture'),
    );
  },
});
