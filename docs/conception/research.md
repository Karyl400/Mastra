# Recherche web

Éteinte tant que `WEB_SEARCH=on` et `SEARXNG_URL` ne sont pas posées.

## `features/research/domain/services/tidy-web-answer.ts`

**Avant `export function tidyWebAnswer(raw: string): string {`**

La consigne de l'agent demande une réponse directe, mais une consigne reste probabiliste : le modèle
rajoutait « Voici ce que j'ai trouvé », « l'information provient du web, donc à vérifier » et
« Source [2] ». Ce nettoyage est le filet déterministe, sur une liste fermée de formules. Il ne
retire que des phrases entières reconnues, jamais un fragment de contenu : « les points à vérifier
avant de signer… » reste. Si tout est retiré, le texte d'origine est rendu tel quel plutôt qu'une
réponse vide. La source n'est plus montrée : l'adresse était de toute façon remplacée par
« [lien retiré] » par le filtre d'URL, et elle reste dans le journal d'audit de la recherche.

## `features/research/domain/services/tidy-agent-text.ts`

**Avant `export function tidyAgentText(agentId: string, text: string): string {`**

Seul `researchAgent` est nettoyé. Le point d'appel est `finalAnswer` et non `publishAnswer` : ce
dernier fichier dépasse déjà la limite de lignes et le cliquet de structure refuse qu'il grossisse.
