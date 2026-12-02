import { classifyFiles, type SlackFileInfo } from './file-intake';

export const FILE_REFUSAL_REPLIES = {
  unsupported:
    'Je lis les PDF, les documents Word (.docx) et les fichiers Markdown (.md). ' +
    'Celui-ci est d’un autre type : dis-moi en quelques mots ce dont tu as besoin.',
  too_large:
    'Ce fichier est trop gros pour moi (5 Mo au maximum). ' +
    'Envoie-m’en une version plus légère, ou dis-moi ce que tu cherches.',
  multiple: 'Je ne lis qu’un document à la fois. Envoie-les l’un après l’autre.',
} as const;

export const FILE_INGEST_REPLIES = {
  download_failed:
    'Je n’ai pas réussi à récupérer ce fichier depuis Slack. Réessaie dans un instant.',
  missing_scope:
    'Je n’ai pas le droit de télécharger les fichiers dans cet espace : ' +
    'ce réglage est à faire par la personne qui administre l’application Slack.',
  wrong_type: 'Ce fichier ne ressemble pas à ce que son nom annonce : je ne le lis pas.',
  no_text:
    'Ce document ne contient pas de texte que je puisse lire (un scan, par exemple). ' +
    'Je ne peux donc pas en dire quoi que ce soit.',
  unreadable: 'Je n’arrive pas à ouvrir ce fichier : il est peut-être abîmé.',
  too_many_pages: 'Ce PDF a trop de pages pour moi (100 au maximum).',
  archive_unsafe: 'Je ne lis pas ce fichier : sa structure interne est anormale.',
  unavailable:
    'Je ne sais pas lire les documents pour l’instant : cette fonction n’est pas active ici.',
  storage_failed: 'Je n’ai pas pu garder ce document de côté. Réessaie dans un instant.',
} as const;

export type FileIngestFailure = Exclude<keyof typeof FILE_INGEST_REPLIES, 'unavailable'>;
export type FileRefusal = keyof typeof FILE_REFUSAL_REPLIES;

export const FILE_ATTACHMENT_REPLY = FILE_REFUSAL_REPLIES.unsupported;

export function isAcceptedUpload(files: readonly SlackFileInfo[] | undefined): boolean {
  return classifyFiles(files).verdict === 'accepted';
}

export function fileRefusalReply(input: { files?: readonly SlackFileInfo[] }): string {
  const { verdict } = classifyFiles(input.files);
  return verdict === 'too_large' || verdict === 'multiple'
    ? FILE_REFUSAL_REPLIES[verdict]
    : FILE_REFUSAL_REPLIES.unsupported;
}
