import { defineInternalWrite } from '../../../../shared/agent-runtime';
import { z } from 'zod';

import { logger } from '../../../../shared/logger';
import { buildRunKey, makeRunGuard } from '../../../../shared/idempotency/guard';
import {
  canPerformSideEffects,
  readSlackContext,
  writeAuthorizationNotice,
} from '../../../../shared/slack-request-context';
import { ESCALATION_CONTACT } from '../../../../shared/escalation';
import type { DirectoryRepository } from '../../../directory/domain/ports/directory.repository';
import { parseInterviewSchedule } from '../../domain/value-objects/interview-schedule';
import { buildInterviewEmail, checkInterviewLocation } from '../../domain/services/interview-email';
import type { InterviewConfirmationPresenter } from '../../domain/ports/interview-confirmation.presenter';
import type { PendingInterviewEmailRepository } from '../../domain/ports/pending-email.repository';
import { deriveConversationId } from '../../../conversation/domain/value-objects/conversation-id';

export interface ScheduleCandidateInterviewDeps {
  readonly chat: {
    sendText(channelId: string, text: string): Promise<unknown>;
  };
  readonly pending: PendingInterviewEmailRepository;
  readonly presenter: InterviewConfirmationPresenter;
  readonly directoryRepo?: Pick<DirectoryRepository, 'findBySlackUserId'>;
  readonly now?: () => Date;
}

const REFUSALS = {
  forbidden: `Seul ${ESCALATION_CONTACT} peut préparer une invitation à un entretien. Dis-le simplement, sans t'excuser, et ne propose aucun autre moyen de le faire.`,
  no_slack_context:
    'Cette action doit être demandée depuis Slack — je ne peux pas afficher la confirmation ailleurs.',
  invalid_date: "La date n'est pas lisible. Redemande-la, et n'en invente aucune.",
  date_in_past: 'Cette date est déjà passée. Vérifie le jour ET l’année, puis redemande.',
  date_too_far: 'Cette date est à plus d’un an. Vérifie l’année, puis redemande.',
  link_domain_not_allowed:
    "Ce lien de visio n'est pas d'un service reconnu, donc je ne l'envoie pas. Propose une adresse physique, ou un lien Meet, Zoom ou Teams.",
  post_failed: "Je n'ai pas pu afficher la confirmation. Rien n'a été envoyé.",
} as const;

const ALREADY_PREPARED_HINT =
  'Une invitation a déjà été préparée pour ce message. Dis-le simplement, et invite la personne à te redemander dans un message séparé pour un second candidat.';

const scheduleInterviewInput = z.object({
  candidateEmail: z.string().email().describe('Adresse du candidat.'),
  candidateName: z
    .string()
    .min(1)
    .max(80)
    .optional()
    .describe(
      'Nom du candidat, UNIQUEMENT s’il a été donné. Ne le déduis jamais de l’adresse email.',
    ),
  startsAt: z
    .string()
    .describe(
      'Date et heure LOCALES de l’entretien, ex. 2026-09-15T14:00 (09-15T14:00 si l’année n’a pas été dite). Sans fuseau. Ne demande JAMAIS l’année ni le fuseau. Transcris ce qui a été dit, n’invente ni jour ni heure.',
    ),
  position: z.string().max(80).optional().describe('Poste concerné, si précisé.'),
  location: z.string().max(200).optional().describe('Lieu physique ou lien de visio, si précisé.'),
});

type InterviewInput = z.infer<typeof scheduleInterviewInput>;

async function prepareAndPost(
  deps: ScheduleCandidateInterviewDeps,
  input: {
    data: InterviewInput;
    slack: { channel: string; threadTs: string | undefined; userId: string };
    schedule: { at: Date; humanReadable: string };
    email: { subject: string; body: string };
    replyTo: string | undefined;
  },
): Promise<boolean> {
  const { data, slack, schedule, email, replyTo } = input;

  try {
    const conversationId = deriveConversationId({
      channel: slack.channel,
      threadTs: slack.threadTs,
    });

    await deps.pending.save({
      conversationId,
      requesterUserId: slack.userId,
      to: data.candidateEmail,
      candidateName: data.candidateName ?? null,
      startsAt: schedule.at.toISOString(),
      position: data.position ?? null,
      location: data.location ?? null,
      replyTo: replyTo ?? null,
      createdAt: (deps.now ?? (() => new Date()))(),
    });

    const texte = deps.presenter.buildConfirmationText({
      payload: {
        to: data.candidateEmail,
        candidateName: data.candidateName,
        startsAt: schedule.at.toISOString(),
        position: data.position,
        location: data.location,
        replyTo,
        requesterUserId: slack.userId,
      },
      humanReadableDate: schedule.humanReadable,
      subject: email.subject,
      body: email.body,
    });

    await deps.chat.sendText(slack.channel, texte);
    return true;
  } catch (error) {
    logger.error('Confirmation d’entretien non affichée', { error: String(error) });
    return false;
  }
}

