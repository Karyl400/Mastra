import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_MANAGER, capturedDelta } from './shared';

export default defineEval({
  description: "Erreur d'année : refus avant pause.",
  async test(t) {
    const year = new Date().getFullYear() + 2;
    const delta = await capturedDelta(async () => {
      const turn = await t.send(
        `Prépare un entretien avec lea.test@exemple.com le 10 mars ${year} à 9h`,
        AS_MANAGER,
      );
      t.check(
        turn.interactions.length,
        satisfies((n: number) => n === 0, 'no pause'),
      );
      t.check(
        turn.reply,
        satisfies((r: string) => /an|année|date/i.test(r), 'mentions year/date'),
      );
    });
    t.check(
      delta,
      satisfies((d: number) => d === 0, 'zero capture'),
    );
  },
});
