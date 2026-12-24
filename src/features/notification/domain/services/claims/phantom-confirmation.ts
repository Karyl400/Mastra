import { normalizeForClaims } from '../claim-reconciliation';

const CONFIRMATION_ASKS: readonly RegExp[] = [
  /\b(?:reponds?|repondez|dis|ecris|tape)(?: moi)?\W{1,3}oui\b/,
  /\breponds? par oui\b/,
  /\btu confirmes\b/,
  /\bconfirmes-tu\b/,
  /\bvous confirmez\b/,
];

export const PHANTOM_CONFIRMATION_NOTICE =
  "\n\n_Je me relis : je n'ai rien préparé à ce tour, donc un « oui » ne déclencherait rien. Redonne-moi la demande en entier et je te montre l'aperçu._";

export function detectPhantomConfirmation(answer: string): string | null {
  const normalized = normalizeForClaims(answer);
  return CONFIRMATION_ASKS.find((pattern) => pattern.test(normalized))?.source ?? null;
}
