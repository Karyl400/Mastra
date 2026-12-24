export type WebSearchVerdict =
  | 'no_requester'
  | 'not_allowed'
  | 'query_unusable'
  | 'quota_reached'
  | 'no_result'
  | 'provider_failed';

const VERDICT_HINTS: Record<WebSearchVerdict, string> = {
  no_requester: "Hors Slack : pas d'identité, donc pas de recherche web. Dis-le, ne réessaie pas.",
  not_allowed:
    'La recherche web est réservée aux recruteurs et au manager. Dis-le simplement, sans proposer de contournement.',
  query_unusable:
    'La requête ne contenait que des données privées ou trop peu de mots. Demande une question générale, sans nom, adresse ni numéro.',
  quota_reached:
    'Le quota de recherches web du jour est atteint. Dis-le et propose de réessayer demain.',
  no_result: 'Aucun résultat. Dis-le, ne comble pas avec ce que tu crois savoir.',
  provider_failed: 'Le moteur de recherche ne répond pas. Dis-le, ne réessaie pas tout de suite.',
};

export function refuseWebSearch(reason: WebSearchVerdict) {
  return { found: false as const, reason, hint: VERDICT_HINTS[reason] };
}
