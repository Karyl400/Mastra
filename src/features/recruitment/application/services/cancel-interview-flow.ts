import { logger } from '../../../../shared/logger';
import { canManageInterviews } from '../../../../shared/interview/can-manage-interviews';
import { buildRunKey, type makeRunGuard } from '../../../../shared/idempotency/guard';
import {
  readSlackContext,
  writeAuthorizationNotice,
} from '../../../../shared/slack-request-context';
import { ESCALATION_CONTACT } from '../../../../shared/escalation';
import { confirmationAwaited } from './confirmation/confirmation-awaited';
import {
  prepareInterviewCancellation,
  type PrepareCancellationDeps,
} from './prepare-interview-cancellation';

export interface CancellationFlowDeps extends Omit<PrepareCancellationDeps, 'now'> {
  readonly directoryRepo?: {
    findBySlackUserId(id: string): Promise<{ email?: string | null } | null>;
  };
  readonly now?: () => Date;
}

type RunGuard = ReturnType<typeof makeRunGuard>;
type RequestCtx = Parameters<typeof canManageInterviews>[0];

const REFUSALS = {
  forbidden: `Seul ${ESCALATION_CONTACT} peut annuler un entretien. Dis-le simplement, sans t'excuser, et ne propose aucun autre moyen de le faire.`,
  no_slack_context:
    'Cette action doit être demandée depuis Slack — je ne peux pas afficher la confirmation ailleurs.',
  not_found:
    "Je n'ai aucun entretien à venir enregistré pour cette adresse. Dis-le simplement, ne devine rien et ne propose pas d'autre moyen de l'annuler.",
  post_failed: "Je n'ai pas pu afficher la confirmation. Rien n'a été envoyé.",
  already_prepared:
    'Une annulation a déjà été préparée pour ce message. Dis-le simplement, et invite la personne à te redemander dans un message séparé.',
} as const;

export const AWAITING_HINT =
  "L'email d'annulation complet et la question sont DÉJÀ sous les yeux de la personne. Réponds EXACTEMENT : « Dis-moi « oui » ou « non ». » Rien d'autre — ne répète pas l'email, et ne dis jamais qu'il est envoyé.";

export function refused(reason: keyof typeof REFUSALS) {
  return { status: 'refused', reason, hint: REFUSALS[reason] } as const;
}

async function requesterEmail(deps: CancellationFlowDeps, slackUserId: string) {
  try {
    return (await deps.directoryRepo?.findBySlackUserId(slackUserId))?.email ?? undefined;
  } catch (error) {
    logger.warn('Adresse du demandeur non résolue', { error: String(error) });
    return undefined;
  }
}

async function guardCancellation(ctx: RequestCtx, runGuard: RunGuard) {
  if (!canManageInterviews(ctx)) {
    writeAuthorizationNotice(ctx, `Seul ${ESCALATION_CONTACT} peut annuler un entretien.`);
    return { refusal: refused('forbidden') };
  }
  const slack = readSlackContext(ctx);
  if (!slack?.channel || !slack.slackUserId) {
    return { refusal: refused('no_slack_context') };
  }
  const runKey = buildRunKey(slack.eventTs, 'cancelCandidateInterview', []);
  if (runKey && (await runGuard.get(runKey))) {
    return { refusal: refused('already_prepared') };
  }
  return { channel: slack.channel, userId: slack.slackUserId, threadTs: slack.threadTs, runKey };
}

type Guarded = { channel: string; userId: string; threadTs: string | undefined };

function prepare(deps: CancellationFlowDeps, to: string, guarded: Guarded) {
  const now = deps.now ?? (() => new Date());
  return requesterEmail(deps, guarded.userId).then((replyTo) =>
    prepareInterviewCancellation({ ...deps, now }, { ...guarded, to, replyTo }),
  );
}

export async function runCancellation(
  deps: CancellationFlowDeps,
  runGuard: RunGuard,
  input: { readonly candidateEmail: string },
  ctx: RequestCtx,
) {
  const guarded = await guardCancellation(ctx, runGuard);
  if ('refusal' in guarded) {
    return guarded.refusal;
  }
  const prepared = await prepare(deps, input.candidateEmail, guarded);
  if (!prepared.ok) {
    return refused(prepared.reason);
  }
  if (guarded.runKey) {
    await runGuard.remember(guarded.runKey, true);
  }
  return confirmationAwaited(ctx, { whenLabel: prepared.whenLabel, hint: AWAITING_HINT });
}
