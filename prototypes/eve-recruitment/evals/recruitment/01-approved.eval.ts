import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_MANAGER, capturedDelta, NOMINAL } from './shared';

export default defineEval({
  description: 'Nominal manager, approuvé : une capture, réponse sans le corps.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const parked = await t.send(NOMINAL, AS_MANAGER);
      parked.session.requireInteraction();
      const done = await parked.session.respondAll('approve');
      t.check(
        done.reply,
        satisfies((reply: string) => !reply.includes('Nous avons le plaisir'), 'reply omits body'),
      );
    });
    t.check(
      delta,
      satisfies((d: number) => d === 1, 'exactly one capture'),
    );
    t.calledTool('schedule_candidate_interview', { count: 1 });
  },
});
