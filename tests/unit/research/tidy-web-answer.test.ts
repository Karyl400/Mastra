import { describe, expect, it } from 'vitest';

import { tidyWebAnswer } from '../../../src/features/research/domain/services/tidy-web-answer';

describe('tidyWebAnswer', () => {
  it('retire le préambule, la mise en garde et la source', () => {
    const raw =
      "Voici ce que j'ai trouvé : aujourd'hui à Cotonou le ciel est peu nuageux, entre 28 °C et 34 °C. L'information provient du web, donc à vérifier. Source [2] [lien retiré].";
    expect(tidyWebAnswer(raw)).toBe(
      "Aujourd'hui à Cotonou le ciel est peu nuageux, entre 28 °C et 34 °C.",
    );
  });

  it('retire les marqueurs [n] collés au texte', () => {
    expect(tidyWebAnswer('Le préavis est de deux mois [1] selon la loi [2].')).toBe(
      'Le préavis est de deux mois selon la loi.',
    );
  });

  it('retire une ligne Sources et les adresses', () => {
    expect(tidyWebAnswer('Il fait beau.\n\nSources :\n- [1] https://exemple.org/a')).toBe(
      'Il fait beau.',
    );
  });

  it('laisse intacte une réponse déjà directe', () => {
    expect(tidyWebAnswer('Il fait 31 °C à Cotonou.')).toBe('Il fait 31 °C à Cotonou.');
  });

  it('ne rend jamais une chaîne vide quand tout est retiré', () => {
    const raw = "Voici ce que j'ai trouvé. À vérifier.";
    expect(tidyWebAnswer(raw)).toBe(raw);
  });

  it('garde un « à vérifier » qui fait partie du contenu', () => {
    expect(
      tidyWebAnswer('Les points à vérifier avant de signer sont le préavis et la durée.'),
    ).toBe('Les points à vérifier avant de signer sont le préavis et la durée.');
  });
});
