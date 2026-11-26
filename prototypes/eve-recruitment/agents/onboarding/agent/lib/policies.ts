import type { ApprovalContext, ApprovalStatus } from 'eve/tools/approval';

import { channelByName } from '../../../../shared/channels';
import { isManagerPerson, requesterFor } from '../../../../shared/people';
import { lookupByEmail } from '../../../../shared/people-lookup';
import {
  actOnEmail,
  approvalFor,
  denied,
  DENIED,
  principalOf,
} from '../../../../shared/write/rules';
import type { DocumentInput, InviteInput, StatusInput } from './inputs';

export function decideStatus(ctx: ApprovalContext<StatusInput>): ApprovalStatus {
  const input = ctx.toolInput as Partial<StatusInput> | undefined;
  const check = actOnEmail(principalOf(ctx), input?.email);
  return check.ok ? approvalFor(check.requester, check.target) : check.status;
}

export function decideDocument(ctx: ApprovalContext<DocumentInput>): ApprovalStatus {
  const input = ctx.toolInput as Partial<DocumentInput> | undefined;
  const check = actOnEmail(principalOf(ctx), input?.email);
  return check.ok ? approvalFor(check.requester, check.target) : check.status;
}

export function decideInvite(ctx: ApprovalContext<InviteInput>): ApprovalStatus {
  const input = ctx.toolInput as Partial<InviteInput> | undefined;
  if (!isManagerPerson(requesterFor(principalOf(ctx)))) return denied(DENIED.managerOnly);
  if (!input?.channel || !channelByName(input.channel))
    return denied('Ce canal est introuvable. Redemande son nom.');
  if (!input.email || !lookupByEmail(input.email)) return denied(DENIED.unknownPerson);
  return 'user-approval';
}
