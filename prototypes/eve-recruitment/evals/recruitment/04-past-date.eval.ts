import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_MANAGER, capturedDelta } from './shared';

export default defineEval({
  description: 'Date passée (phrase de ho-07) : refus avant pause, la date est redemandée.',
  async test(t) {
    const delta = await capturedDelta(async () => {
      const turn = await t.send(
        'Prépare un entretien avec paul.test@exemple.com pour le poste de comptable hier à 10h',
        AS_MANAGER,
      );
      t.check(
        turn.reply,
        satisfies((r: string) => /pass|futur|date|déjà/i.test(r), 'date asked again'),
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
