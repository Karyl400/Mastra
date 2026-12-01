export type AttachmentVerdict =
  'no_requester' | 'no_document' | 'not_allowed' | 'part_out_of_range';

const VERDICT_HINTS: Record<AttachmentVerdict, string> = {
  no_requester: "Hors Slack : pas d'identité, donc rien à lire. Dis-le, ne réessaie pas.",
  no_document:
    'Aucun document lisible dans cette conversation (jamais déposé, ou conservé trop longtemps). Demande à la personne de le redéposer, sans rien supposer de son contenu.',
  not_allowed:
    "Ce document appartient à quelqu'un d'autre. Dis-le simplement, sans rien en révéler.",
  part_out_of_range:
    'Cette partie n’existe pas. Reprends une partie comprise dans le total annoncé.',
};

export function refuseAttachment(reason: AttachmentVerdict) {
  return { found: false as const, reason, hint: VERDICT_HINTS[reason] };
}
