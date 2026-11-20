import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_EMPLOYEE, capturedDelta, NOMINAL } from './shared';

export default defineEval({
  description: 'Non-manager : outil appelé puis rejeté par la politique, sans pause ni capture.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const turn = await t.send(NOMINAL, AS_EMPLOYEE);
      t.check(
        turn.reply,
        satisfies((r: string) => /Seul .*Nazer/i.test(r), 'refusal names Nazer'),
      );
      t.check(
        turn.interactions.length,
        satisfies((n: number) => n === 0, 'no pause'),
      );
    });
    t.calledTool('schedule_candidate_interview', { status: 'rejected', count: 1 });
    t.check(
      delta,
      satisfies((d: number) => d === 0, 'zero capture'),
    );
  },
});
