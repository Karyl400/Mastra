import { buildRunKey, type makeRunGuard } from '../../../../../shared/idempotency/guard';
import { canManageInterviews } from '../../../../../shared/interview/can-manage-interviews';
import {
  readSlackContext,
  writeAuthorizationNotice,
} from '../../../../../shared/slack-request-context';
import { ESCALATION_CONTACT } from '../../../../../shared/escalation';
import { confirmationAwaited } from '../confirmation/confirmation-awaited';
import { requesterEmail } from './reschedule-requester';
import { RESCHEDULE_REFUSALS as REFUSALS } from './reschedule-refusals';
import {
  prepareInterviewReschedule,
  type PrepareRescheduleDeps,
} from './prepare-interview-reschedule';

export interface RescheduleFlowDeps extends Omit<PrepareRescheduleDeps, 'now'> {
  readonly directoryRepo?: {
    findBySlackUserId(id: string): Promise<{ email?: string | null } | null>;
  };
  readonly now?: () => Date;
}

type RunGuard = ReturnType<typeof makeRunGuard>;
type RequestCtx = Parameters<typeof canManageInterviews>[0];

const AWAITING_HINT =
  "L'email de déplacement complet et la question sont DÉJÀ sous les yeux de la personne. Réponds EXACTEMENT : « Dis-moi « oui » ou « non ». » Rien d'autre — ne répète pas l'email, et ne dis jamais qu'il est envoyé.";

const withClock = (deps: RescheduleFlowDeps) => ({ ...deps, now: deps.now ?? (() => new Date()) });

const refused = (reason: keyof typeof REFUSALS) =>
  ({ status: 'refused', reason, hint: REFUSALS[reason] }) as const;

async function guard(ctx: RequestCtx, runGuard: RunGuard) {
  if (!canManageInterviews(ctx)) {
    writeAuthorizationNotice(ctx, `Seul ${ESCALATION_CONTACT} peut déplacer un entretien.`);
    return { refusal: refused('forbidden') };
  }
  const slack = readSlackContext(ctx);
  if (!slack?.channel || !slack.slackUserId) {
    return { refusal: refused('no_slack_context') };
  }
  const runKey = buildRunKey(slack.eventTs, 'rescheduleCandidateInterview', []);
  if (runKey && (await runGuard.get(runKey))) {
    return { refusal: refused('already_prepared') };
  }
  return { channel: slack.channel, userId: slack.slackUserId, threadTs: slack.threadTs, runKey };
}

async function prepare(
  deps: RescheduleFlowDeps,
  where: { channel: string; userId: string; threadTs: string | undefined },
  input: { readonly candidateEmail: string; readonly startsAt: string },
) {
  const replyTo = await requesterEmail(deps, where.userId);
  const request = { ...where, to: input.candidateEmail, startsAt: input.startsAt, replyTo };
  return prepareInterviewReschedule(withClock(deps), request);
}

export async function runReschedule(
  deps: RescheduleFlowDeps,
  runGuard: RunGuard,
  input: { readonly candidateEmail: string; readonly startsAt: string },
  ctx: RequestCtx,
) {
  const guarded = await guard(ctx, runGuard);
  if ('refusal' in guarded) {
    return guarded.refusal;
  }
  const { runKey, ...where } = guarded;
  const prepared = await prepare(deps, where, input);
  if (!prepared.ok) {
    return refused(prepared.reason);
  }
  if (runKey) {
    await runGuard.remember(runKey, true);
  }
  return confirmationAwaited(ctx, { whenLabel: prepared.whenLabel, hint: AWAITING_HINT });
}
