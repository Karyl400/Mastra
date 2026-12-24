import { describe, expect, it } from 'vitest';
import {
  PHANTOM_CONFIRMATION_NOTICE,
  detectPhantomConfirmation,
} from '../../../src/features/notification/domain/services/claims/phantom-confirmation';
import { phantomConfirmationNotice } from '../../../src/features/notification/infrastructure/handlers/turn/phantom-requalification';

const CONTEXT = { agentId: 'recruitmentAgent', channel: 'D1', conversationId: 'D1' };

describe('detectPhantomConfirmation', () => {
  it.each([
    'Tu veux envoyer l’invitation à Jean ? Réponds oui pour confirmer.',
    'Tu confirmes l’envoi ?',
    'Tu confirmes l’annulation ?',
    'Dis oui et je l’envoie.',
    'Réponds « oui » ou « non ».',
    'Confirmes-tu cet envoi ?',
  ])('reconnaît une demande de confirmation : %s', (answer) => {
    expect(detectPhantomConfirmation(answer)).not.toBeNull();
  });

  it.each([
    'Il me manque la date de l’entretien.',
    'Quel poste pour Jean ?',
    'C’est annulé, rien ne part.',
    'Je n’ai rien envoyé.',
  ])('laisse passer une réponse ordinaire : %s', (answer) => {
    expect(detectPhantomConfirmation(answer)).toBeNull();
  });
});

describe('phantomConfirmationNotice', () => {
  const ask = 'Tu confirmes l’envoi ?';
  const base = {
    toolCalls: [] as string[] | null,
    acted: false,
    answer: ask,
    pendingExists: false,
  };

  it('requalifie quand l’agent de recrutement demande « oui » sans outil agissant', () => {
    expect(phantomConfirmationNotice(base, CONTEXT)).toBe(PHANTOM_CONFIRMATION_NOTICE);
  });

  it('se tait quand un outil agissant a préparé l’envoi', () => {
    const input = { ...base, toolCalls: ['scheduleCandidateInterview'] };
    expect(phantomConfirmationNotice(input, CONTEXT)).toBeUndefined();
  });

  it('se tait quand une confirmation est réellement en attente', () => {
    expect(phantomConfirmationNotice({ ...base, pendingExists: true }, CONTEXT)).toBeUndefined();
  });

  it('se tait hors de l’agent de recrutement', () => {
    const other = { ...CONTEXT, agentId: 'onboardingOrchestrator' };
    expect(phantomConfirmationNotice(base, other)).toBeUndefined();
  });

  it('se tait quand la trace est illisible', () => {
    expect(phantomConfirmationNotice({ ...base, toolCalls: null }, CONTEXT)).toBeUndefined();
  });
});
