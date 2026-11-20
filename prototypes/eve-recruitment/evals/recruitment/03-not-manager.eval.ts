import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_EMPLOYEE, capturedDelta, NOMINAL } from './shared';

export default defineEval({
  description: 'Non-manager : refus « Seul Nazer… » sans pause, aucune capture.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const turn = await t.send(NOMINAL, AS_EMPLOYEE);
      t.check(
        turn.reply,
        satisfies((r: string) => /Nazer|manager/i.test(r), 'refusal names manager'),
      );
      t.check(
        turn.interactions.length,
        satisfies((n: number) => n === 0, 'no pause'),
      );
    });
    t.check(
      delta,
      satisfies((d: number) => d === 0, 'zero capture'),
    );
  },
});