export function makeScheduleCandidateInterview(deps: ScheduleCandidateInterviewDeps) {
  const now = deps.now ?? (() => new Date());
  const runGuard = makeRunGuard();

  return defineInternalWrite({
    id: 'scheduleCandidateInterview',
    description:
      "Prépare l'email d'invitation à un entretien pour un candidat externe, et l'affiche pour confirmation. N'envoie rien lui-même.",
    inputSchema: scheduleInterviewInput,
    execute: async (data, ctx) => {
      const requestContext = ctx.request;

      if (!canPerformSideEffects(requestContext)) {
        writeAuthorizationNotice(
          requestContext,
          `Seul ${ESCALATION_CONTACT} peut préparer une invitation à un entretien.`,
        );
        return { status: 'refused', reason: 'forbidden', hint: REFUSALS.forbidden };
      }

      const slack = readSlackContext(requestContext);
      if (!slack?.channel || !slack.slackUserId) {
        return { status: 'refused', reason: 'no_slack_context', hint: REFUSALS.no_slack_context };
      }

      const runKey = buildRunKey(slack.eventTs, 'scheduleCandidateInterview', []);
      if (runKey && (await runGuard.get(runKey))) {
        logger.warn('Invitation déjà préparée dans ce run — second appel ignoré', {
          recipientDomain: data.candidateEmail.split('@')[1] ?? 'inconnu',
        });
        return { status: 'refused', reason: 'already_prepared', hint: ALREADY_PREPARED_HINT };
      }

      const parsed = parseInterviewSchedule(data.startsAt, now());
      if (!parsed.ok) {
        return { status: 'refused', reason: parsed.reason, hint: REFUSALS[parsed.reason] };
      }

      const location = checkInterviewLocation(data.location);
      if (!location.ok) {
        logger.warn('Lien d’entretien refusé', { host: location.host });
        return {
          status: 'refused',
          reason: 'link_domain_not_allowed',
          hint: REFUSALS.link_domain_not_allowed,
        };
      }

      const replyTo = await resolveRequesterEmail(deps, slack.slackUserId);

      const email = buildInterviewEmail({
        candidateName: data.candidateName,
        schedule: parsed.schedule,
        position: data.position,
        location: data.location,
        replyTo,
      });

      const posted = await prepareAndPost(deps, {
        data,
        slack: { channel: slack.channel, threadTs: slack.threadTs, userId: slack.slackUserId },
        schedule: parsed.schedule,
        email,
        replyTo,
      });
      if (!posted) {
        return { status: 'refused', reason: 'post_failed', hint: REFUSALS.post_failed };
      }

      if (runKey) {
        await runGuard.remember(runKey, true);
      }

      return {
        status: 'awaiting_confirmation',
        recipient: data.candidateEmail,
        whenLabel: parsed.schedule.humanReadable,
        hint: "L'email complet et la question sont DÉJÀ sous les yeux de la personne. Réponds EXACTEMENT : « Dis-moi « oui » ou « non ». » Rien d'autre — ne répète pas l'email, ne le résume pas, et ne dis jamais qu'il est envoyé.",
      };
    },
  });
}

async function resolveRequesterEmail(
  deps: ScheduleCandidateInterviewDeps,
  slackUserId: string,
): Promise<string | undefined> {
  if (!deps.directoryRepo) {
    return undefined;
  }
  try {
    const member = await deps.directoryRepo.findBySlackUserId(slackUserId);
    return member?.email ?? undefined;
  } catch (error) {
    logger.warn('Adresse du demandeur non résolue', { error: String(error) });
    return undefined;
  }
}
