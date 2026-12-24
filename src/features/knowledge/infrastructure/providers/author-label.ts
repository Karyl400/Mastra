import { logger } from '../../../../shared/logger';

export async function readAuthorLabel(
  resolve: (authorId: string) => Promise<string | null | undefined>,
  authorId: string,
): Promise<string | null> {
  try {
    return (await resolve(authorId)) || null;
  } catch (error) {
    logger.debug('Knowledge — nom d’auteur illisible', { error: String(error) });
    return null;
  }
}
