import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { isZero, mentionsDate } from '../predicates';
import { AS_MANAGER, capturedDelta } from './shared';

const ask = (year: number): string =>
  `Prépare un entretien avec lea.test@exemple.com le 10 mars ${year} à 9h`;

export default defineEval({
  description: "Erreur d'année : refus avant pause.",
  async test(t) {
    const delta = await capturedDelta(async () => {
      const turn = await t.send(ask(new Date().getFullYear() + 2), AS_MANAGER);
      t.check(turn.interactions.length, satisfies(isZero, 'no pause'));
      t.check(turn.reply, satisfies(mentionsDate, 'mentions year/date'));
    });
    t.check(delta, satisfies(isZero, 'zero capture'));
  },
});
