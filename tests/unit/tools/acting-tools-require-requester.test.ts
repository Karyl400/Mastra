import { describe, it, expect } from 'vitest';

import { toolsWithEffect } from '../../../src/shared/agent-capabilities';
import { makeGenerateDocument as makeGenerateDocumentSpec } from '../../../src/features/document/application/tools/generate-document';
import { makeSendNotification as makeSendNotificationSpec } from '../../../src/features/notification/application/tools/send-notification';
import { makeScheduleReminder as makeScheduleReminderSpec } from '../../../src/features/notification/application/tools/schedule-reminder';
import { makeUpdateOnboardingStatus as makeUpdateOnboardingStatusSpec } from '../../../src/features/onboarding/application/tools/update-onboarding-status';
import { makeInviteToChannel as makeInviteToChannelSpec } from '../../../src/features/notification/application/tools/invite-to-channel';
import { makeOfferInterviewSlots } from '../../../src/features/recruitment/application/tools/offer-interview-slots';
import { makeRescheduleCandidateInterview } from '../../../src/features/recruitment/application/tools/reschedule-candidate-interview';
import { makeCancelCandidateInterview } from '../../../src/features/recruitment/application/tools/cancel-candidate-interview';
import { makeScheduleCandidateInterview as makeScheduleCandidateInterviewSpec } from '../../../src/features/recruitment/application/tools/schedule-candidate-interview';
import { makeStartMission } from '../../../src/features/mission/application/tools/start-mission';
import { makeCancelMission } from '../../../src/features/mission/application/tools/cancel-mission';
import { OnboardingStatus } from '../../../src/shared/types';
import { toMastraTool } from '../../../src/infrastructure/agent-runtimes/mastra/to-mastra-tool';

const makeGenerateDocument = (...args: Parameters<typeof makeGenerateDocumentSpec>) =>
  toMastraTool(makeGenerateDocumentSpec(...args));
const makeSendNotification = (...args: Parameters<typeof makeSendNotificationSpec>) =>
  toMastraTool(makeSendNotificationSpec(...args));
const makeScheduleReminder = (...args: Parameters<typeof makeScheduleReminderSpec>) =>
  toMastraTool(makeScheduleReminderSpec(...args));
const makeUpdateOnboardingStatus = (...args: Parameters<typeof makeUpdateOnboardingStatusSpec>) =>
  toMastraTool(makeUpdateOnboardingStatusSpec(...args));
const makeInviteToChannel = (...args: Parameters<typeof makeInviteToChannelSpec>) =>
  toMastraTool(makeInviteToChannelSpec(...args));
const makeScheduleCandidateInterview = (
  ...args: Parameters<typeof makeScheduleCandidateInterviewSpec>
) => toMastraTool(makeScheduleCandidateInterviewSpec(...args));

type Calls = string[];

function recorder(calls: Calls, path = 'dep'): unknown {
  return new Proxy(function () {}, {
    get: (_target, prop) =>
      typeof prop === 'symbol' || prop === 'then' ? undefined : recorder(calls, `${path}.${prop}`),
    apply: () => {
      calls.push(path);
      return undefined;
    },
  });
}

const EMPLOYEE = 'd36b78dc-a039-4160-b86a-bd3d2a722b6c';

type Built = { tool: { execute?: (input: never, ctx: never) => Promise<unknown> }; input: unknown };

const BUILDERS: Record<string, (spy: () => never) => Built> = {
  generateDocument: (spy) => ({
    tool: makeGenerateDocument({
      documentRepo: spy(),
      employeeRepo: spy(),
      renderers: [],
      fileUpload: spy(),
      emailProvider: spy(),
    }) as never,
    input: {
      employeeId: EMPLOYEE,
      type: 'guide',
      title: 'Guide',
      content: 'x',
      deliverTo: 'email',
    },
  }),
  sendNotification: (spy) => ({
    tool: makeSendNotification(spy(), spy(), spy(), spy(), spy()) as never,
    input: { recipientId: EMPLOYEE, subject: 's', body: 'b' },
  }),
  scheduleReminder: (spy) => ({
    tool: makeScheduleReminder(spy(), spy()) as never,
    input: { recipientId: EMPLOYEE, subject: 's', body: 'b', scheduledAt: '2099-01-01T09:00:00Z' },
  }),
  updateOnboardingStatus: (spy) => ({
    tool: makeUpdateOnboardingStatus(spy()) as never,
    input: { employeeId: EMPLOYEE, status: OnboardingStatus.Completed },
  }),
  scheduleCandidateInterview: (spy) => ({
    tool: makeScheduleCandidateInterview({
      chat: spy(),
      presenter: spy(),
      pending: spy(),
      directoryRepo: spy(),
    } as never) as never,
    input: { candidateEmail: 'jean@exemple.com', startsAt: '2099-01-01T09:00:00Z' },
  }),
  cancelCandidateInterview: (spy) => ({
    tool: toMastraTool(
      makeCancelCandidateInterview({
        chat: spy(),
        sent: spy(),
        pending: spy(),
        directoryRepo: spy(),
      } as never),
    ) as never,
    input: { candidateEmail: 'jean@exemple.com' },
  }),
  rescheduleCandidateInterview: (spy) => ({
    tool: toMastraTool(
      makeRescheduleCandidateInterview({
        chat: spy(),
        sent: spy(),
        pending: spy(),
        directoryRepo: spy(),
      } as never),
    ) as never,
    input: { candidateEmail: 'jean@exemple.com', startsAt: '2099-01-01T09:00' },
  }),
  offerInterviewSlots: (spy) => ({
    tool: toMastraTool(makeOfferInterviewSlots({ chat: spy(), offers: spy() } as never)) as never,
    input: { slots: ['2099-01-01T09:00'] },
  }),
  startMission: (spy) => ({
    tool: toMastraTool(
      makeStartMission({ store: spy(), queue: spy(), wake: () => undefined } as never),
    ) as never,
    input: { goal: 'Surveille les offres concurrentes' },
  }),
  cancelMission: (spy) => ({
    tool: toMastraTool(makeCancelMission({ store: spy(), control: spy() } as never)) as never,
    input: {},
  }),
  inviteToChannel: (spy) => ({
    tool: makeInviteToChannel(spy()) as never,
    input: { person: 'Alvira', channel: 'kisso-hq' },
  }),
};

describe('un outil AGISSANT exige un demandeur identifié (lot 10, audit QA 2026-08-28 §1.1)', () => {
  it('chaque outil à effet de TOOL_EFFECTS a son entrée ici — le 14ᵉ est couvert d’avance', () => {
    expect([...toolsWithEffect('write')].sort()).toEqual(Object.keys(BUILDERS).sort());
  });

  for (const name of toolsWithEffect('write')) {
    it(`${name} : sans contexte, refuse SANS toucher aucune dépendance`, async () => {
      const calls: Calls = [];
      const build = BUILDERS[name];
      expect(build, `aucune entrée pour l’outil agissant ${name}`).toBeDefined();
      const { tool, input } = build(() => recorder(calls) as never);

      const result = (await tool.execute!(input as never, {} as never)) as Record<string, unknown>;

      expect(calls).toEqual([]);
      expect(JSON.stringify(result)).toMatch(/no_requester|no_slack_context/);
    });
  }
});
