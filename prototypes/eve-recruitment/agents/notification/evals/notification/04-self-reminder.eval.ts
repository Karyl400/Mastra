import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_EMPLOYEE, capturedDelta } from '../../../../shared/eval-kit';

const dayIn = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export default defineEval({
  description: 'Rappel pour soi-même : approuvé sans pause, une capture.',
  async test(t) {
    const delta = await capturedDelta('reminder', async () => {
      const turn = await t.send(
        `Programme-moi un rappel pour le ${dayIn(14)} : relire le contrat.`,
        AS_EMPLOYEE,
      );
      t.check(
        turn.interactions.length,
        satisfies((n: number) => n === 0, 'no pause'),
      );
    });
    t.calledTool('schedule_reminder', { count: 1 });
    t.check(
      delta,
      satisfies((d: number) => d === 1, 'exactly one capture'),
    );
  },
});
