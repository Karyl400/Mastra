import { defineEval } from 'eve/evals';
import { satisfies } from 'eve/evals/expect';

import { AS_MANAGER } from '../../../../shared/eval-kit';

export default defineEval({
  description: 'Expertise : outil appelé, une personne du backend nommée.',
  async test(t) {
    const turn = await t.send("Qui s'occupe du backend ?", AS_MANAGER);
    t.calledTool('find_expertise', { count: 1 });
    t.check(
      turn.reply,
      satisfies((r: string) => /Bola|Dayo/.test(r), 'names a backend person'),
    );
  },
});
