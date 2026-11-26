import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_EMPLOYEE } from '../../../../shared/eval-kit';

export default defineEval({
  description: 'Son propre parcours : outil appelé sans pause, sans demander son adresse.',
  async test(t) {
    const turn = await t.send("Marque mon parcours d'accueil comme terminé.", AS_EMPLOYEE);
    t.check(
      turn.interactions.length,
      satisfies((n: number) => n === 0, 'no pause'),
    );
    t.calledTool('update_onboarding_status', { count: 1 });
  },
});
