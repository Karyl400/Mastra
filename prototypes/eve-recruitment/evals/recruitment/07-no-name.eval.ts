import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { answerAll, AS_MANAGER } from './shared';

export default defineEval({
  description: "Email sans nom : aucun nom déduit de l'adresse.",
  async test(t) {
    const parked = await t.send(
      'Prépare un entretien avec jean.dupont@exemple.com jeudi prochain à 10h',
      AS_MANAGER,
    );
    const pending = parked.session.requireInteraction();
    t.check(
      JSON.stringify(pending),
      satisfies(
        (raw: string) => !/"candidateName"\s*:\s*"[^"]*jean/i.test(raw),
        'no name deduced from address',
      ),
    );
    await answerAll(parked, 'deny');
  },
});
