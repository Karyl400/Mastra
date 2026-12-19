import { describe, expect, it } from 'vitest';
import { RequestContext } from '@mastra/core/request-context';
import { resolveAccess } from '../../../src/features/directory/domain/services/access-policy';
import { canManageInterviews } from '../../../src/shared/interview/can-manage-interviews';
import { canPerformSideEffects } from '../../../src/shared/slack-request-context';
import { managerOnlyRefusal } from '../../../src/features/notification/domain/services/manager-only-agents';
import { roleFlagsOf } from '../../../src/shared/roles/role-flags';

const subject = (over: Record<string, boolean>) => ({
  slackUserId: 'U1',
  email: null,
  isBot: false,
  isRestricted: false,
  isUltraRestricted: false,
  isDeleted: false,
  isManager: false,
  ...over,
});

const ctx = (level?: string) =>
  new RequestContext(
    Object.entries({ slackChannel: 'D1', slackUserId: 'U1', slackAccessLevel: level }).filter(
      ([, v]) => v !== undefined,
    ) as [string, string][],
  );

describe('droit recruteur', () => {
  it('lit le rôle de la base', () => {
    expect(roleFlagsOf('recruiter')).toEqual({ isManager: false, isRecruiter: true });
    expect(roleFlagsOf('manager')).toEqual({ isManager: true, isRecruiter: false });
    expect(roleFlagsOf('employee')).toEqual({ isManager: false, isRecruiter: false });
  });

  it('donne un niveau propre au recruteur, le manager garde le sien', () => {
    expect(resolveAccess(subject({ isRecruiter: true })).level).toBe('recruiter');
    expect(resolveAccess(subject({ isManager: true, isRecruiter: true })).level).toBe('full');
    expect(resolveAccess(subject({})).level).toBe('readonly');
  });

  it('ne donne rien à un invité, un compte désactivé ou un robot', () => {
    expect(resolveAccess(subject({ isRecruiter: true, isRestricted: true })).level).toBe(
      'readonly',
    );
    expect(resolveAccess(subject({ isRecruiter: true, isDeleted: true })).level).toBe('denied');
    expect(resolveAccess(subject({ isRecruiter: true, isBot: true })).level).toBe('denied');
  });

  it('ouvre les entretiens au recruteur et seulement eux', () => {
    expect(canManageInterviews(ctx('recruiter'))).toBe(true);
    expect(canManageInterviews(ctx('full'))).toBe(true);
    expect(canManageInterviews(ctx('readonly'))).toBe(false);
    expect(canManageInterviews(ctx('denied'))).toBe(false);
    expect(canManageInterviews(ctx(undefined))).toBe(false);
  });

  it('ne lui ouvre aucun autre geste agissant', () => {
    expect(canPerformSideEffects(ctx('recruiter'))).toBe(false);
  });

  it("laisse l'agent de recrutement atteignable pour lui", () => {
    expect(managerOnlyRefusal('recruitmentAgent', 'recruiter')).toBeNull();
    expect(managerOnlyRefusal('recruitmentAgent', 'readonly')).not.toBeNull();
  });
});
