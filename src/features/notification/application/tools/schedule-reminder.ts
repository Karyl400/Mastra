import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import type { NotificationRepository } from '../../domain/ports/notification.repository';
import type { EmployeeRepository } from '../../domain/ports/employee.repository';
import { createNotification } from '../../domain/entities/notification';
import { uuidSchema } from '../../../../shared/validation';
import { logger } from '../../../../shared/logger';
import { NotificationChannel, NotificationStatus, RecipientType } from '../../../../shared/types';
import { NotFoundError, ValidationError } from '../../../../shared/errors';
import {
  canPerformSideEffects,
  noRequesterRefusal,
  readSlackContext,
  writeReminderDelivery,
} from '../../../../shared/slack-request-context';
import { buildRunKey, makeRunGuard, textFingerprint } from '../../../../shared/idempotency/guard';
import { safeOutboundText } from '../services/outbound-text';
import { deliveryLabel } from '../../domain/services/reminder-dispatch';

const TRANSPORTED_CHANNELS = ['email', 'slack'] as const;
const RECIPIENT_TYPES = ['employee', 'manager', 'hr', 'admin'] as const;

function assertFutureDate(scheduledAt: string): void {
  const when = Date.parse(scheduledAt);
  if (Number.isNaN(when)) {
    throw new ValidationError(
      `Date de rappel illisible (ISO 8601 attendu, dans le futur) : ${scheduledAt}`,
    );
  }
  if (when <= Date.now()) {
    throw new ValidationError(
      `Date de rappel déjà passée — elle doit être dans le futur : ${scheduledAt}`,
    );
  }
}

async function assertRecipientKnown(
  employeeRepo: EmployeeRepository | undefined,
  recipientId: string,
): Promise<void> {
  if (!employeeRepo) {
    logger.warn(
      "Annuaire non câblé : rappel enregistré sans vérifier l'existence du destinataire",
      { recipientId },
    );
    return;
  }

  const recipient = await employeeRepo.findById(recipientId);
  if (!recipient) {
    logger.error("Destinataire du rappel introuvable dans l'annuaire — refusé", { recipientId });
    throw new NotFoundError('Destinataire introuvable', recipientId);
  }
}

function buildScheduledReminder(
  data: { recipientId: string; subject: string; body: string; scheduledAt: string },
  channel: string,
  recipientType: RecipientType,
) {
  const safe = safeOutboundText(
    { subject: data.subject, body: data.body },
    { recipientId: data.recipientId, channel, tool: 'scheduleReminder' },
  );

  const notif = createNotification({
    id: crypto.randomUUID(),
    recipientId: data.recipientId,
    recipientType,
    channel: channel as NotificationChannel,
    subject: safe.subject,
    body: safe.body,
  });

  return {
    ...notif,
    status: NotificationStatus.Scheduled,
    scheduledAt: data.scheduledAt,
    updatedAt: new Date().toISOString(),
  };
}

export function makeScheduleReminder(
  repo: NotificationRepository,
  employeeRepo?: EmployeeRepository,
) {
  const runGuard = makeRunGuard();

  return createTool({
    id: 'scheduleReminder',
    description:
      'Enregistre un rappel daté. Il est remis automatiquement le matin du jour demandé.',
    inputSchema: z.object({
      recipientId: uuidSchema.describe('UUID annuaire'),
      subject: z.string().min(1).max(200).describe('rédige-le, ne le demande pas'),
      body: z.string().min(1).max(5000).describe('rédige-le, ne le demande pas'),
      scheduledAt: z.string().describe('ISO 8601, dans le futur'),
      channel: z.enum(TRANSPORTED_CHANNELS).default('email'),
      recipientType: z.enum(RECIPIENT_TYPES).default('employee'),
    }),
    execute: async (data, _ctx) => {
      const refused = noRequesterRefusal(_ctx?.requestContext, 'scheduleReminder', {
        stored: false as const,
      });
      if (refused) {
        return refused;
      }
      if (!canPerformSideEffects(_ctx?.requestContext, data.recipientId)) {
        logger.warn('scheduleReminder refusé : le demandeur n’a pas le niveau requis', {
          recipientId: data.recipientId,
        });
        return {
          stored: false as const,
          reason: 'not_authorized' as const,
          hint: 'Tu ne peux agir que sur ton propre dossier — celui de quelqu’un d’autre est réservé au manager. Dis-le simplement, ne réessaie pas.',
        };
      }

      const channel = data.channel ?? 'email';
      const recipientType = (data.recipientType ?? 'employee') as RecipientType;

      const runKey = buildRunKey(
        readSlackContext(_ctx?.requestContext)?.eventTs,
        'scheduleReminder',
        [
          data.recipientId,
          channel,
          data.scheduledAt,
          textFingerprint(`${data.subject}\u0000${data.body}`),
        ],
      );
      const already = runKey ? await runGuard.get<Record<string, unknown>>(runKey) : undefined;
      if (already) {
        logger.warn('Rappel déjà enregistré dans ce run — second appel ignoré', {
          recipientId: data.recipientId,
          scheduledAt: data.scheduledAt,
        });
        return already;
      }

      logger.info('Enregistrement rappel', {
        recipientId: data.recipientId,
        scheduledAt: data.scheduledAt,
      });

      assertFutureDate(data.scheduledAt);
      await assertRecipientKnown(employeeRepo, data.recipientId);

      const scheduled = buildScheduledReminder(data, channel, recipientType);
      await repo.save(scheduled);
      logger.info('Rappel enregistré', { id: scheduled.id, scheduledAt: scheduled.scheduledAt });

      const delivery = deliveryLabel(scheduled.scheduledAt, new Date());
      if (delivery) {
        writeReminderDelivery(_ctx?.requestContext, delivery);
      }

      const result = {
        id: scheduled.id,
        recipientId: scheduled.recipientId,
        channel: scheduled.channel,
        deliveredOn: delivery,
        stored: true,
        willBeSentAutomatically: true,
      };

      if (runKey) {
        await runGuard.remember(runKey, result);
      }

      return result;
    },
  });
}
